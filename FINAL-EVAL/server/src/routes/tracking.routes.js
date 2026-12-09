/* =====================================================
   LIFELINK - DONATION TRACKING ROUTES
   Endpoints: /api/tracking/*
   ===================================================== */

const express = require("express");
const router = express.Router();

const {
    getTrackedRequests,
    getTrackedRequestDetail,
    updateDonationStage,
    getDonorDonationHistory
} = require("../controllers/tracking.controller");

const {
    authenticateToken,
    requireRole,
    requireVerifiedHospital
} = require("../middleware/auth");

router.get("/requests", authenticateToken, getTrackedRequests);
router.get("/requests/:requestId", authenticateToken, getTrackedRequestDetail);
router.patch(
    "/invitations/:id/stage",
    authenticateToken,
    requireRole("hospital", "admin"),
    requireVerifiedHospital,
    updateDonationStage
);
router.get(
    "/donor/history",
    authenticateToken,
    requireRole("donor", "admin"),
    getDonorDonationHistory
);

module.exports = router;
