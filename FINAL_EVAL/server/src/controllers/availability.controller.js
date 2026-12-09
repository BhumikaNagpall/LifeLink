/* =====================================================
   LIFELINK - DONOR AVAILABILITY CALENDAR CONTROLLER
   Manages per-date donor availability independently of
   medical eligibility and 90-day donation cooldown rules.
   ===================================================== */

const DonorAvailability = require("../models/DonorAvailability");
const DonorProfile = require("../models/DonorProfile");
const AuditLog = require("../models/AuditLog");
const logger = require("../utils/logger");

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const resolveTargetDonor = async (req) => {
    if (req.user.role === "donor") {
        if (req.user.donorProfile?._id) {
            return DonorProfile.findById(req.user.donorProfile._id);
        }
        return DonorProfile.findOne({ user: req.user._id });
    }
    if (req.user.role === "admin" && (req.query.donorId || req.body?.donorId || req.params?.donorId)) {
        const id = req.query.donorId || req.body?.donorId || req.params?.donorId;
        return DonorProfile.findOne({
            $or: [{ donorId: id }, ...(id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: id }] : [])]
        });
    }
    return null;
};

const computeMedicalEligibilitySummary = (donor) => {
    const cooldownDaysRemaining = donor.cooldownDaysRemaining || 0;
    const medicallyEligible =
        donor.age >= 18 &&
        donor.age <= 75 &&
        donor.weight >= 45 &&
        donor.healthy !== false &&
        donor.medicalCondition !== true &&
        cooldownDaysRemaining === 0;

    return {
        medicallyEligible,
        cooldownDaysRemaining,
        lastDonationDate: donor.lastDonationDate,
        declaredAvailability: donor.declaredAvailability
    };
};

// GET /api/availability/me?month=YYYY-MM
const getMyAvailabilityCalendar = async (req, res, next) => {
    try {
        const donor = await resolveTargetDonor(req);
        if (!donor) {
            return res.status(404).json({
                success: false,
                message: "Donor profile not found for this account."
            });
        }

        const { month } = req.query;
        const query = { donorProfile: donor._id };
        if (month && /^\d{4}-\d{2}$/.test(month)) {
            query.date = { $regex: `^${month}-` };
        }

        const entries = await DonorAvailability.find(query).sort({ date: 1 });
        const availableCount = entries.filter((e) => e.status === "available").length;
        const unavailableCount = entries.filter((e) => e.status === "unavailable").length;

        return res.status(200).json({
            success: true,
            donor: {
                donorId: donor.donorId,
                name: donor.name,
                bloodGroup: donor.bloodGroup,
                zone: donor.zone,
                ...computeMedicalEligibilitySummary(donor)
            },
            summary: {
                totalMarked: entries.length,
                availableCount,
                unavailableCount
            },
            entries
        });
    } catch (error) {
        logger.error(`Error in getMyAvailabilityCalendar: ${error.message}`);
        next(error);
    }
};

// PUT /api/availability/date
const setDateAvailability = async (req, res, next) => {
    try {
        const { date, status, note = "", donorId } = req.body;

        if (!date || !DATE_REGEX.test(date)) {
            return res.status(400).json({
                success: false,
                message: "Valid date in YYYY-MM-DD format is required."
            });
        }

        if (!["available", "unavailable"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be 'available' or 'unavailable'."
            });
        }

        let donor = null;
        if (donorId) {
            donor = await DonorProfile.findOne({
                $or: [{ donorId }, ...(donorId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: donorId }] : [])]
            });
            if (!donor) {
                return res.status(404).json({ success: false, message: "Donor profile not found." });
            }
            if (req.user.role !== "admin" && donor.user.toString() !== req.user._id.toString()) {
                return res.status(403).json({
                    success: false,
                    message: "Forbidden: You can only update your own availability calendar."
                });
            }
        } else {
            donor = await resolveTargetDonor(req);
        }

        if (!donor) {
            return res.status(404).json({
                success: false,
                message: "Donor profile not found."
            });
        }

        const entry = await DonorAvailability.findOneAndUpdate(
            { donorProfile: donor._id, date },
            {
                donorProfile: donor._id,
                donorUser: donor.user,
                date,
                status,
                note: String(note || "").trim()
            },
            { upsert: true, new: true, runValidators: true }
        );

        await AuditLog.create({
            action: "DONOR_CALENDAR_AVAILABILITY_UPDATED",
            performedBy: req.user._id,
            performerEmail: req.user.email,
            userRole: req.user.role,
            targetEntity: "DonorAvailability",
            targetId: `${donor.donorId}:${date}`,
            details: { date, status, note: entry.note }
        });

        return res.status(200).json({
            success: true,
            message: `Availability for ${date} updated to '${status}'.`,
            entry
        });
    } catch (error) {
        logger.error(`Error in setDateAvailability: ${error.message}`);
        next(error);
    }
};

// PUT /api/availability/bulk
const bulkSetAvailability = async (req, res, next) => {
    try {
        const { dates, status, note = "" } = req.body;
        if (!Array.isArray(dates) || dates.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Provide a non-empty array of YYYY-MM-DD dates."
            });
        }
        if (dates.length > 62) {
            return res.status(400).json({
                success: false,
                message: "Bulk update is limited to 62 dates per request."
            });
        }
        if (!["available", "unavailable"].includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be 'available' or 'unavailable'."
            });
        }
        for (const d of dates) {
            if (!DATE_REGEX.test(d)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid date format '${d}'. Expected YYYY-MM-DD.`
                });
            }
        }

        const donor = await resolveTargetDonor(req);
        if (!donor) {
            return res.status(404).json({
                success: false,
                message: "Donor profile not found."
            });
        }

        const ops = dates.map((d) => ({
            updateOne: {
                filter: { donorProfile: donor._id, date: d },
                update: {
                    $set: {
                        donorProfile: donor._id,
                        donorUser: donor.user,
                        date: d,
                        status,
                        note: String(note || "").trim()
                    }
                },
                upsert: true
            }
        }));

        await DonorAvailability.bulkWrite(ops);
        const updated = await DonorAvailability.find({
            donorProfile: donor._id,
            date: { $in: dates }
        }).sort({ date: 1 });

        return res.status(200).json({
            success: true,
            message: `Updated ${dates.length} date(s) to '${status}'.`,
            entries: updated
        });
    } catch (error) {
        logger.error(`Error in bulkSetAvailability: ${error.message}`);
        next(error);
    }
};

// GET /api/availability/donor/:donorId
const getDonorAvailabilityByHospital = async (req, res, next) => {
    try {
        const { donorId } = req.params;
        const { month } = req.query;

        const donor = await DonorProfile.findOne({
            $or: [{ donorId }, ...(donorId.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: donorId }] : [])]
        });

        if (!donor) {
            return res.status(404).json({
                success: false,
                message: "Donor profile not found."
            });
        }

        if (
            req.user.role === "donor" &&
            donor.user.toString() !== req.user._id.toString()
        ) {
            return res.status(403).json({
                success: false,
                message: "Forbidden: Donors cannot inspect other donors' private schedules."
            });
        }

        const query = { donorProfile: donor._id };
        if (month && /^\d{4}-\d{2}$/.test(month)) {
            query.date = { $regex: `^${month}-` };
        }

        const entries = await DonorAvailability.find(query).sort({ date: 1 });
        return res.status(200).json({
            success: true,
            donor: {
                donorId: donor.donorId,
                name: donor.name,
                bloodGroup: donor.bloodGroup,
                zone: donor.zone,
                ...computeMedicalEligibilitySummary(donor)
            },
            entries
        });
    } catch (error) {
        logger.error(`Error in getDonorAvailabilityByHospital: ${error.message}`);
        next(error);
    }
};

module.exports = {
    getMyAvailabilityCalendar,
    setDateAvailability,
    bulkSetAvailability,
    getDonorAvailabilityByHospital
};
