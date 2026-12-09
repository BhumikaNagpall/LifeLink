/* =====================================================
   LIFELINK - EVALUATION 2 INTEGRATION TEST SUITE
   Verifies:
   1. Smart Emergency Escalation (5 -> 10 -> 25 km, no duplicate alerts)
   2. Donor Availability Calendar (CRUD, isolation, matcher ranking)
   3. Blood Bank Inventory (incoming, issue, negative guard, tenant isolation)
   4. Donor Response & Donation Tracking (state machine, duplicate guard, timestamps)
   ===================================================== */

const http = require("http");

function makeRequest(options, data) {
    return new Promise((resolve, reject) => {
        const req = http.request(options, (res) => {
            let body = "";
            res.on("data", (chunk) => (body += chunk));
            res.on("end", () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body || "{}") });
                } catch (e) {
                    resolve({ status: res.statusCode, raw: body });
                }
            });
        });
        req.on("error", reject);
        if (data) req.write(JSON.stringify(data));
        req.end();
    });
}

async function runEvaluation2Tests() {
    console.log("=================================================");
    console.log("  LifeLink Evaluation 2 Integration Test Suite");
    console.log("=================================================");

    let passed = 0;
    let failed = 0;

    const assert = (condition, title, details = "") => {
        if (condition) {
            console.log(`[PASS] ${title}`);
            passed++;
        } else {
            console.error(`[FAIL] ${title} - Details: ${details}`);
            failed++;
        }
    };

    const suffix = Date.now();

    // ---------------------------------------------------------
    // 0. Setup: Admin, Verified Hospital A, Verified Hospital B, Unverified Hospital, Donors
    // ---------------------------------------------------------
    const adminLogin = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/auth/login", method: "POST", headers: { "Content-Type": "application/json" } },
        { email: "admin@lifelink.internal", password: "AdminSecurePass123!" }
    );
    assert(adminLogin.status === 200 && adminLogin.data.token, "0. Admin authenticated", JSON.stringify(adminLogin.data));
    const adminToken = adminLogin.data.token;

    const registerAndVerifyHospital = async (tag, zone) => {
        const email = `eval2_hosp_${tag}_${suffix}@hosp.test`;
        const password = "HospitalPass123!";
        const reg = await makeRequest(
            { hostname: "localhost", port: 5000, path: "/api/auth/register", method: "POST", headers: { "Content-Type": "application/json" } },
            {
                name: `Dr. ${tag}`,
                email,
                password,
                role: "hospital",
                institutionName: `Eval2 Hospital ${tag} ${suffix}`,
                registrationNumber: `REG-E2-${tag}-${suffix}`,
                contactPhone: "9811112222",
                zone,
                address: `100 Medical Ave, ${zone}`
            }
        );
        const profileId = reg.data.profile._id;
        await makeRequest(
            {
                hostname: "localhost",
                port: 5000,
                path: `/api/hospital/${profileId}/verify`,
                method: "PATCH",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` }
            },
            { status: "authorized_institution" }
        );
        const login = await makeRequest(
            { hostname: "localhost", port: 5000, path: "/api/auth/login", method: "POST", headers: { "Content-Type": "application/json" } },
            { email, password }
        );
        return { token: login.data.token, profileId, email };
    };

    const hospA = await registerAndVerifyHospital("A", "Zone A");
    const hospB = await registerAndVerifyHospital("B", "Zone B");

    const unverifiedReg = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/auth/register", method: "POST", headers: { "Content-Type": "application/json" } },
        { name: "Unverified Staff", email: `unv_e2_${suffix}@hosp.test`, password: "Password123!", role: "hospital" }
    );
    const unverifiedToken = unverifiedReg.data.token;

    const registerDonor = async (tag, bloodGroup, zone) => {
        const email = `eval2_donor_${tag}_${suffix}@donor.test`;
        const password = "DonorPass123!";
        const reg = await makeRequest(
            { hostname: "localhost", port: 5000, path: "/api/auth/register", method: "POST", headers: { "Content-Type": "application/json" } },
            {
                name: `Eval2 Donor ${tag} ${suffix}`,
                email,
                password,
                role: "donor",
                bloodGroup,
                age: 28,
                weight: 68,
                zone,
                phone: "9876543210"
            }
        );
        return {
            token: reg.data.token,
            donorId: reg.data.profile.donorId,
            email
        };
    };

    const donorZoneA = await registerDonor("ZoneA", "AB-", "Zone A");
    const donorZoneC = await registerDonor("ZoneC", "AB-", "Zone C");

    const hospAHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${hospA.token}` };
    const hospBHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${hospB.token}` };
    const donorAHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${donorZoneA.token}` };
    const donorCHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${donorZoneC.token}` };

    // ---------------------------------------------------------
    // 1. Donor Availability Calendar Tests
    // ---------------------------------------------------------
    const targetDate = "2026-12-20";
    const calA = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/availability/date", method: "PUT", headers: donorAHeaders },
        { date: targetDate, status: "available", note: "Morning slot free" }
    );
    assert(calA.status === 200 && calA.data.entry.status === "available", "1.1 Donor marks date as available in MongoDB");

    const calC = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/availability/date", method: "PUT", headers: donorCHeaders },
        { date: targetDate, status: "unavailable", note: "Out of town" }
    );
    assert(calC.status === 200 && calC.data.entry.status === "unavailable", "1.2 Second donor marks same date unavailable");

    // Security: Donor C cannot modify Donor A's calendar
    const calHijack = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/availability/date", method: "PUT", headers: donorCHeaders },
        { date: targetDate, status: "unavailable", donorId: donorZoneA.donorId }
    );
    assert(calHijack.status === 403, "1.3 Security: Cross-donor calendar modification blocked (403)", `Status: ${calHijack.status}`);

    // Security: Hospital cannot access /api/availability/me
    const hospCalMe = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/availability/me", method: "GET", headers: hospAHeaders }
    );
    assert(hospCalMe.status === 403, "1.4 Security: Hospital blocked from donor-only /api/availability/me (403)");

    // Medical eligibility independent of calendar availability
    const myCalC = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/availability/me?month=2026-12", method: "GET", headers: donorCHeaders }
    );
    assert(
        myCalC.status === 200 && myCalC.data.donor.medicallyEligible === true && myCalC.data.summary.unavailableCount >= 1,
        "1.5 Medical eligibility remains true independently of unavailable calendar date"
    );

    // Matcher awareness of targetDate calendar availability
    const matchCalRes = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/matcher/find-matches", method: "POST", headers: hospAHeaders },
        { requiredBloodGroup: "AB-", zone: "Zone A", urgency: "Urgent", targetDate }
    );
    const matchA = matchCalRes.data.matches.find((m) => m.donor.id === donorZoneA.donorId);
    const matchC = matchCalRes.data.matches.find((m) => m.donor.id === donorZoneC.donorId);
    assert(
        matchCalRes.status === 200 &&
        matchA?.donor.confirmedAvailable === true &&
        matchC?.donor.confirmedAvailable === false &&
        matchA.score > matchC.score,
        "1.6 Matcher ranks calendar-available donor higher and flags unavailable donor as unconfirmed"
    );

    // ---------------------------------------------------------
    // 2. Smart Emergency Escalation Tests (5 -> 10 -> 25 km)
    // ---------------------------------------------------------
    const emergReq = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/requests", method: "POST", headers: hospAHeaders },
        {
            patientName: `Emergency Patient ${suffix}`,
            requiredBloodGroup: "AB-",
            requiredComponent: "Whole Blood",
            requestedUnits: 4,
            zone: "Zone A",
            urgency: "Emergency"
        }
    );
    assert(emergReq.status === 201, "2.1 Verified Hospital A creates emergency request");
    const emergReqId = emergReq.data.request.requestId;

    // Security: Donor & unverified hospital & Hospital B blocked from escalating Hospital A's request
    const donorEsc = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/escalation/${emergReqId}/run`, method: "POST", headers: donorAHeaders },
        {}
    );
    assert(donorEsc.status === 403, "2.2 Security: Donor blocked from running emergency escalation (403)");

    const unvEsc = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/escalation/${emergReqId}/run`, method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${unverifiedToken}` } },
        {}
    );
    assert(unvEsc.status === 403, "2.3 Security: Unverified hospital blocked from escalation (403)");

    const crossEsc = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/escalation/${emergReqId}/run`, method: "POST", headers: hospBHeaders },
        {}
    );
    assert(crossEsc.status === 403, "2.4 Security: Hospital B blocked from escalating Hospital A's request (403)");

    // Run progressive escalation across 5 -> 10 -> 25 km step-by-step when response threshold is unmet
    const escRunStage1 = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/escalation/${emergReqId}/run`, method: "POST", headers: hospAHeaders },
        { radiusStepsKm: [5, 10, 25], minRequiredResponses: 4, autoExpand: false }
    );
    const escRunStage2 = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/escalation/${emergReqId}/run`, method: "POST", headers: hospAHeaders },
        { radiusStepsKm: [5, 10, 25], minRequiredResponses: 4, autoExpand: false }
    );
    const escRunStage3 = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/escalation/${emergReqId}/run`, method: "POST", headers: hospAHeaders },
        { radiusStepsKm: [5, 10, 25], minRequiredResponses: 4, autoExpand: false }
    );
    assert(
        escRunStage1.status === 200 &&
        escRunStage1.data.escalation.currentRadiusKm === 5 &&
        escRunStage2.data.escalation.currentRadiusKm === 10 &&
        escRunStage3.data.escalation.currentRadiusKm === 25 &&
        escRunStage3.data.history.length === 3,
        "2.5 Escalation expands progressively 5 -> 10 -> 25 km when response threshold is unmet",
        JSON.stringify(escRunStage3.data.escalation)
    );

    // Check zero duplicate donor invitations
    const escDetail = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/escalation/${emergReqId}`, method: "GET", headers: hospAHeaders }
    );
    const invitedDonorIds = escDetail.data.invitations.map((i) => i.donor?.donorId);
    const uniqueInvitedCount = new Set(invitedDonorIds).size;
    assert(
        escDetail.status === 200 &&
        invitedDonorIds.length === uniqueInvitedCount &&
        invitedDonorIds.includes(donorZoneA.donorId),
        "2.6 Escalation avoids notifying the same donor repeatedly"
    );

    // Re-running escalation at max radius does NOT duplicate notifications
    const escRun2 = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/escalation/${emergReqId}/run`, method: "POST", headers: hospAHeaders },
        { radiusStepsKm: [5, 10, 25], minRequiredResponses: 4 }
    );
    assert(
        escRun2.status === 200 && escRun2.data.escalatedStages.length === 0,
        "2.7 Re-running escalation at max radius does not duplicate notifications",
        JSON.stringify(escRun2.data)
    );

    // ---------------------------------------------------------
    // 3. Blood Bank Inventory Management Tests
    // ---------------------------------------------------------
    const donorInvAccess = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/inventory", method: "GET", headers: donorAHeaders }
    );
    assert(donorInvAccess.status === 403, "3.1 Security: Donor blocked from inventory endpoints (403)");

    const addStockRes = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/inventory/incoming", method: "POST", headers: hospAHeaders },
        { bloodGroup: "O-", component: "Whole Blood", units: 6, sourceOrRecipient: donorZoneA.donorId, notes: "Verified drive" }
    );
    assert(addStockRes.status === 200 && addStockRes.data.item.unitsAvailable === 6, "3.2 Hospital A records +6 incoming O- units");

    const issueOk = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/inventory/issue", method: "POST", headers: hospAHeaders },
        { bloodGroup: "O-", component: "Whole Blood", units: 2, sourceOrRecipient: "Trauma OT-1" }
    );
    assert(issueOk.status === 200 && issueOk.data.item.unitsAvailable === 4, "3.3 Hospital A issues 2 O- units (balance -> 4)");

    // Prevent negative inventory
    const issueTooMany = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/inventory/issue", method: "POST", headers: hospAHeaders },
        { bloodGroup: "O-", component: "Whole Blood", units: 10, sourceOrRecipient: "Invalid Overdraw" }
    );
    assert(issueTooMany.status === 400, "3.4 Negative inventory strictly prevented (400)");

    // Tenant isolation: Hospital B still has 0 O- units
    const hospBInv = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/inventory", method: "GET", headers: hospBHeaders }
    );
    const hospBOneg = hospBInv.data.inventory.find((i) => i.bloodGroup === "O-");
    assert(hospBInv.status === 200 && hospBOneg.unitsAvailable === 0, "3.5 Hospital B inventory isolated from Hospital A");

    // ---------------------------------------------------------
    // 4. Donor Response & 7-Stage Donation Tracking Tests
    // ---------------------------------------------------------
    // Find Donor A's invitation for emergReqId
    const donorAInbox = await makeRequest(
        { hostname: "localhost", port: 5000, path: "/api/invitations/inbox", method: "GET", headers: donorAHeaders }
    );
    const targetInv = donorAInbox.data.invitations.find((i) => i.request?.requestId === emergReqId);
    assert(Boolean(targetInv), "4.1 Donor A sees escalated invitation in inbox");

    // Donor A accepts invitation
    const acceptRes = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/invitations/${targetInv.id}/respond`, method: "PATCH", headers: donorAHeaders },
        { status: "accepted", note: "Arriving now" }
    );
    assert(acceptRes.status === 200 && acceptRes.data.invitation.status === "accepted", "4.2 Donor A accepts invitation");

    // Duplicate response blocked (409)
    const dupRespond = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/invitations/${targetInv.id}/respond`, method: "PATCH", headers: donorAHeaders },
        { status: "declined" }
    );
    assert(dupRespond.status === 409, "4.3 Duplicate donor response blocked with 409 Conflict", `Status: ${dupRespond.status}`);

    // Invalid transition blocked (none -> completed directly)
    const badTransition = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/tracking/invitations/${targetInv.id}/stage`, method: "PATCH", headers: hospAHeaders },
        { nextStage: "completed" }
    );
    assert(badTransition.status === 400, "4.4 Invalid status transition (none -> completed) rejected with 400");

    // Cross-hospital tracking update blocked (403)
    const crossTrack = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/tracking/invitations/${targetInv.id}/stage`, method: "PATCH", headers: hospBHeaders },
        { nextStage: "scheduled" }
    );
    assert(crossTrack.status === 403, "4.5 Security: Hospital B blocked from updating Hospital A tracking (403)");

    // Valid transitions: scheduled -> in_progress -> completed -> fulfilled
    const s1 = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/tracking/invitations/${targetInv.id}/stage`, method: "PATCH", headers: hospAHeaders },
        { nextStage: "scheduled", note: "Slot 10:30 AM" }
    );
    const s2 = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/tracking/invitations/${targetInv.id}/stage`, method: "PATCH", headers: hospAHeaders },
        { nextStage: "in_progress", note: "Donor at bay 2" }
    );
    const s3 = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/tracking/invitations/${targetInv.id}/stage`, method: "PATCH", headers: hospAHeaders },
        { nextStage: "completed", note: "Collection successful" }
    );
    assert(
        s1.status === 200 &&
        s2.status === 200 &&
        s3.status === 200 &&
        s3.data.trackingStage === "Donation Completed" &&
        Boolean(s3.data.donationRecord),
        "4.6 Valid transitions progress through Scheduled -> In Progress -> Completed with DonationRecord"
    );

    const fulfillRes = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/requests/${emergReqId}/fulfill`, method: "POST", headers: hospAHeaders },
        { unitsReceived: 1, clinicalNotes: "Transfused" }
    );
    assert(fulfillRes.status === 200 && fulfillRes.data.request.status === "fulfilled", "4.7 Request fulfilled");

    const trackDetail = await makeRequest(
        { hostname: "localhost", port: 5000, path: `/api/tracking/requests/${emergReqId}`, method: "GET", headers: hospAHeaders }
    );
    const stagesLogged = (trackDetail.data.request.stageTimeline || []).map((t) => t.stage);
    assert(
        trackDetail.status === 200 &&
        trackDetail.data.request.trackingStage === "Request Fulfilled" &&
        stagesLogged.includes("Request Created") &&
        stagesLogged.includes("Donors Notified") &&
        stagesLogged.includes("Donor Accepted") &&
        stagesLogged.includes("Donation Scheduled") &&
        stagesLogged.includes("Donation In Progress") &&
        stagesLogged.includes("Donation Completed") &&
        stagesLogged.includes("Request Fulfilled"),
        "4.8 Full 7-stage timeline with timestamps persisted in MongoDB",
        JSON.stringify(stagesLogged)
    );

    console.log("-------------------------------------------------");
    console.log(`Evaluation 2 Results: ${passed} passed, ${failed} failed`);
    console.log("=================================================");

    if (failed > 0) process.exit(1);
}

runEvaluation2Tests().catch((err) => {
    console.error("Evaluation 2 test suite failed:", err);
    process.exit(1);
});
