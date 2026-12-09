/* =====================================================
   LIFELINK - BLOOD BANK INVENTORY ROUTES
   Endpoints: /api/inventory/*
   ===================================================== */

const express = require("express");
const router = express.Router();

const {
    getInventory,
    addIncomingStock,
    issueOutgoingStock,
    updateInventoryThresholds,
    getInventoryTransactions
} = require("../controllers/inventory.controller");

const {
    authenticateToken,
    requireRole,
    requireVerifiedHospital
} = require("../middleware/auth");

router.use(authenticateToken, requireRole("hospital", "admin"), requireVerifiedHospital);

router.get("/", getInventory);
router.post("/incoming", addIncomingStock);
router.post("/issue", issueOutgoingStock);
router.patch("/thresholds", updateInventoryThresholds);
router.get("/transactions", getInventoryTransactions);

module.exports = router;
