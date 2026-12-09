/* =====================================================
   LIFELINK - BLOOD BANK INVENTORY CONTROLLER
   Manages hospital-scoped blood-group stock, atomic
   issuance (preventing negative stock), alerts & ledger.
   ===================================================== */

const BloodInventory = require("../models/BloodInventory");
const InventoryTransaction = require("../models/InventoryTransaction");
const HospitalProfile = require("../models/HospitalProfile");
const AuditLog = require("../models/AuditLog");
const logger = require("../utils/logger");

const VALID_GROUPS = BloodInventory.BLOOD_GROUPS;
const VALID_COMPONENTS = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma"];

const resolveHospitalId = async (req) => {
    if (req.user.role === "hospital") {
        return req.user.hospitalProfile?._id || req.user.hospitalProfile || null;
    }
    if (req.user.role === "admin") {
        const requestedHospitalId = req.query.hospitalId || req.body?.hospitalId;
        if (requestedHospitalId) return requestedHospitalId;
        const firstHosp = await HospitalProfile.findOne({ verificationStatus: "authorized_institution" })
            || await HospitalProfile.findOne({});
        return firstHosp ? firstHosp._id : null;
    }
    return null;
};

const ensureHospitalInventory = async (hospitalProfileId, component = "Whole Blood", userId = null) => {
    const existing = await BloodInventory.find({ hospitalProfile: hospitalProfileId, component });
    const existingGroups = new Set(existing.map((i) => i.bloodGroup));

    const missing = VALID_GROUPS.filter((g) => !existingGroups.has(g));
    if (missing.length > 0) {
        await BloodInventory.insertMany(
            missing.map((bloodGroup) => ({
                hospitalProfile: hospitalProfileId,
                bloodGroup,
                component,
                unitsAvailable: 0,
                lowStockThreshold: 5,
                criticalThreshold: 2,
                lastUpdatedBy: userId
            })),
            { ordered: false }
        ).catch(() => {});
    }
};

const classifyStock = (item) => {
    if (item.unitsAvailable <= item.criticalThreshold) return "critical";
    if (item.unitsAvailable <= item.lowStockThreshold) return "low";
    return "adequate";
};

// GET /api/inventory
const getInventory = async (req, res, next) => {
    try {
        const hospitalProfileId = await resolveHospitalId(req);
        if (!hospitalProfileId) {
            return res.status(400).json({
                success: false,
                message: "Hospital profile could not be resolved for inventory access."
            });
        }

        const component = VALID_COMPONENTS.includes(req.query.component)
            ? req.query.component
            : "Whole Blood";

        await ensureHospitalInventory(hospitalProfileId, component, req.user._id);

        const items = await BloodInventory.find({
            hospitalProfile: hospitalProfileId,
            component
        }).sort({ bloodGroup: 1 });

        const formatted = items.map((item) => {
            const stockStatus = classifyStock(item);
            return {
                _id: item._id,
                bloodGroup: item.bloodGroup,
                component: item.component,
                unitsAvailable: item.unitsAvailable,
                lowStockThreshold: item.lowStockThreshold,
                criticalThreshold: item.criticalThreshold,
                stockStatus,
                updatedAt: item.updatedAt
            };
        });

        const totalUnits = formatted.reduce((sum, i) => sum + i.unitsAvailable, 0);
        const criticalGroups = formatted.filter((i) => i.stockStatus === "critical").map((i) => i.bloodGroup);
        const lowStockGroups = formatted.filter((i) => i.stockStatus === "low").map((i) => i.bloodGroup);

        return res.status(200).json({
            success: true,
            hospitalProfileId,
            component,
            summary: {
                totalUnits,
                criticalCount: criticalGroups.length,
                lowStockCount: lowStockGroups.length,
                criticalGroups,
                lowStockGroups
            },
            inventory: formatted
        });
    } catch (error) {
        logger.error(`Error in getInventory: ${error.message}`);
        next(error);
    }
};

// POST /api/inventory/incoming
const addIncomingStock = async (req, res, next) => {
    try {
        const hospitalProfileId = await resolveHospitalId(req);
        if (!hospitalProfileId) {
            return res.status(400).json({
                success: false,
                message: "Hospital profile required."
            });
        }

        const {
            bloodGroup,
            component = "Whole Blood",
            units,
            sourceOrRecipient = "",
            notes = ""
        } = req.body;

        if (!VALID_GROUPS.includes(bloodGroup)) {
            return res.status(400).json({
                success: false,
                message: `Invalid blood group '${bloodGroup}'.`
            });
        }
        if (!VALID_COMPONENTS.includes(component)) {
            return res.status(400).json({
                success: false,
                message: `Invalid component '${component}'.`
            });
        }

        const qty = Number(units);
        if (!Number.isInteger(qty) || qty < 1 || qty > 500) {
            return res.status(400).json({
                success: false,
                message: "Units must be a whole integer between 1 and 500."
            });
        }

        await ensureHospitalInventory(hospitalProfileId, component, req.user._id);

        const updated = await BloodInventory.findOneAndUpdate(
            { hospitalProfile: hospitalProfileId, bloodGroup, component },
            {
                $inc: { unitsAvailable: qty },
                $set: { lastUpdatedBy: req.user._id }
            },
            { new: true }
        );

        const balanceAfter = updated.unitsAvailable;
        const balanceBefore = balanceAfter - qty;

        const tx = await InventoryTransaction.create({
            inventory: updated._id,
            hospitalProfile: hospitalProfileId,
            bloodGroup,
            component,
            transactionType: "incoming",
            units: qty,
            balanceBefore,
            balanceAfter,
            sourceOrRecipient: String(sourceOrRecipient || "Incoming Donation").trim(),
            notes: String(notes || "").trim(),
            performedBy: req.user._id
        });

        await AuditLog.create({
            action: "INVENTORY_STOCK_ADDED",
            performedBy: req.user._id,
            performerEmail: req.user.email,
            userRole: req.user.role,
            targetEntity: "BloodInventory",
            targetId: `${bloodGroup}:${component}`,
            details: { units: qty, balanceBefore, balanceAfter, sourceOrRecipient }
        });

        return res.status(200).json({
            success: true,
            message: `Added ${qty} unit(s) of ${bloodGroup} (${component}). New balance: ${balanceAfter}.`,
            item: {
                ...updated.toObject(),
                stockStatus: classifyStock(updated)
            },
            transaction: tx
        });
    } catch (error) {
        logger.error(`Error in addIncomingStock: ${error.message}`);
        next(error);
    }
};

// POST /api/inventory/issue
const issueOutgoingStock = async (req, res, next) => {
    try {
        const hospitalProfileId = await resolveHospitalId(req);
        if (!hospitalProfileId) {
            return res.status(400).json({
                success: false,
                message: "Hospital profile required."
            });
        }

        const {
            bloodGroup,
            component = "Whole Blood",
            units,
            sourceOrRecipient = "",
            notes = ""
        } = req.body;

        if (!VALID_GROUPS.includes(bloodGroup)) {
            return res.status(400).json({
                success: false,
                message: `Invalid blood group '${bloodGroup}'.`
            });
        }
        if (!VALID_COMPONENTS.includes(component)) {
            return res.status(400).json({
                success: false,
                message: `Invalid component '${component}'.`
            });
        }

        const qty = Number(units);
        if (!Number.isInteger(qty) || qty < 1 || qty > 500) {
            return res.status(400).json({
                success: false,
                message: "Units must be a whole integer between 1 and 500."
            });
        }

        await ensureHospitalInventory(hospitalProfileId, component, req.user._id);

        // Atomic conditional decrement to guarantee inventory can NEVER become negative
        const updated = await BloodInventory.findOneAndUpdate(
            {
                hospitalProfile: hospitalProfileId,
                bloodGroup,
                component,
                unitsAvailable: { $gte: qty }
            },
            {
                $inc: { unitsAvailable: -qty },
                $set: { lastUpdatedBy: req.user._id }
            },
            { new: true }
        );

        if (!updated) {
            const current = await BloodInventory.findOne({
                hospitalProfile: hospitalProfileId,
                bloodGroup,
                component
            });
            return res.status(400).json({
                success: false,
                message: `Insufficient stock for ${bloodGroup} (${component}). Available: ${current ? current.unitsAvailable : 0}, requested: ${qty}.`
            });
        }

        const balanceAfter = updated.unitsAvailable;
        const balanceBefore = balanceAfter + qty;

        const tx = await InventoryTransaction.create({
            inventory: updated._id,
            hospitalProfile: hospitalProfileId,
            bloodGroup,
            component,
            transactionType: "issued",
            units: qty,
            balanceBefore,
            balanceAfter,
            sourceOrRecipient: String(sourceOrRecipient || "Clinical Issuance").trim(),
            notes: String(notes || "").trim(),
            performedBy: req.user._id
        });

        await AuditLog.create({
            action: "INVENTORY_STOCK_ISSUED",
            performedBy: req.user._id,
            performerEmail: req.user.email,
            userRole: req.user.role,
            targetEntity: "BloodInventory",
            targetId: `${bloodGroup}:${component}`,
            details: { units: qty, balanceBefore, balanceAfter, sourceOrRecipient }
        });

        return res.status(200).json({
            success: true,
            message: `Issued ${qty} unit(s) of ${bloodGroup} (${component}). Remaining stock: ${balanceAfter}.`,
            item: {
                ...updated.toObject(),
                stockStatus: classifyStock(updated)
            },
            transaction: tx
        });
    } catch (error) {
        logger.error(`Error in issueOutgoingStock: ${error.message}`);
        next(error);
    }
};

// PATCH /api/inventory/thresholds
const updateInventoryThresholds = async (req, res, next) => {
    try {
        const hospitalProfileId = await resolveHospitalId(req);
        if (!hospitalProfileId) {
            return res.status(400).json({ success: false, message: "Hospital profile required." });
        }

        const {
            bloodGroup,
            component = "Whole Blood",
            lowStockThreshold,
            criticalThreshold
        } = req.body;

        if (!VALID_GROUPS.includes(bloodGroup)) {
            return res.status(400).json({ success: false, message: "Invalid blood group." });
        }

        const low = Number(lowStockThreshold);
        const critical = Number(criticalThreshold);
        if (isNaN(low) || isNaN(critical) || low < 0 || critical < 0 || critical > low) {
            return res.status(400).json({
                success: false,
                message: "Thresholds must be non-negative and criticalThreshold <= lowStockThreshold."
            });
        }

        await ensureHospitalInventory(hospitalProfileId, component, req.user._id);

        const updated = await BloodInventory.findOneAndUpdate(
            { hospitalProfile: hospitalProfileId, bloodGroup, component },
            {
                lowStockThreshold: low,
                criticalThreshold: critical,
                lastUpdatedBy: req.user._id
            },
            { new: true }
        );

        return res.status(200).json({
            success: true,
            message: `Thresholds updated for ${bloodGroup} (${component}).`,
            item: {
                ...updated.toObject(),
                stockStatus: classifyStock(updated)
            }
        });
    } catch (error) {
        logger.error(`Error in updateInventoryThresholds: ${error.message}`);
        next(error);
    }
};

// GET /api/inventory/transactions
const getInventoryTransactions = async (req, res, next) => {
    try {
        const hospitalProfileId = await resolveHospitalId(req);
        if (!hospitalProfileId) {
            return res.status(400).json({ success: false, message: "Hospital profile required." });
        }

        const query = { hospitalProfile: hospitalProfileId };
        if (req.query.bloodGroup && VALID_GROUPS.includes(req.query.bloodGroup)) {
            query.bloodGroup = req.query.bloodGroup;
        }
        if (req.query.component && VALID_COMPONENTS.includes(req.query.component)) {
            query.component = req.query.component;
        }
        if (req.query.type && ["incoming", "issued", "adjustment"].includes(req.query.type)) {
            query.transactionType = req.query.type;
        }

        const transactions = await InventoryTransaction.find(query)
            .populate("performedBy", "name email role")
            .sort({ createdAt: -1 })
            .limit(100);

        return res.status(200).json({
            success: true,
            count: transactions.length,
            transactions
        });
    } catch (error) {
        logger.error(`Error in getInventoryTransactions: ${error.message}`);
        next(error);
    }
};

module.exports = {
    getInventory,
    addIncomingStock,
    issueOutgoingStock,
    updateInventoryThresholds,
    getInventoryTransactions
};
