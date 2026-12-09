/* =====================================================
   LIFELINK - DONOR AVAILABILITY CALENDAR MODEL
   Persists per-date donor availability independently of
   medical eligibility and 90-day donation cooldown rules.
   ===================================================== */

const mongoose = require("mongoose");

const donorAvailabilitySchema = new mongoose.Schema(
    {
        donorProfile: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DonorProfile",
            required: true,
            index: true
        },
        donorUser: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        date: {
            type: String, // YYYY-MM-DD
            required: true,
            match: [/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"]
        },
        status: {
            type: String,
            enum: ["available", "unavailable"],
            required: true
        },
        note: {
            type: String,
            trim: true,
            maxlength: 240,
            default: ""
        }
    },
    {
        timestamps: true
    }
);

donorAvailabilitySchema.index({ donorProfile: 1, date: 1 }, { unique: true });

const DonorAvailability = mongoose.model("DonorAvailability", donorAvailabilitySchema);

module.exports = DonorAvailability;
