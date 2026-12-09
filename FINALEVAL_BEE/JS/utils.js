/* =====================================================
   UTILS - UTILITY FUNCTIONS
   ===================================================== */

/* =====================================================
   UTILITY FUNCTIONS
   ===================================================== */

function formatDate(dateString) {

    if (!dateString) {

        return "-";

    }


    const date =
        new Date(
            dateString
        );


    if (
        Number.isNaN(
            date.getTime()
        )
    ) {

        return dateString;

    }


    return date.toLocaleDateString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "numeric"
        }
    );

}


function escapeHTML(value) {

    if (
        value === null ||
        value === undefined
    ) {

        return "";

    }


    return String(value)
        .replace(
            /&/g,
            "&amp;"
        )
        .replace(
            /</g,
            "&lt;"
        )
        .replace(
            />/g,
            "&gt;"
        )
        .replace(
            /"/g,
            "&quot;"
        )
        .replace(
            /'/g,
            "&#039;"
        );

}


/* =====================================================
   GENERAL MESSAGE FUNCTION
   ===================================================== */

function showMessage(
    message,
    type = "success"
) {

    const element =
        document.getElementById(
            "message"
        );


    if (!element) return;


    element.textContent =
        message;

    element.className =
        `wizard-message ${type}`;

}


/* =====================================================
   EXPOSE FUNCTIONS FOR INLINE HTML (SAFE DEFERRED BIND)
   ===================================================== */

function bindGlobalHandlers() {
    const names = [
        "showPage",
        "wizardNext",
        "wizardBack",
        "returnToHealthQuestion",
        "continueRegistrationFromStopped",
        "goToDashboardFromRegistration",
        "continueFromMedicationDetails",
        "openDonorProfile",
        "closeDonorProfile",
        "addDonationFromProfile",
        "closeDonationModal",
        "openRequestModal",
        "closeRequestModal",
        "runMatchForRequest",
        "showMatchExplanation",
        "closeMatchExplanation",
        "contactDonor",
        "contactProfileDonor",
        "deleteProfileDonor",
        "handleHealthyChoice",
        "deleteMessage",
        "deleteRequest"
    ];
    names.forEach((fnName) => {
        if (typeof window[fnName] === "function") {
            return;
        }
        try {
            const ref = eval(fnName);
            if (typeof ref === "function") {
                window[fnName] = ref;
            }
        } catch {
            // Function may be defined in a later script or omitted
        }
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindGlobalHandlers);
} else {
    bindGlobalHandlers();
}