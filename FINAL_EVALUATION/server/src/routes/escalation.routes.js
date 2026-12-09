/* =====================================================
   LIFELINK - EMERGENCY ESCALATION ROUTES
   Endpoints: /api/escalation/*
   ===================================================== */

const express = require("express");
const router = express.Router();

const {
    getActiveEscalationRequests,
    getEscalationDetails,
    triggerEscalation
} = require("../controllers/escalation.controller");

const {
    authenticateToken,
    requireRole,
    requireVerifiedHospital
} = require("../middleware/auth");

router.get(
    "/active",
    authenticateToken,
    requireRole("hospital", "admin"),
    requireVerifiedHospital,
    getActiveEscalationRequests
);

router.get(
    "/:requestId",
    authenticateToken,
    requireRole("hospital", "admin"),
    requireVerifiedHospital,
    getEscalationDetails
);

router.post(
    "/:requestId/run",
    authenticateToken,
    requireRole("hospital", "admin"),
    requireVerifiedHospital,
    triggerEscalation
);

module.exports = router;
