/* =====================================================
   LIFELINK - DONATION TRACKING CONTROLLER
   Manages 7-stage request & donation lifecycle transitions,
   timestamps, duplicate-transition guards, and history.
   ===================================================== */

const BloodRequest = require("../models/BloodRequest");
const Invitation = require("../models/Invitation");
const DonationRecord = require("../models/DonationRecord");
const DonorProfile = require("../models/DonorProfile");
const Notification = require("../models/Notification");
const AuditLog = require("../models/AuditLog");
const logger = require("../utils/logger");

const VALID_TRANSITIONS = {
    none: "scheduled",
    scheduled: "in_progress",
    in_progress: "completed"
};

const STAGE_LABEL_MAP = {
    scheduled: "Donation Scheduled",
    in_progress: "Donation In Progress",
    completed: "Donation Completed"
};

const pushTimelineStage = (bloodRequest, stage, userId, note) => {
    bloodRequest.stageTimeline = bloodRequest.stageTimeline || [];
    const existing = bloodRequest.stageTimeline.find((s) => s.stage === stage);
    if (!existing) {
        bloodRequest.stageTimeline.push({
            stage,
            timestamp: new Date(),
            updatedBy: userId || null,
            note: note || ""
        });
    }
    bloodRequest.trackingStage = stage;
};

// GET /api/tracking/requests
const getTrackedRequests = async (req, res, next) => {
    try {
        let requests = [];

        if (req.user.role === "admin") {
            requests = await BloodRequest.find({}).sort({ createdAt: -1 }).limit(100);
        } else if (req.user.role === "hospital") {
            const filter = req.user.hospitalProfile
                ? { hospitalProfile: req.user.hospitalProfile._id }
                : { requester: req.user._id };
            requests = await BloodRequest.find(filter).sort({ createdAt: -1 }).limit(100);
        } else if (req.user.role === "donor") {
            const donorInvitations = await Invitation.find({
                donorUser: req.user._id
            }).select("bloodRequest");
            const reqIds = donorInvitations.map((i) => i.bloodRequest);
            requests = await BloodRequest.find({ _id: { $in: reqIds } }).sort({ createdAt: -1 });
        }

        const reqObjectIds = requests.map((r) => r._id);
        const invQuery =
            req.user.role === "donor"
                ? { bloodRequest: { $in: reqObjectIds }, donorUser: req.user._id }
                : { bloodRequest: { $in: reqObjectIds } };
        const invitations = await Invitation.find(invQuery);

        const invByReq = {};
        for (const inv of invitations) {
            const k = inv.bloodRequest.toString();
            if (!invByReq[k]) {
                invByReq[k] = { total: 0, pending: 0, accepted: 0, declined: 0, scheduled: 0, inProgress: 0, completed: 0 };
            }
            invByReq[k].total++;
            if (inv.status === "pending") invByReq[k].pending++;
            if (inv.status === "accepted") invByReq[k].accepted++;
            if (inv.status === "declined") invByReq[k].declined++;
            if (inv.donationStatus === "scheduled") invByReq[k].scheduled++;
            if (inv.donationStatus === "in_progress") invByReq[k].inProgress++;
            if (inv.donationStatus === "completed") invByReq[k].completed++;
        }

        const items = requests.map((r) => ({
            requestId: r.requestId,
            patientName: r.patientName,
            hospitalName: r.hospitalName,
            requiredBloodGroup: r.requiredBloodGroup,
            requiredComponent: r.requiredComponent,
            requestedUnits: r.requestedUnits,
            zone: r.zone,
            urgency: r.urgency,
            status: r.status,
            trackingStage: r.trackingStage || "Request Created",
            stageTimeline: r.stageTimeline || [],
            requiredByDate: r.requiredByDate,
            createdAt: r.createdAt,
            responseSummary: invByReq[r._id.toString()] || {
                total: 0,
                pending: 0,
                accepted: 0,
                declined: 0,
                scheduled: 0,
                inProgress: 0,
                completed: 0
            }
        }));

        return res.status(200).json({
            success: true,
            count: items.length,
            requests: items
        });
    } catch (error) {
        logger.error(`Error in getTrackedRequests: ${error.message}`);
        next(error);
    }
};

// GET /api/tracking/requests/:requestId
const getTrackedRequestDetail = async (req, res, next) => {
    try {
        const { requestId } = req.params;
        const bloodRequest = await BloodRequest.findOne({
            $or: [{ requestId }, ...(requestId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: requestId }] : [])]
        });

        if (!bloodRequest) {
            return res.status(404).json({
                success: false,
                message: "Blood request not found."
            });
        }

        if (req.user.role === "hospital") {
            const sameHospital =
                req.user.hospitalProfile &&
                bloodRequest.hospitalProfile &&
                bloodRequest.hospitalProfile.toString() === req.user.hospitalProfile._id.toString();
            const isRequester =
                bloodRequest.requester &&
                bloodRequest.requester.toString() === req.user._id.toString();
            if (!sameHospital && !isRequester) {
                return res.status(403).json({
                    success: false,
                    message: "Forbidden: You cannot view tracking details for another hospital's request."
                });
            }
        } else if (req.user.role === "donor") {
            const hasInvite = await Invitation.exists({
                bloodRequest: bloodRequest._id,
                donorUser: req.user._id
            });
            if (!hasInvite) {
                return res.status(403).json({
                    success: false,
                    message: "Forbidden: You are not part of this blood request coordination."
                });
            }
        }

        const invFilter =
            req.user.role === "donor"
                ? { bloodRequest: bloodRequest._id, donorUser: req.user._id }
                : { bloodRequest: bloodRequest._id };

        const invitations = await Invitation.find(invFilter)
            .populate("donorProfile", "donorId name bloodGroup zone phone declaredAvailability")
            .sort({ invitedAt: -1 });

        const donationRecords =
            req.user.role === "donor"
                ? await DonationRecord.find({ bloodRequest: bloodRequest._id, donorUser: req.user._id })
                : await DonationRecord.find({ bloodRequest: bloodRequest._id }).populate("donorProfile", "donorId name");

        return res.status(200).json({
            success: true,
            stagesOrder: BloodRequest.TRACKING_STAGES,
            request: {
                requestId: bloodRequest.requestId,
                patientName: bloodRequest.patientName,
                hospitalName: bloodRequest.hospitalName,
                requiredBloodGroup: bloodRequest.requiredBloodGroup,
                requiredComponent: bloodRequest.requiredComponent,
                requestedUnits: bloodRequest.requestedUnits,
                zone: bloodRequest.zone,
                urgency: bloodRequest.urgency,
                status: bloodRequest.status,
                trackingStage: bloodRequest.trackingStage || "Request Created",
                stageTimeline: bloodRequest.stageTimeline || [],
                outcomeVerification: bloodRequest.outcomeVerification,
                createdAt: bloodRequest.createdAt
            },
            invitations: invitations.map((inv) => ({
                id: inv.invitationId,
                status: inv.status,
                donationStatus: inv.donationStatus || "none",
                invitedAt: inv.invitedAt,
                respondedAt: inv.respondedAt,
                scheduledAt: inv.scheduledAt,
                inProgressAt: inv.inProgressAt,
                completedAt: inv.completedAt,
                responseNote: inv.responseNote,
                matchScore: inv.matchScore,
                donor: inv.donorProfile
            })),
            donationRecords
        });
    } catch (error) {
        logger.error(`Error in getTrackedRequestDetail: ${error.message}`);
        next(error);
    }
};

// PATCH /api/tracking/invitations/:id/stage
// Verified owning hospital or admin advances accepted invitation:
// none -> scheduled -> in_progress -> completed
const updateDonationStage = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { nextStage, note = "" } = req.body;

        if (!["scheduled", "in_progress", "completed"].includes(nextStage)) {
            return res.status(400).json({
                success: false,
                message: "nextStage must be 'scheduled', 'in_progress', or 'completed'."
            });
        }

        const invitation = await Invitation.findOne({
            $or: [{ invitationId: id }, ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])]
        })
            .populate("bloodRequest")
            .populate("donorProfile");

        if (!invitation) {
            return res.status(404).json({
                success: false,
                message: "Invitation not found."
            });
        }

        const bloodRequest = invitation.bloodRequest;
        if (!bloodRequest) {
            return res.status(404).json({
                success: false,
                message: "Associated blood request not found."
            });
        }

        // Enforce hospital ownership
        if (req.user.role !== "admin") {
            const sameHospital =
                req.user.hospitalProfile &&
                bloodRequest.hospitalProfile &&
                bloodRequest.hospitalProfile.toString() === req.user.hospitalProfile._id.toString();
            const isRequester =
                bloodRequest.requester &&
                bloodRequest.requester.toString() === req.user._id.toString();
            if (!sameHospital && !isRequester) {
                return res.status(403).json({
                    success: false,
                    message: "Forbidden: You cannot update donation tracking for another hospital's request."
                });
            }
        }

        if (invitation.status !== "accepted") {
            return res.status(400).json({
                success: false,
                message: `Cannot advance donation stage when invitation status is '${invitation.status}'. Donor must accept first.`
            });
        }

        if (["cancelled", "expired", "fulfilled"].includes(bloodRequest.status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot modify donation stage for a '${bloodRequest.status}' blood request.`
            });
        }

        const currentStage = invitation.donationStatus || "none";
        const allowedNext = VALID_TRANSITIONS[currentStage];
        if (nextStage !== allowedNext) {
            return res.status(400).json({
                success: false,
                message: `Invalid status transition: '${currentStage}' cannot transition directly to '${nextStage}'.${allowedNext ? ` Expected next stage: '${allowedNext}'.` : " Donation already completed."}`
            });
        }

        const now = new Date();
        invitation.donationStatus = nextStage;
        if (nextStage === "scheduled") invitation.scheduledAt = now;
        if (nextStage === "in_progress") invitation.inProgressAt = now;
        if (nextStage === "completed") invitation.completedAt = now;
        await invitation.save();

        const stageLabel = STAGE_LABEL_MAP[nextStage];
        pushTimelineStage(
            bloodRequest,
            stageLabel,
            req.user._id,
            note.trim() || `${stageLabel} for donor ${invitation.donorProfile?.name || invitation.invitationId}`
        );

        let donationRecord = null;
        if (nextStage === "completed" && invitation.donorProfile) {
            const donor = await DonorProfile.findById(invitation.donorProfile._id);
            if (donor) {
                donationRecord = await DonationRecord.create({
                    donorProfile: donor._id,
                    donorUser: donor.user,
                    donationDate: now,
                    donationType: bloodRequest.requiredComponent || "Whole Blood",
                    institutionName: bloodRequest.hospitalName,
                    hospitalProfile: bloodRequest.hospitalProfile,
                    bloodRequest: bloodRequest._id,
                    status: "verified",
                    verifiedBy: req.user._id,
                    verifiedAt: now,
                    notes: note.trim() || `Donation completed for ${bloodRequest.requestId}`
                });

                donor.lastDonationDate = now;
                donor.totalDonations = (donor.totalDonations || 0) + 1;
                donor.declaredAvailability = "temporarily_unavailable";
                await donor.save();
            }
        }

        await bloodRequest.save();

        if (invitation.donorUser) {
            await Notification.create({
                recipient: invitation.donorUser,
                type: "donation_tracking",
                title: `${stageLabel}: ${bloodRequest.requestId}`,
                message: `${bloodRequest.hospitalName} updated your donation status to '${stageLabel}'.${note ? ` Note: ${note}` : ""}`,
                referenceId: invitation.invitationId,
                link: "/app/tracking"
            });
        }

        await AuditLog.create({
            action: `DONATION_STAGE_${nextStage.toUpperCase()}`,
            performedBy: req.user._id,
            performerEmail: req.user.email,
            userRole: req.user.role,
            targetEntity: "Invitation",
            targetId: invitation.invitationId,
            details: {
                requestId: bloodRequest.requestId,
                previousStage: currentStage,
                nextStage,
                note: note.trim()
            }
        });

        return res.status(200).json({
            success: true,
            message: `Donation stage updated to '${stageLabel}'.`,
            invitation: {
                id: invitation.invitationId,
                status: invitation.status,
                donationStatus: invitation.donationStatus,
                scheduledAt: invitation.scheduledAt,
                inProgressAt: invitation.inProgressAt,
                completedAt: invitation.completedAt
            },
            trackingStage: bloodRequest.trackingStage,
            stageTimeline: bloodRequest.stageTimeline,
            donationRecord
        });
    } catch (error) {
        logger.error(`Error in updateDonationStage: ${error.message}`);
        next(error);
    }
};

// GET /api/tracking/donor/history
const getDonorDonationHistory = async (req, res, next) => {
    try {
        let donor = null;
        if (req.user.role === "donor") {
            donor = await DonorProfile.findOne({ user: req.user._id });
        } else if (req.user.role === "admin" && req.query.donorId) {
            donor = await DonorProfile.findOne({
                $or: [
                    { donorId: req.query.donorId },
                    ...(req.query.donorId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.query.donorId }] : [])
                ]
            });
        }

        if (!donor) {
            return res.status(404).json({
                success: false,
                message: "Donor profile not found."
            });
        }

        const [donations, invitations] = await Promise.all([
            DonationRecord.find({ donorProfile: donor._id })
                .populate("bloodRequest", "requestId requiredBloodGroup urgency hospitalName")
                .sort({ donationDate: -1 }),
            Invitation.find({ donorProfile: donor._id })
                .populate("bloodRequest", "requestId patientName requiredBloodGroup requiredComponent urgency hospitalName status trackingStage")
                .sort({ invitedAt: -1 })
        ]);

        return res.status(200).json({
            success: true,
            donor: {
                donorId: donor.donorId,
                name: donor.name,
                bloodGroup: donor.bloodGroup,
                cooldownDaysRemaining: donor.cooldownDaysRemaining,
                lastDonationDate: donor.lastDonationDate
            },
            donations,
            invitations: invitations.map((inv) => ({
                id: inv.invitationId,
                status: inv.status,
                donationStatus: inv.donationStatus || "none",
                invitedAt: inv.invitedAt,
                respondedAt: inv.respondedAt,
                scheduledAt: inv.scheduledAt,
                inProgressAt: inv.inProgressAt,
                completedAt: inv.completedAt,
                responseNote: inv.responseNote,
                request: inv.bloodRequest
            }))
        });
    } catch (error) {
        logger.error(`Error in getDonorDonationHistory: ${error.message}`);
        next(error);
    }
};

module.exports = {
    getTrackedRequests,
    getTrackedRequestDetail,
    updateDonationStage,
    getDonorDonationHistory
};
