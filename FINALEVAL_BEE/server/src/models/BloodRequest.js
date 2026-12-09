/* =====================================================
   LIFELINK - BLOOD REQUEST MODEL
   Represents clinical blood coordination requests
   ===================================================== */

const mongoose = require("mongoose");

const outcomeVerificationSchema = new mongoose.Schema(
    {
        verified: { type: Boolean, default: false },
        verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        verifiedAt: { type: Date, default: null },
        unitsReceived: { type: Number, default: 0 },
        clinicalNotes: { type: String, default: "" }
    },
    { _id: false }
);

const stageTimelineSchema = new mongoose.Schema(
    {
        stage: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        note: { type: String, default: "" }
    },
    { _id: false }
);

const escalationStateSchema = new mongoose.Schema(
    {
        currentStage: { type: Number, default: 0 },
        currentRadiusKm: { type: Number, default: 5 },
        radiusStepsKm: { type: [Number], default: [5, 10, 25] },
        minRequiredResponses: { type: Number, default: 1 },
        lastEscalatedAt: { type: Date, default: null },
        isUnresolved: { type: Boolean, default: true }
    },
    { _id: false }
);

const TRACKING_STAGES = [
    "Request Created",
    "Donors Notified",
    "Donor Accepted",
    "Donation Scheduled",
    "Donation In Progress",
    "Donation Completed",
    "Request Fulfilled"
];

const bloodRequestSchema = new mongoose.Schema(
    {
        requestId: {
            type: String,
            required: true,
            unique: true,
            index: true
        },
        requester: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        hospitalProfile: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "HospitalProfile",
            required: true
        },
        hospitalName: {
            type: String,
            required: [true, "Hospital or facility name is required"],
            trim: true
        },
        patientName: {
            type: String,
            required: [true, "Patient reference or name is required"],
            trim: true
        },
        requiredBloodGroup: {
            type: String,
            required: [true, "Blood group is required"],
            enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
            index: true
        },
        requiredComponent: {
            type: String,
            enum: ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma"],
            default: "Whole Blood"
        },
        requestedUnits: {
            type: Number,
            required: [true, "Requested quantity in units is required"],
            min: [1, "Quantity must be at least 1 unit"],
            max: [20, "Quantity cannot exceed 20 units per single request"],
            default: 1
        },
        zone: {
            type: String,
            required: [true, "Target zone is required"],
            enum: ["Zone A", "Zone B", "Zone C", "Zone D"],
            index: true
        },
        location: {
            type: String,
            default: ""
        },
        urgency: {
            type: String,
            enum: ["Emergency", "Urgent", "Normal"],
            default: "Normal",
            index: true
        },
        requiredByDate: {
            type: Date,
            required: [true, "Required-by deadline is required"]
        },
        description: {
            type: String,
            default: "",
            trim: true
        },
        status: {
            type: String,
            enum: ["open", "coordinating", "fulfilled", "cancelled", "expired"],
            default: "open",
            index: true
        },
        trackingStage: {
            type: String,
            enum: TRACKING_STAGES,
            default: "Request Created"
        },
        stageTimeline: {
            type: [stageTimelineSchema],
            default: () => [{ stage: "Request Created", timestamp: new Date(), note: "Blood request created" }]
        },
        escalation: {
            type: escalationStateSchema,
            default: () => ({})
        },
        fulfilledByDonor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DonorProfile",
            default: null
        },
        outcomeVerification: {
            type: outcomeVerificationSchema,
            default: () => ({})
        }
    },
    {
        timestamps: true
    }
);

// Virtual property for backward compatibility with frontend
bloodRequestSchema.virtual("bloodType").get(function () {
    return this.requiredBloodGroup;
});

const BloodRequest = mongoose.model("BloodRequest", bloodRequestSchema);
BloodRequest.TRACKING_STAGES = TRACKING_STAGES;

module.exports = BloodRequest;
