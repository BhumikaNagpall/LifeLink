import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { apiClient } from "../api/http";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const COMPONENTS = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma"];
const ZONES = ["Zone A", "Zone B", "Zone C", "Zone D"];
const URGENCIES = ["Emergency", "Urgent", "Normal"];

export default function LiveMatcherPage() {
  const [searchParams] = useSearchParams();
  const initialRequestId = searchParams.get("requestId") || "";

  const [requests, setRequests] = useState([]);
  const [selectedRequestId, setSelectedRequestId] = useState(initialRequestId);
  const [criteria, setCriteria] = useState({
    patientName: "Emergency Patient",
    requiredBloodGroup: "O-",
    requiredComponent: "Whole Blood",
    zone: "Zone A",
    urgency: "Emergency",
    requestedUnits: 2,
    targetDate: new Date().toISOString().slice(0, 10)
  });

  const [matchPayload, setMatchPayload] = useState(null);
  const [invitationsByDonor, setInvitationsByDonor] = useState({});
  const [loading, setLoading] = useState(false);
  const [invitingDonorId, setInvitingDonorId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expandedDonorId, setExpandedDonorId] = useState("");

  const loadOpenRequests = useCallback(async () => {
    try {
      const res = await apiClient.getRequests();
      const list = Array.isArray(res?.requests) ? res.requests : [];
      const active = list.filter((r) => r.status === "open" || r.status === "coordinating");
      setRequests(active);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadExistingInvitations = useCallback(async (reqId) => {
    if (!reqId) {
      setInvitationsByDonor({});
      return;
    }
    try {
      const res = await apiClient.getInvitationsForRequest(reqId);
      const map = {};
      (res?.invitations || []).forEach((inv) => {
        const dId = inv.donor?.donorId;
        if (dId) map[dId] = inv;
      });
      setInvitationsByDonor(map);
    } catch {
      setInvitationsByDonor({});
    }
  }, []);

  const runMatchForRequestId = useCallback(
    async (reqId) => {
      if (!reqId) return;
      setLoading(true);
      setError("");
      setNotice("");
      try {
        const res = await apiClient.findMatchesForRequest(reqId, {
          targetDate: criteria.targetDate
        });
        setMatchPayload(res);
        await loadExistingInvitations(reqId);
      } catch (err) {
        setError(err.message || "Failed to run matching for request.");
      } finally {
        setLoading(false);
      }
    },
    [criteria.targetDate, loadExistingInvitations]
  );

  useEffect(() => {
    loadOpenRequests();
  }, [loadOpenRequests]);

  useEffect(() => {
    if (initialRequestId) {
      setSelectedRequestId(initialRequestId);
      runMatchForRequestId(initialRequestId);
    }
  }, [initialRequestId, runMatchForRequestId]);

  const handleSelectRequest = (reqId) => {
    setSelectedRequestId(reqId);
    const found = requests.find((r) => r.requestId === reqId);
    if (found) {
      setCriteria((prev) => ({
        ...prev,
        patientName: found.patientName,
        requiredBloodGroup: found.requiredBloodGroup,
        requiredComponent: found.requiredComponent || "Whole Blood",
        zone: found.zone,
        urgency: found.urgency,
        requestedUnits: found.requestedUnits || 1
      }));
      runMatchForRequestId(reqId);
    }
  };

  const handleRunCustomMatch = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      if (selectedRequestId) {
        await runMatchForRequestId(selectedRequestId);
      } else {
        const res = await apiClient.findMatches({
          ...criteria,
          requestedUnits: Number(criteria.requestedUnits) || 1
        });
        setMatchPayload(res);
        setInvitationsByDonor({});
      }
    } catch (err) {
      setError(err.message || "Matching failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendInvitation = async (match) => {
    if (!selectedRequestId) {
      setError("Select an existing blood request above before sending an invitation.");
      return;
    }
    const donorId = match.donor.id;
    setInvitingDonorId(donorId);
    setError("");
    setNotice("");
    try {
      const res = await apiClient.sendInvitation({
        requestId: selectedRequestId,
        donorId,
        matchScore: match.score,
        matchReasons: match.reasons
      });
      if (res?.success) {
        setNotice(`Invitation sent to ${match.donor.name} (${donorId}).`);
        await loadExistingInvitations(selectedRequestId);
      }
    } catch (err) {
      setError(err.message || "Could not dispatch invitation.");
    } finally {
      setInvitingDonorId("");
    }
  };

  const matches = matchPayload?.matches || [];

  return (
    <div>
      <div className="ll-page-header">
        <div>
          <div className="ll-kicker">ALGORITHMIC COORDINATION</div>
          <h1 className="ll-page-title">Live Donor Matching</h1>
          <p className="ll-page-subtitle">
            Safety-filtered ABO/Rh compatibility, 90-day cooldown enforcement, distance ranking, and calendar availability.
          </p>
        </div>
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}
      {notice && <div className="ll-alert ll-alert-success">{notice}</div>}

      <div className="ll-card" style={{ marginBottom: 18 }}>
        <form onSubmit={handleRunCustomMatch}>
          <div className="ll-grid-3" style={{ marginBottom: 10 }}>
            <div className="ll-field">
              <label htmlFor="lm-req">Target Database Request (for outreach)</label>
              <select
                id="lm-req"
                className="ll-select"
                value={selectedRequestId}
                onChange={(e) => handleSelectRequest(e.target.value)}
              >
                <option value="">-- Ad-hoc Simulation (No Request Selected) --</option>
                {requests.map((r) => (
                  <option key={r.requestId} value={r.requestId}>
                    {r.requestId} · {r.requiredBloodGroup} ({r.urgency}) · {r.patientName}
                  </option>
                ))}
              </select>
            </div>
            <div className="ll-field">
              <label htmlFor="lm-bg">Required Blood Group</label>
              <select
                id="lm-bg"
                className="ll-select"
                disabled={Boolean(selectedRequestId)}
                value={criteria.requiredBloodGroup}
                onChange={(e) => setCriteria({ ...criteria, requiredBloodGroup: e.target.value })}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div className="ll-field">
              <label htmlFor="lm-comp">Component</label>
              <select
                id="lm-comp"
                className="ll-select"
                disabled={Boolean(selectedRequestId)}
                value={criteria.requiredComponent}
                onChange={(e) => setCriteria({ ...criteria, requiredComponent: e.target.value })}
              >
                {COMPONENTS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="ll-grid-4" style={{ alignItems: "end" }}>
            <div className="ll-field" style={{ marginBottom: 0 }}>
              <label htmlFor="lm-zone">Hospital Zone</label>
              <select
                id="lm-zone"
                className="ll-select"
                disabled={Boolean(selectedRequestId)}
                value={criteria.zone}
                onChange={(e) => setCriteria({ ...criteria, zone: e.target.value })}
              >
                {ZONES.map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
            </div>
            <div className="ll-field" style={{ marginBottom: 0 }}>
              <label htmlFor="lm-urg">Urgency</label>
              <select
                id="lm-urg"
                className="ll-select"
                disabled={Boolean(selectedRequestId)}
                value={criteria.urgency}
                onChange={(e) => setCriteria({ ...criteria, urgency: e.target.value })}
              >
                {URGENCIES.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div className="ll-field" style={{ marginBottom: 0 }}>
              <label htmlFor="lm-date">Target Donation Date</label>
              <input
                id="lm-date"
                type="date"
                className="ll-input"
                value={criteria.targetDate}
                onChange={(e) => setCriteria({ ...criteria, targetDate: e.target.value })}
              />
            </div>
            <button type="submit" className="ll-btn ll-btn-primary" disabled={loading} style={{ height: 41 }}>
              {loading ? "Evaluating Pool..." : "Run Live Match"}
            </button>
          </div>
        </form>
      </div>

      {matchPayload?.disclaimer && (
        <div className="ll-alert ll-alert-warning" style={{ fontSize: 12 }}>
          <strong>Clinical Safety Notice:</strong> {matchPayload.disclaimer}
        </div>
      )}

      {loading ? (
        <div className="ll-card ll-empty">Evaluating eligible donors in MongoDB...</div>
      ) : !matchPayload ? (
        <div className="ll-card ll-empty">
          Select a blood request or click <strong>Run Live Match</strong> to inspect ranked eligible donors.
        </div>
      ) : matches.length === 0 ? (
        <div className="ll-card ll-empty">
          <h3>No Eligible Donors Found</h3>
          <p style={{ margin: "6px 0 0" }}>
            Try expanding the search in the Emergency Escalation console or checking another date.
          </p>
        </div>
      ) : (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h2 style={{ fontSize: 20 }}>{matches.length} Ranked Eligible Candidate(s)</h2>
            {selectedRequestId && (
              <span className="ll-badge ll-badge-indigo">Linked Request: {selectedRequestId}</span>
            )}
          </div>

          <div className="ll-grid-2">
            {matches.map((m) => {
              const d = m.donor;
              const existingInv = invitationsByDonor[d.id];
              const calAvail = d.calendarAvailability || "unscheduled";
              const isExpanded = expandedDonorId === d.id;

              return (
                <div key={d.id} className="ll-card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
                        {d.id} · {d.zone}
                        {m.distanceKm !== undefined ? ` (~${m.distanceKm} km)` : ""}
                      </div>
                      <h3 style={{ fontSize: 18, marginTop: 2 }}>{d.name}</h3>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                        Phone: {d.phoneMasked} · Cooldown: {d.cooldown === 0 ? "Clear" : `${d.cooldown}d`}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span className="ll-badge ll-badge-red" style={{ fontSize: 13 }}>{d.bloodGroup}</span>
                      <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text-primary)", marginTop: 4 }}>
                        {m.score} pts
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                    <span className="ll-badge ll-badge-emerald">Medically Eligible</span>
                    <span
                      className={`ll-badge ${
                        calAvail === "available"
                          ? "ll-badge-emerald"
                          : calAvail === "unavailable"
                          ? "ll-badge-amber"
                          : "ll-badge-muted"
                      }`}
                    >
                      Calendar ({criteria.targetDate}): {calAvail}
                    </span>
                    {existingInv && (
                      <span className="ll-badge ll-badge-indigo">
                        Invited ({existingInv.status})
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="ll-btn ll-btn-secondary"
                      style={{ fontSize: 12, padding: "7px 11px" }}
                      onClick={() => setExpandedDonorId(isExpanded ? "" : d.id)}
                    >
                      {isExpanded ? "Hide Reasons" : `Why Matched? (${m.reasons.length})`}
                    </button>

                    {selectedRequestId && (
                      <button
                        type="button"
                        className="ll-btn ll-btn-primary"
                        style={{ fontSize: 12, padding: "7px 12px" }}
                        disabled={Boolean(existingInv) || invitingDonorId === d.id || calAvail === "unavailable"}
                        title={
                          calAvail === "unavailable"
                            ? "Donor marked unavailable on target date"
                            : ""
                        }
                        onClick={() => handleSendInvitation(m)}
                      >
                        {existingInv
                          ? `Invitation: ${existingInv.status}`
                          : invitingDonorId === d.id
                          ? "Sending..."
                          : "Send Invitation"}
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <ul style={{ marginTop: 12, marginBottom: 0, paddingLeft: 18, fontSize: 12, color: "var(--text-secondary)" }}>
                      {m.reasons.map((reason, idx) => (
                        <li key={idx} style={{ marginBottom: 3 }}>{reason}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
