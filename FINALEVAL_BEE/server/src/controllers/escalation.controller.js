/* =====================================================
   LIFELINK - EMERGENCY ESCALATION CONTROLLER
   Exposes progressive radius search & monitoring APIs
   ===================================================== */

const BloodRequest = require("../models/BloodRequest");
const EscalationHistory = require("../models/EscalationHistory");
const Invitation = require("../models/Invitation");
const escalationService = require("../services/escalation.service");
const logger = require("../utils/logger");

const findRequestByIdentifier = async (id) => {
    return BloodRequest.findOne({
        $or: [
            { requestId: id },
            ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])
        ]
    }).populate("hospitalProfile", "institutionName zone coordinates");
};

// GET /api/escalation/active
const getActiveEscalationRequests = async (req, res, next) => {
    try {
        const query = {
            status: { $in: ["open", "coordinating"] }
        };

        if (req.user.role === "hospital" && req.user.hospitalProfile) {
            query.hospitalProfile = req.user.hospitalProfile._id;
        }

        const requests = await BloodRequest.find(query).sort({
            urgency: 1,
            createdAt: -1
        });

        // Sort Emergency first, then Urgent, then Normal
        const priority = { Emergency: 3, Urgent: 2, Normal: 1 };
        requests.sort((a, b) => (priority[b.urgency] || 0) - (priority[a.urgency] || 0));

        const requestIds = requests.map((r) => r._id);
        const [invitations, histories] = await Promise.all([
            Invitation.find({ bloodRequest: { $in: requestIds } }),
            EscalationHistory.find({ bloodRequest: { $in: requestIds } }).sort({ stageNumber: 1 })
        ]);

        const invMap = {};
        for (const inv of invitations) {
            const key = inv.bloodRequest.toString();
            if (!invMap[key]) {
                invMap[key] = { total: 0, accepted: 0, pending: 0, declined: 0 };
            }
            invMap[key].total++;
            if (inv.status === "accepted") invMap[key].accepted++;
            else if (inv.status === "pending") invMap[key].pending++;
            else if (inv.status === "declined") invMap[key].declined++;
        }

        const histMap = {};
        for (const h of histories) {
            const key = h.bloodRequest.toString();
            if (!histMap[key]) histMap[key] = [];
            histMap[key].push(h);
        }

        const items = requests.map((r) => {
            const key = r._id.toString();
            const counts = invMap[key] || { total: 0, accepted: 0, pending: 0, declined: 0 };
            const stageHistory = histMap[key] || [];
            const minRequired = r.escalation?.currentStage > 0
                ? (r.escalation.minRequiredResponses || r.requestedUnits || 1)
                : (r.requestedUnits || 1);
            const isUnresolved = r.status !== "fulfilled" && counts.accepted < minRequired;

            return {
                requestId: r.requestId,
                patientName: r.patientName,
                requiredBloodGroup: r.requiredBloodGroup,
                requiredComponent: r.requiredComponent,
                requestedUnits: r.requestedUnits,
                zone: r.zone,
                urgency: r.urgency,
                status: r.status,
                trackingStage: r.trackingStage,
                requiredByDate: r.requiredByDate,
                escalation: {
                    ...(r.escalation?.toObject ? r.escalation.toObject() : r.escalation),
                    isUnresolved
                },
                responseSummary: counts,
                stageCount: stageHistory.length
            };
        });

        return res.status(200).json({
            success: true,
            count: items.length,
            requests: items
        });
    } catch (error) {
        logger.error(`Error in getActiveEscalationRequests: ${error.message}`);
        next(error);
    }
};

// GET /api/escalation/:requestId
const getEscalationDetails = async (req, res, next) => {
    try {
        const { requestId } = req.params;
        const bloodRequest = await findRequestByIdentifier(requestId);

        if (!bloodRequest) {
            return res.status(404).json({
                success: false,
                message: "Blood request not found."
            });
        }

        if (
            req.user.role !== "admin" &&
            bloodRequest.requester &&
            bloodRequest.requester.toString() !== req.user._id.toString()
        ) {
            return res.status(403).json({
                success: false,
                message: "Forbidden: You cannot inspect escalation logs for another hospital's request."
            });
        }

        const [history, invitations] = await Promise.all([
            EscalationHistory.find({ bloodRequest: bloodRequest._id }).sort({
                stageNumber: 1,
                createdAt: 1
            }),
            Invitation.find({ bloodRequest: bloodRequest._id })
                .populate("donorProfile", "donorId name bloodGroup zone phone declaredAvailability lastDonationDate")
                .sort({ invitedAt: -1 })
        ]);

        const acceptedCount = invitations.filter((i) => i.status === "accepted").length;
        const pendingCount = invitations.filter((i) => i.status === "pending").length;
        const declinedCount = invitations.filter((i) => i.status === "declined").length;
        const minRequired = bloodRequest.escalation?.currentStage > 0
            ? (bloodRequest.escalation.minRequiredResponses || bloodRequest.requestedUnits || 1)
            : (bloodRequest.requestedUnits || 1);
        const isUnresolved = bloodRequest.status !== "fulfilled" && acceptedCount < minRequired;

        return res.status(200).json({
            success: true,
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
                trackingStage: bloodRequest.trackingStage,
                requiredByDate: bloodRequest.requiredByDate,
                escalation: {
                    ...(bloodRequest.escalation?.toObject ? bloodRequest.escalation.toObject() : bloodRequest.escalation),
                    isUnresolved
                }
            },
            responseSummary: {
                totalNotified: invitations.length,
                accepted: acceptedCount,
                pending: pendingCount,
                declined: declinedCount,
                minRequiredResponses: minRequired
            },
            history,
            invitations: invitations.map((inv) => ({
                id: inv.invitationId,
                status: inv.status,
                donationStatus: inv.donationStatus,
                escalationStage: inv.escalationStage,
                radiusKm: inv.radiusKm,
                matchScore: inv.matchScore,
                matchReasons: inv.matchReasons,
                invitedAt: inv.invitedAt,
                respondedAt: inv.respondedAt,
                responseNote: inv.responseNote,
                donor: inv.donorProfile
            }))
        });
    } catch (error) {
        logger.error(`Error in getEscalationDetails: ${error.message}`);
        next(error);
    }
};

// POST /api/escalation/:requestId/run
const triggerEscalation = async (req, res, next) => {
    try {
        const { requestId } = req.params;
        const {
            radiusStepsKm = null,
            minRequiredResponses = null,
            autoExpand = true,
            triggerReason = "Hospital triggered emergency search escalation"
        } = req.body || {};

        const bloodRequest = await findRequestByIdentifier(requestId);
        if (!bloodRequest) {
            return res.status(404).json({
                success: false,
                message: "Blood request not found."
            });
        }

        if (
            req.user.role !== "admin" &&
            bloodRequest.requester &&
            bloodRequest.requester.toString() !== req.user._id.toString()
        ) {
            return res.status(403).json({
                success: false,
                message: "Forbidden: You cannot escalate requests belonging to another hospital."
            });
        }

        const result = await escalationService.runEmergencyEscalation({
            bloodRequest,
            triggeredByUser: req.user,
            radiusStepsKm,
            minRequiredResponses,
            autoExpand,
            triggerReason
        });

        return res.status(200).json({
            success: true,
            message: result.thresholdMet
                ? "Response threshold already met for this request."
                : `Escalation executed (${result.escalatedStages.length} stage(s) recorded, active radius ${result.escalation.currentRadiusKm} km).`,
            ...result
        });
    } catch (error) {
        logger.error(`Error in triggerEscalation: ${error.message}`);
        if (error.statusCode) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }
        next(error);
    }
};

module.exports = {
    getActiveEscalationRequests,
    getEscalationDetails,
    triggerEscalation
};
