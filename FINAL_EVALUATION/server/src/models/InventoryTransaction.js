/* =====================================================
   LIFELINK - INVENTORY TRANSACTION MODEL
   Immutable ledger of incoming & outgoing blood units
   ===================================================== */

const mongoose = require("mongoose");

const inventoryTransactionSchema = new mongoose.Schema(
    {
        inventory: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "BloodInventory",
            required: true,
            index: true
        },
        hospitalProfile: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "HospitalProfile",
            required: true,
            index: true
        },
        bloodGroup: {
            type: String,
            enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
            required: true
        },
        component: {
            type: String,
            enum: ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma"],
            default: "Whole Blood"
        },
        transactionType: {
            type: String,
            enum: ["incoming", "issued", "adjustment"],
            required: true
        },
        units: {
            type: Number,
            required: true,
            min: [1, "Transaction units must be at least 1"]
        },
        balanceBefore: {
            type: Number,
            required: true,
            min: 0
        },
        balanceAfter: {
            type: Number,
            required: true,
            min: 0
        },
        sourceOrRecipient: {
            type: String,
            trim: true,
            default: ""
        },
        bloodRequest: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "BloodRequest",
            default: null
        },
        notes: {
            type: String,
            trim: true,
            default: ""
        },
        performedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true
    }
);

const InventoryTransaction = mongoose.model("InventoryTransaction", inventoryTransactionSchema);

module.exports = InventoryTransaction;
