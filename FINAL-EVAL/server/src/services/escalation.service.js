/* =====================================================
   LIFELINK - SMART EMERGENCY ESCALATION SERVICE
   Progressively expands donor search radius (5 -> 10 -> 25 km),
   tracks stage history, and prevents duplicate donor notifications.
   ===================================================== */

const BloodRequest = require("../models/BloodRequest");
const Invitation = require("../models/Invitation");
const Notification = require("../models/Notification");
const EscalationHistory = require("../models/EscalationHistory");
const AuditLog = require("../models/AuditLog");
const matcherService = require("./matcher.service");

const DEFAULT_RADIUS_STEPS = [5, 10, 25];

const appendStageTimeline = (bloodRequest, stage, updatedBy, note) => {
    if (!Array.isArray(bloodRequest.stageTimeline)) {
        bloodRequest.stageTimeline = [];
    }
    const alreadyLogged = bloodRequest.stageTimeline.some(
        (entry) => entry.stage === stage
    );
    if (!alreadyLogged) {
        bloodRequest.stageTimeline.push({
            stage,
            timestamp: new Date(),
            updatedBy: updatedBy || null,
            note: note || ""
        });
    }
    bloodRequest.trackingStage = stage;
};

/**
 * Execute one or more progressive escalation stages for a blood request.
 */
const runEmergencyEscalation = async ({
    bloodRequest,
    triggeredByUser,
    radiusStepsKm = null,
    minRequiredResponses = null,
    autoExpand = true,
    triggerReason = "Automated/Staff Emergency Radius Expansion"
}) => {
    if (["fulfilled", "cancelled", "expired"].includes(bloodRequest.status)) {
        const err = new Error(
            `Cannot escalate a blood request that is already '${bloodRequest.status}'.`
        );
        err.statusCode = 400;
        throw err;
    }

    const steps =
        Array.isArray(radiusStepsKm) && radiusStepsKm.length > 0
            ? radiusStepsKm.map(Number).filter((n) => !isNaN(n) && n > 0).sort((a, b) => a - b)
            : (bloodRequest.escalation?.radiusStepsKm?.length
                ? bloodRequest.escalation.radiusStepsKm
                : DEFAULT_RADIUS_STEPS);

    const requiredResponses = Math.max(
        1,
        Number(
            minRequiredResponses ||
            bloodRequest.escalation?.minRequiredResponses ||
            bloodRequest.requestedUnits ||
            1
        )
    );

    // Fetch existing invitations to guarantee zero duplicate donor notifications
    const existingInvitations = await Invitation.find({
        bloodRequest: bloodRequest._id
    }).populate("donorProfile", "donorId");

    const alreadyNotifiedDonorIds = new Set();
    let acceptedCount = 0;
    let pendingCount = 0;

    for (const inv of existingInvitations) {
        if (inv.donorProfile) {
            alreadyNotifiedDonorIds.add(inv.donorProfile._id.toString());
            if (inv.donorProfile.donorId) {
                alreadyNotifiedDonorIds.add(inv.donorProfile.donorId);
            }
        }
        if (inv.status === "accepted") acceptedCount++;
        if (inv.status === "pending") pendingCount++;
    }

    // Check if response threshold is already met
    if (acceptedCount >= requiredResponses) {
        bloodRequest.escalation = {
            currentStage: bloodRequest.escalation?.currentStage || 1,
            currentRadiusKm: bloodRequest.escalation?.currentRadiusKm || steps[0],
            radiusStepsKm: steps,
            minRequiredResponses: requiredResponses,
            lastEscalatedAt: new Date(),
            isUnresolved: false
        };
        await bloodRequest.save();

        const history = await EscalationHistory.find({ bloodRequest: bloodRequest._id }).sort({ stageNumber: 1 });
        return {
            escalatedStages: [],
            thresholdMet: true,
            acceptedCount,
            requiredResponses,
            escalation: bloodRequest.escalation,
            history
        };
    }

    let currentStage = Number(bloodRequest.escalation?.currentStage || 0);
    const createdStages = [];

    if (currentStage >= steps.length) {
        // Already at maximum radius; check if any newly eligible donors appeared at max radius
        const maxRadius = steps[steps.length - 1];
        const matchResult = await matcherService.findMatches({
            patientName: bloodRequest.patientName,
            requiredBloodGroup: bloodRequest.requiredBloodGroup,
            requiredComponent: bloodRequest.requiredComponent,
            zone: bloodRequest.zone,
            urgency: bloodRequest.urgency,
            requestedUnits: bloodRequest.requestedUnits,
            maxRadiusKm: maxRadius,
            hospitalCoordinates: bloodRequest.hospitalProfile?.coordinates || null,
            excludeDonorIds: Array.from(alreadyNotifiedDonorIds),
            excludeCalendarUnavailable: true
        });

        const newlyNotifiedIds = [];
        for (const match of matchResult.matches) {
            if (alreadyNotifiedDonorIds.has(match.donor.id)) continue;
            const inv = await dispatchEscalationInvitation({
                bloodRequest,
                match,
                stageNumber: steps.length,
                radiusKm: maxRadius,
                alreadyNotifiedDonorIds
            });
            if (inv) newlyNotifiedIds.push(match.donor.id);
        }

        if (newlyNotifiedIds.length > 0) {
            const stageDoc = await EscalationHistory.create({
                bloodRequest: bloodRequest._id,
                requestId: bloodRequest.requestId,
                hospitalProfile: bloodRequest.hospitalProfile?._id || bloodRequest.hospitalProfile || null,
                stageNumber: steps.length,
                radiusKm: maxRadius,
                eligibleDonorsFound: matchResult.matchedCount,
                newlyNotifiedCount: newlyNotifiedIds.length,
                totalAcceptedCount: acceptedCount,
                notifiedDonorIds: newlyNotifiedIds,
                triggerReason: `${triggerReason} (max radius re-scan)`,
                outcome: "max_radius_reached",
                triggeredBy: triggeredByUser?._id || null
            });
            createdStages.push(stageDoc);
        }

        bloodRequest.escalation = {
            currentStage: steps.length,
            currentRadiusKm: maxRadius,
            radiusStepsKm: steps,
            minRequiredResponses: requiredResponses,
            lastEscalatedAt: new Date(),
            isUnresolved: acceptedCount < requiredResponses
        };
        await bloodRequest.save();

        const history = await EscalationHistory.find({ bloodRequest: bloodRequest._id }).sort({ stageNumber: 1, createdAt: 1 });
        return {
            escalatedStages: createdStages,
            thresholdMet: false,
            maxRadiusReached: true,
            acceptedCount,
            requiredResponses,
            escalation: bloodRequest.escalation,
            history
        };
    }

    // Advance stage by stage until sufficient eligible donors are notified or max stage reached
    while (currentStage < steps.length) {
        const nextStageNumber = currentStage + 1;
        const radiusKm = steps[nextStageNumber - 1];

        // Count ALL compatible & eligible donors within this radius (for stage reporting)
        const totalPoolInRadius = await matcherService.findMatches({
            patientName: bloodRequest.patientName,
            requiredBloodGroup: bloodRequest.requiredBloodGroup,
            requiredComponent: bloodRequest.requiredComponent,
            zone: bloodRequest.zone,
            urgency: bloodRequest.urgency,
            requestedUnits: bloodRequest.requestedUnits,
            maxRadiusKm: radiusKm,
            hospitalCoordinates: bloodRequest.hospitalProfile?.coordinates || null,
            excludeCalendarUnavailable: true
        });

        // Filter to donors not previously notified for this request
        const newMatches = totalPoolInRadius.matches.filter(
            (m) =>
                !alreadyNotifiedDonorIds.has(m.donor.id) &&
                !alreadyNotifiedDonorIds.has(m.donor._id.toString())
        );

        const newlyNotifiedIds = [];
        for (const match of newMatches) {
            const inv = await dispatchEscalationInvitation({
                bloodRequest,
                match,
                stageNumber: nextStageNumber,
                radiusKm,
                alreadyNotifiedDonorIds
            });
            if (inv) {
                newlyNotifiedIds.push(match.donor.id);
                pendingCount++;
            }
        }

        const totalActiveCoverage = acceptedCount + pendingCount;
        let outcome = "awaiting_responses";
        if (acceptedCount >= requiredResponses) {
            outcome = "threshold_met";
        } else if (nextStageNumber >= steps.length) {
            outcome = "max_radius_reached";
        } else if (totalActiveCoverage < requiredResponses || newlyNotifiedIds.length === 0) {
            outcome = "insufficient_donors";
        }

        const stageDoc = await EscalationHistory.create({
            bloodRequest: bloodRequest._id,
            requestId: bloodRequest.requestId,
            hospitalProfile: bloodRequest.hospitalProfile?._id || bloodRequest.hospitalProfile || null,
            stageNumber: nextStageNumber,
            radiusKm,
            eligibleDonorsFound: totalPoolInRadius.matchedCount,
            newlyNotifiedCount: newlyNotifiedIds.length,
            totalAcceptedCount: acceptedCount,
            notifiedDonorIds: newlyNotifiedIds,
            triggerReason:
                nextStageNumber === 1
                    ? triggerReason
                    : `Insufficient coverage at prior radius; expanded to ${radiusKm} km`,
            outcome,
            triggeredBy: triggeredByUser?._id || null
        });

        createdStages.push(stageDoc);
        currentStage = nextStageNumber;

        // Update request status & tracking timeline
        if (bloodRequest.status === "open") {
            bloodRequest.status = "coordinating";
        }
        if (newlyNotifiedIds.length > 0 && bloodRequest.trackingStage === "Request Created") {
            appendStageTimeline(
                bloodRequest,
                "Donors Notified",
                triggeredByUser?._id,
                `Emergency escalation Stage ${nextStageNumber} (${radiusKm} km) notified ${newlyNotifiedIds.length} donor(s)`
            );
        }

        // Stop auto-expanding once we have enough newly notified/pending/accepted coverage at this stage
        if (!autoExpand || totalActiveCoverage >= requiredResponses) {
            break;
        }
    }

    const finalRadius = steps[Math.max(0, currentStage - 1)];
    bloodRequest.escalation = {
        currentStage,
        currentRadiusKm: finalRadius,
        radiusStepsKm: steps,
        minRequiredResponses: requiredResponses,
        lastEscalatedAt: new Date(),
        isUnresolved: acceptedCount < requiredResponses
    };
    await bloodRequest.save();

    if (triggeredByUser) {
        await AuditLog.create({
            action: "EMERGENCY_ESCALATION_EXECUTED",
            performedBy: triggeredByUser._id,
            performerEmail: triggeredByUser.email,
            userRole: triggeredByUser.role,
            targetEntity: "BloodRequest",
            targetId: bloodRequest.requestId,
            details: {
                stagesExecuted: createdStages.map((s) => ({
                    stage: s.stageNumber,
                    radiusKm: s.radiusKm,
                    eligibleDonorsFound: s.eligibleDonorsFound,
                    newlyNotifiedCount: s.newlyNotifiedCount,
                    outcome: s.outcome
                })),
                currentRadiusKm: finalRadius
            }
        });
    }

    const history = await EscalationHistory.find({ bloodRequest: bloodRequest._id }).sort({
        stageNumber: 1,
        createdAt: 1
    });

    return {
        escalatedStages: createdStages,
        thresholdMet: acceptedCount >= requiredResponses,
        acceptedCount,
        requiredResponses,
        escalation: bloodRequest.escalation,
        history
    };
};

async function dispatchEscalationInvitation({
    bloodRequest,
    match,
    stageNumber,
    radiusKm,
    alreadyNotifiedDonorIds
}) {
    const donorObjId = match.donor._id;
    const donorPublicId = match.donor.id;

    // Double-check DB uniqueness before inserting
    const existing = await Invitation.findOne({
        bloodRequest: bloodRequest._id,
        donorProfile: donorObjId
    });
    if (existing) {
        alreadyNotifiedDonorIds.add(donorObjId.toString());
        alreadyNotifiedDonorIds.add(donorPublicId);
        return null;
    }

    const DonorProfile = require("../models/DonorProfile");
    const donorDoc = await DonorProfile.findById(donorObjId).select("user");
    if (!donorDoc || !donorDoc.user) return null;

    const invitationId = `INV-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const invitation = await Invitation.create({
        invitationId,
        bloodRequest: bloodRequest._id,
        donorProfile: donorObjId,
        donorUser: donorDoc.user,
        hospitalProfile: bloodRequest.hospitalProfile?._id || bloodRequest.hospitalProfile,
        status: "pending",
        matchScore: match.score,
        matchReasons: match.reasons,
        invitedAt: new Date(),
        escalationStage: stageNumber,
        radiusKm
    });

    await Notification.create({
        recipient: donorDoc.user,
        type: "emergency_escalation",
        title: `Emergency Blood Alert (${bloodRequest.requiredBloodGroup}) - ${radiusKm} km Search`,
        message: `${bloodRequest.hospitalName} requires ${bloodRequest.requiredBloodGroup} (${bloodRequest.requestedUnits} unit(s)) in ${bloodRequest.zone}. Stage ${stageNumber} escalation.`,
        referenceId: invitationId,
        link: "/app/inbox"
    });

    alreadyNotifiedDonorIds.add(donorObjId.toString());
    alreadyNotifiedDonorIds.add(donorPublicId);

    return invitation;
}

module.exports = {
    runEmergencyEscalation,
    appendStageTimeline,
    DEFAULT_RADIUS_STEPS
};
