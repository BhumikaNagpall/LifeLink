/* =====================================================
   LIFELINK - DONOR AVAILABILITY CALENDAR ROUTES
   Endpoints: /api/availability/*
   ===================================================== */

const express = require("express");
const router = express.Router();

const {
    getMyAvailabilityCalendar,
    setDateAvailability,
    bulkSetAvailability,
    getDonorAvailabilityByHospital
} = require("../controllers/availability.controller");

const {
    authenticateToken,
    requireRole,
    requireVerifiedHospital
} = require("../middleware/auth");

router.get("/me", authenticateToken, requireRole("donor", "admin"), getMyAvailabilityCalendar);
router.put("/date", authenticateToken, requireRole("donor", "admin"), setDateAvailability);
router.put("/bulk", authenticateToken, requireRole("donor", "admin"), bulkSetAvailability);

router.get(
    "/donor/:donorId",
    authenticateToken,
    (req, res, next) => {
        if (req.user.role === "hospital") {
            return requireVerifiedHospital(req, res, next);
        }
        return next();
    },
    getDonorAvailabilityByHospital
);

module.exports = router;
