/* =====================================================
   LIFELINK - BLOOD INVENTORY MODEL
   Maintains hospital-scoped blood-group-wise stock units
   with non-negative constraints and shortage thresholds.
   ===================================================== */

const mongoose = require("mongoose");

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const bloodInventorySchema = new mongoose.Schema(
    {
        hospitalProfile: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "HospitalProfile",
            required: true,
            index: true
        },
        bloodGroup: {
            type: String,
            enum: BLOOD_GROUPS,
            required: true
        },
        component: {
            type: String,
            enum: ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma"],
            default: "Whole Blood"
        },
        unitsAvailable: {
            type: Number,
            required: true,
            default: 0,
            min: [0, "Inventory cannot be negative"]
        },
        lowStockThreshold: {
            type: Number,
            default: 5,
            min: 0
        },
        criticalThreshold: {
            type: Number,
            default: 2,
            min: 0
        },
        lastUpdatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        }
    },
    {
        timestamps: true
    }
);

bloodInventorySchema.index(
    { hospitalProfile: 1, bloodGroup: 1, component: 1 },
    { unique: true }
);

const BloodInventory = mongoose.model("BloodInventory", bloodInventorySchema);
BloodInventory.BLOOD_GROUPS = BLOOD_GROUPS;

module.exports = BloodInventory;
