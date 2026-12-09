/* =====================================================
   REQUESTS - CRUD, DISPLAY, FILTER
   ===================================================== */

/* =====================================================
   REQUEST FORMS
   ===================================================== */

function initializeForms() {

    const requestForm =
        document.getElementById(
            "requestForm"
        );


    requestForm?.addEventListener(
        "submit",
        handleMatcherForm
    );


    const modalRequestForm =
        document.getElementById(
            "modalRequestForm"
        );


    modalRequestForm?.addEventListener(
        "submit",
        handleModalRequest
    );


    const donationForm =
        document.getElementById(
            "donationForm"
        );


    donationForm?.addEventListener(
        "submit",
        handleDonationForm
    );


    const contactForm =
        document.getElementById(
            "contactForm"
        );


    contactForm?.addEventListener(
        "submit",
        handleContactForm
    );

}


function compareRequestPriority(
    a,
    b
) {

    const priority = {

        "Emergency": 3,
        "Urgent": 2,
        "Normal": 1

    };


    return (
        (priority[b.urgency] || 0) -
        (priority[a.urgency] || 0)
    );

}


function displayRequests() {

    const container =
        document.getElementById(
            "requestsList"
        );


    if (!container) return;


    let filtered =
        [...requests];


    if (
        currentRequestFilter !==
        "all"
    ) {

        filtered =
            filtered.filter(
                request =>
                    request.urgency ===
                    currentRequestFilter
            );

    }


    filtered.sort(
        compareRequestPriority
    );


    if (
        filtered.length === 0
    ) {

        container.innerHTML = `
            <div class="empty-state">
                No blood requests found.
            </div>
        `;

        return;

    }


    container.innerHTML =
        filtered
            .map(
                createRequestCard
            )
            .join("");

}

const isAdmin = window.api?.getUser()?.role === "admin";
function createRequestCard(request) {

    const urgency = request.urgency || "Normal";
    const urgencyClass = urgency.toLowerCase();
    const blood = request.requiredBloodType || request.bloodType || "-";

    return `
        <div class="request-card" id="request-${escapeHTML(request.id)}">
            <div class="request-main">
                <div class="request-icon ${urgencyClass}">
                    ${urgency === "Emergency" ? "🚨" : urgency === "Urgent" ? "🔴" : "🟢"}
                </div>
                <div>
                    <h3>${escapeHTML(request.patientName)}</h3>
                    <p>Blood Group: <strong>${escapeHTML(blood)}</strong></p>
                    <span class="priority-badge priority-${urgencyClass}">${escapeHTML(urgency)}</span>
                </div>
            </div>
            <div>
                <div class="request-zone-label">📍 ${escapeHTML(request.zone)}</div>
                <div class="request-zone-label">🩸 ${request.requestedUnits || 1} unit(s)</div>
                <div style="display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap;">
                    <button class="small-btn" onclick="runMatchForRequest('${escapeHTML(request.id)}')">
                        🔍 Find Donors
                    </button>
                    <button class="small-btn" onclick="openReactModule('/escalation?requestId=${encodeURIComponent(request.requestId || request.id)}')">
                        🚨 Escalate
                    </button>
                    <button class="small-btn" onclick="openReactModule('/tracking?requestId=${encodeURIComponent(request.requestId || request.id)}')">
                        📍 Track
                    </button>
                    ${isAdmin ? `
    <button class="danger-btn" onclick="deleteRequest('${escapeHTML(request.id)}')" style="padding: 7px 14px; font-size: 11px;">
        🗑️ Delete
    </button>
` : ""}
                </div>
            </div>
        </div>
    `;
}

/* =====================================================
   DELETE REQUEST
   ===================================================== */

function deleteRequest(requestId) {
    if (!requestId) return;

    // Find the request
    const request = requests.find(item => String(item.id) === String(requestId));
    if (!request) return;

    // Confirm deletion
    const confirmed = confirm(
        `Delete blood request for "${request.patientName}"?\n\n` +
        `Blood Group: ${request.requiredBloodType || request.bloodType || "-"}\n` +
        `Zone: ${request.zone}\n` +
        `Priority: ${request.urgency}\n\n` +
        `This action cannot be undone!`
    );

    if (!confirmed) return;

    // Remove from requests array
    requests = requests.filter(item => String(item.id) !== String(requestId));

    // Save to localStorage
    saveRequests();

    // Update UI
    displayRequests();
    updateDashboard();

    // Show success message
    const container = document.getElementById("requestsList");
    if (container) {
        const msg = document.createElement("div");
        msg.style.cssText = `
            padding: 12px 16px;
            background: var(--emerald-light);
            border: 2px solid rgba(45, 125, 70, 0.15);
            border-radius: var(--radius-md);
            color: var(--emerald);
            font-weight: 600;
            font-size: 13px;
            margin-bottom: 12px;
        `;
        msg.textContent = `✅ Request for "${request.patientName}" deleted successfully!`;
        container.prepend(msg);
        
        setTimeout(() => {
            if (msg.parentNode) msg.remove();
        }, 3000);
    }
}


/* =====================================================
   REQUEST MODAL
   ===================================================== */

function openRequestModal() {

    requestModal?.classList.add(
        "show"
    );

}


function closeRequestModal() {

    requestModal?.classList.remove(
        "show"
    );

}


function handleModalRequest(event) {

    event.preventDefault();


    const patientName =
        document.getElementById(
            "modalPatientName"
        )?.value.trim() || "";

    const bloodType =
        document.getElementById(
            "modalBloodType"
        )?.value || "";

    const zone =
        document.getElementById(
            "modalZone"
        )?.value || "";

    const urgency =
        document.getElementById(
            "modalUrgency"
        )?.value || "";


    if (
        !patientName ||
        !bloodType ||
        !zone ||
        !urgency
    ) {

        return;

    }


    const request = {

        id:
            "REQ-" +
            Date.now(),

        patientName:
            patientName,

        requiredBloodType:
            bloodType,

        bloodType:
            bloodType,

        zone:
            zone,

        urgency:
            urgency,

        requestedUnits:
            1,

        status:
            "Searching",

        createdAt:
            new Date().toISOString()

    };


    requests.push(
        request
    );

    saveRequests();


    event.target.reset();

    closeRequestModal();

    displayRequests();

    updateDashboard();

}

// --- Backend Request API Extensions ---
async function loadRequestsFromBackend() {
    if (window.api && typeof window.api.getRequests === "function") {
        try {
            const res = await window.api.getRequests();
            if (res && res.success && Array.isArray(res.requests)) {
                if (res.requests.length > 0) {
                    requests = res.requests;
                    saveRequests();
                }
                if (typeof updateDashboard === "function") {
                    updateDashboard();
                }
            }
        } catch (e) {
            console.warn("Could not load requests from backend API:", e.message);
        }
    }
    displayRequests();
}
window.loadRequestsFromBackend = loadRequestsFromBackend;

// Override handleModalRequest to post to backend
handleModalRequest = async function(event) {
    event.preventDefault();

    const patientName = document.getElementById("modalPatientName")?.value.trim() || "";
    const bloodType = document.getElementById("modalBloodType")?.value || "";
    const zone = document.getElementById("modalZone")?.value || "";
    const urgency = document.getElementById("modalUrgency")?.value || "";

    if (!patientName || !bloodType || !zone || !urgency) {
        alert("Please complete all required fields.");
        return;
    }

    const payload = {
        patientName: patientName,
        requiredBloodGroup: bloodType,
        bloodType: bloodType,
        zone: zone,
        urgency: urgency,
        requestedUnits: 1,
        hospitalName: "LifeLink Hospital"
    };

    let createdReq = null;
    try {
        if (window.api && typeof window.api.createRequest === "function") {
            const res = await window.api.createRequest(payload);
            if (res && res.success && res.request) {
                createdReq = res.request;
            }
        }
    } catch (e) {
        console.warn("Backend create request error, saving locally:", e.message);
    }

    const request = createdReq || {
        id: "REQ-" + Date.now(),
        ...payload,
        status: "open",
        createdAt: new Date().toISOString()
    };

    requests.unshift(request);
    saveRequests();

    event.target.reset();
    closeRequestModal();
    displayRequests();
    updateDashboard();
};
window.handleModalRequest = handleModalRequest;

// Override deleteRequest to call backend
deleteRequest = async function(requestId) {
    if (!requestId) return;

    const user = window.api?.getUser();

    if (!user || user.role !== "admin") {
        alert("Access denied! Only administrators can delete blood requests.");
        return;
    }

    const request = requests.find(item => String(item.id) === String(requestId));
    if (!request) return;

    const confirmed = confirm(
        `Delete blood request for "${request.patientName}"?\n\n` +
        `Blood Group: ${request.requiredBloodGroup || request.bloodType || "-"}\n` +
        `Zone: ${request.zone}\n` +
        `Priority: ${request.urgency}\n\n` +
        `This action cannot be undone!`
    );

    if (!confirmed) return;

    try {
        if (!window.api || typeof window.api.deleteRequest !== "function") {
            throw new Error("Delete service is unavailable.");
        }

        await window.api.deleteRequest(requestId);

        requests = requests.filter(item => String(item.id) !== String(requestId));

        saveRequests();
        displayRequests();
        updateDashboard();

        alert("Blood request deleted successfully.");

    } catch (e) {
        console.error("Delete request failed:", e);
        alert(e.message || "Unable to delete blood request.");
    }
};

window.deleteRequest = deleteRequest;