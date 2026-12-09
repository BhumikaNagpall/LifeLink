/* =====================================================
   LIFELINK - SMART MATCHER SERVICE
   Implements safety-first algorithmic donor matching,
   component compatibility, distance ranking, calendar
   availability awareness, and explainability.
   ===================================================== */

const DonorProfile = require("../models/DonorProfile");
const DonorAvailability = require("../models/DonorAvailability");

// Red Blood Cells & Whole Blood Compatibility Matrix
// Key = Donor Blood Group, Value = Compatible Recipient Blood Groups
const RBC_COMPATIBILITY = {
    "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+": ["O+", "A+", "B+", "AB+"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A+", "AB+"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"]
};

// Plasma Compatibility Matrix (Reverse of RBC)
// Key = Donor Blood Group, Value = Compatible Recipient Blood Groups
const PLASMA_COMPATIBILITY = {
    "AB+": ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"],
    "AB-": ["AB+", "AB-", "A+", "A-", "B+", "B-", "O+", "O-"],
    "A+": ["A+", "A-", "O+", "O-"],
    "A-": ["A+", "A-", "O+", "O-"],
    "B+": ["B+", "B-", "O+", "O-"],
    "B-": ["B+", "B-", "O+", "O-"],
    "O+": ["O+", "O-"],
    "O-": ["O-"]
};

// Zone Proximity Distance Matrix (0 = same zone, 1 = adjacent, 2 = moderate, 3 = farther)
const ZONE_DISTANCE = {
    "Zone A": { "Zone A": 0, "Zone B": 1, "Zone C": 2, "Zone D": 3 },
    "Zone B": { "Zone A": 1, "Zone B": 0, "Zone C": 1, "Zone D": 2 },
    "Zone C": { "Zone A": 2, "Zone B": 1, "Zone C": 0, "Zone D": 1 },
    "Zone D": { "Zone A": 3, "Zone B": 2, "Zone C": 1, "Zone D": 0 }
};

// Zone step to approximate radius in km for 5 / 10 / 25 km escalation tiers
const ZONE_STEP_TO_KM = {
    0: 3,
    1: 8,
    2: 18,
    3: 24
};

const getZoneDistance = (donorZone, requestZone) => {
    if (ZONE_DISTANCE[donorZone] && ZONE_DISTANCE[donorZone][requestZone] !== undefined) {
        return ZONE_DISTANCE[donorZone][requestZone];
    }
    return 3;
};

const haversineKm = (lat1, lng1, lat2, lng2) => {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10;
};

const getDistanceKm = (donor, requestZone, hospitalCoordinates = null) => {
    if (
        hospitalCoordinates &&
        typeof hospitalCoordinates.lat === "number" &&
        typeof hospitalCoordinates.lng === "number" &&
        donor.coordinates &&
        typeof donor.coordinates.lat === "number" &&
        typeof donor.coordinates.lng === "number"
    ) {
        return haversineKm(
            hospitalCoordinates.lat,
            hospitalCoordinates.lng,
            donor.coordinates.lat,
            donor.coordinates.lng
        );
    }
    const step = getZoneDistance(donor.zone, requestZone);
    return ZONE_STEP_TO_KM[step] !== undefined ? ZONE_STEP_TO_KM[step] : 24;
};

// Check biological compatibility based on component
const checkCompatibility = (donorBlood, recipientBlood, component = "Whole Blood") => {
    if (!donorBlood || !recipientBlood) return false;

    if (component === "Plasma") {
        const recipients = PLASMA_COMPATIBILITY[donorBlood] || [];
        return recipients.includes(recipientBlood);
    }

    // Default to Whole Blood / RBC / Platelets
    const recipients = RBC_COMPATIBILITY[donorBlood] || [];
    return recipients.includes(recipientBlood);
};

// Medical Disclaimer
const CLINICAL_DISCLAIMER =
    "Potential Donor Matches — Subject to Verification. " +
    "Algorithmic matching provides coordination support only and does not establish clinical compatibility, " +
    "crossmatch clearance, or transfusion suitability. Qualified blood-bank staff must determine medical eligibility.";

/**
 * Execute Safety-First Smart Matching
 * @param {Object} criteria - Request criteria
 * @returns {Promise<Object>} Results with ranked matches and disclaimer
 */
const findMatches = async (criteria) => {
    const {
        requiredBloodGroup,
        requiredComponent = "Whole Blood",
        zone: requestZone = "Zone A",
        urgency = "Normal",
        patientName = "Patient in Need",
        requestedUnits = 1,
        maxRadiusKm = null,
        targetDate = null,
        hospitalCoordinates = null,
        excludeDonorIds = [],
        excludeCalendarUnavailable = false
    } = criteria;

    const effectiveDate = targetDate || new Date().toISOString().slice(0, 10);
    const excludedSet = new Set((excludeDonorIds || []).map((id) => String(id)));

    // Retrieve all donors from database
    const allDonors = await DonorProfile.find({}).sort({ createdAt: -1 });

    // Batch lookup per-date calendar availability for effectiveDate
    const donorIds = allDonors.map((d) => d._id);
    const calendarRecords = await DonorAvailability.find({
        donorProfile: { $in: donorIds },
        date: effectiveDate
    });
    const calendarMap = {};
    for (const rec of calendarRecords) {
        calendarMap[rec.donorProfile.toString()] = rec;
    }

    const results = [];

    for (const donor of allDonors) {
        // Optional exclusion list (used to prevent repeated notifications during escalation)
        if (excludedSet.has(donor.donorId) || excludedSet.has(donor._id.toString())) {
            continue;
        }

        // --- 1. HARD SAFETY FILTERS (Failure strictly excludes candidate) ---

        // Hard Filter A: Blood Compatibility
        const isCompatible = checkCompatibility(donor.bloodGroup, requiredBloodGroup, requiredComponent);
        if (!isCompatible) {
            continue;
        }

        // Hard Filter B: Declared Availability
        if (donor.declaredAvailability !== "available") {
            continue;
        }

        // Hard Filter C: Medical Cooldown Rule (90 days)
        if (donor.cooldownDaysRemaining > 0) {
            continue;
        }

        // Hard Filter D: Age & Weight Safety
        if (donor.age < 18 || donor.age > 75 || donor.weight < 45) {
            continue;
        }

        // Hard Filter E: Self-Reported Health Flags
        if (donor.healthy === false || donor.medicalCondition === true) {
            continue;
        }

        // Distance & Optional Radius Gate
        const distance = getZoneDistance(donor.zone, requestZone);
        const distanceKm = getDistanceKm(donor, requestZone, hospitalCoordinates);
        if (maxRadiusKm !== null && maxRadiusKm !== undefined && distanceKm > Number(maxRadiusKm)) {
            continue;
        }

        // Calendar Availability Check (independent of medical eligibility)
        const calRec = calendarMap[donor._id.toString()] || null;
        const calendarAvailability = calRec ? calRec.status : "unscheduled";
        const confirmedAvailable = calendarAvailability !== "unavailable";

        if (excludeCalendarUnavailable && !confirmedAvailable) {
            continue;
        }

        // --- 2. MULTI-FACTOR RANKING FOR QUALIFIED DONORS (Max 100 Points) ---
        let score = 0;
        const reasons = [];

        // Factor A: Blood Compatibility Specificity (Up to 50 pts)
        const isExactMatch = donor.bloodGroup === requiredBloodGroup;
        if (isExactMatch) {
            score += 50;
            reasons.push(`Exact blood group match (${donor.bloodGroup} → ${requiredBloodGroup})`);
        } else {
            score += 45;
            reasons.push(`Compatible biological match for ${requiredComponent} (${donor.bloodGroup} → ${requiredBloodGroup})`);
        }

        // Factor B: Confirmed Availability & Clean Cooldown (Up to 25 pts)
        if (calendarAvailability === "available") {
            score += 25;
            reasons.push(`Confirmed available on ${effectiveDate} with 90-day cooldown satisfied`);
        } else if (calendarAvailability === "unscheduled") {
            score += 20;
            reasons.push("Declared available with 90-day donation cooldown satisfied (calendar date unconfirmed)");
        } else {
            // Calendar marked unavailable -> do NOT treat as confirmed available donor
            score += 0;
            reasons.push(`Marked unavailable on ${effectiveDate} in donor calendar (medically eligible)`);
        }

        // Factor C: Geographic Proximity (Up to 20 pts)
        if (distance === 0) {
            score += 20;
            reasons.push(`Immediate local zone match (${donor.zone}, ~${distanceKm} km)`);
        } else if (distance === 1) {
            score += 15;
            reasons.push(`Adjacent zone proximity (${donor.zone}, ~${distanceKm} km)`);
        } else if (distance === 2) {
            score += 8;
            reasons.push(`Moderate transit distance (${donor.zone}, ~${distanceKm} km)`);
        } else {
            score += 2;
            reasons.push(`Extended zone coverage (${donor.zone}, ~${distanceKm} km)`);
        }

        // Factor D: Urgency Priority Alignment (Up to 5 pts)
        if (urgency === "Emergency") {
            score += 5;
            reasons.push("Emergency priority coordination boost");
        } else if (urgency === "Urgent") {
            score += 3;
            reasons.push("Urgent priority coordination boost");
        } else {
            score += 1;
            reasons.push("Standard coordination schedule");
        }

        results.push({
            donor: {
                id: donor.donorId,
                _id: donor._id,
                name: donor.name,
                // Mask phone for privacy in match results
                phoneMasked: donor.phone ? donor.phone.replace(/(\d{3})\d{4}(\d{3})/, "$1****$2") : "Protected",
                bloodGroup: donor.bloodGroup,
                bloodType: donor.bloodGroup,
                zone: donor.zone,
                age: donor.age,
                weight: donor.weight,
                declaredAvailability: donor.declaredAvailability,
                calendarAvailability,
                calendarNote: calRec?.note || "",
                confirmedAvailable,
                lastDonationDate: donor.lastDonationDate,
                cooldown: donor.cooldownDaysRemaining,
                eligible: true
            },
            score,
            distance,
            distanceKm,
            isExactMatch,
            reasons
        });
    }

    // Sort Descending by Calculated Score, then closer distanceKm
    results.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.distanceKm - b.distanceKm;
    });

    return {
        disclaimer: CLINICAL_DISCLAIMER,
        requestDetails: {
            patientName,
            requiredBloodGroup,
            requiredComponent,
            requestedUnits,
            zone: requestZone,
            urgency,
            targetDate: effectiveDate,
            maxRadiusKm
        },
        matchedCount: results.length,
        matches: results
    };
};

module.exports = {
    findMatches,
    checkCompatibility,
    getZoneDistance,
    getDistanceKm,
    CLINICAL_DISCLAIMER
};
