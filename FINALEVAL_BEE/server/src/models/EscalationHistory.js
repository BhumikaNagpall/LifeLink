/* =====================================================
   LIFELINK - ESCALATION HISTORY MODEL
   Records progressive emergency search radius stages
   and donor outreach metrics without duplicate alerts
   ===================================================== */

const mongoose = require("mongoose");

const escalationHistorySchema = new mongoose.Schema(
    {
        bloodRequest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "BloodRequest",
            required: true,
            index: true
        },
        requestId: {
            type: String,
            required: true,
            index: true
        },
        hospitalProfile: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "HospitalProfile",
            default: null
        },
        stageNumber: {
            type: Number,
            required: true,
            min: 1
        },
        radiusKm: {
            type: Number,
            required: true,
            min: 1
        },
        eligibleDonorsFound: {
            type: Number,
            default: 0
        },
        newlyNotifiedCount: {
            type: Number,
            default: 0
        },
        totalAcceptedCount: {
            type: Number,
            default: 0
        },
        notifiedDonorIds: {
            type: [String],
            default: []
        },
        triggerReason: {
            type: String,
            default: ""
        },
        outcome: {
            type: String,
            enum: [
                "threshold_met",
                "insufficient_donors",
                "awaiting_responses",
                "max_radius_reached"
            ],
            default: "awaiting_responses"
        },
        triggeredBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        }
    },
    {
        timestamps: true
    }
);

escalationHistorySchema.index({ bloodRequest: 1, stageNumber: 1 });

const EscalationHistory = mongoose.model("EscalationHistory", escalationHistorySchema);

module.exports = EscalationHistory;
