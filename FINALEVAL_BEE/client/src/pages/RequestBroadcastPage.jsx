import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../api/http";
import { useAuth } from "../context/AuthContext";
import ConfirmDialog from "../components/ConfirmDialog";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const COMPONENTS = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma"];
const ZONES = ["Zone A", "Zone B", "Zone C", "Zone D"];
const URGENCIES = ["Emergency", "Urgent", "Normal"];

const defaultDeadlineInput = () => {
  const dt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const offset = dt.getTimezoneOffset() * 60000;
  return new Date(dt.getTime() - offset).toISOString().slice(0, 16);
};

const urgencyBadgeClass = (urgency) => {
  if (urgency === "Emergency") return "ll-badge ll-badge-red";
  if (urgency === "Urgent") return "ll-badge ll-badge-amber";
  return "ll-badge ll-badge-muted";
};

const statusBadgeClass = (status) => {
  if (status === "fulfilled") return "ll-badge ll-badge-emerald";
  if (status === "coordinating") return "ll-badge ll-badge-indigo";
  if (status === "open") return "ll-badge ll-badge-amber";
  if (status === "cancelled" || status === "expired") return "ll-badge ll-badge-muted";
  return "ll-badge ll-badge-muted";
};

export default function RequestBroadcastPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [filterUrgency, setFilterUrgency] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  const [form, setForm] = useState({
    patientName: "",
    requiredBloodGroup: "O-",
    requiredComponent: "Whole Blood",
    requestedUnits: 2,
    zone: user?.profile?.zone || "Zone A",
    location: "",
    urgency: "Emergency",
    requiredByDate: defaultDeadlineInput(),
    description: ""
  });

  const [cancelTarget, setCancelTarget] = useState(null);
  const [fulfillTarget, setFulfillTarget] = useState(null);
  const [fulfillForm, setFulfillForm] = useState({
    donorId: "",
    unitsReceived: 1,
    clinicalNotes: ""
  });
  const [actionBusy, setActionBusy] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient.getRequests();
      setRequests(Array.isArray(res?.requests) ? res.requests : []);
    } catch (err) {
      setError(err.message || "Failed to load blood requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleBroadcast = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        requestedUnits: Number(form.requestedUnits),
        requiredByDate: form.requiredByDate
          ? new Date(form.requiredByDate).toISOString()
          : undefined
      };
      const res = await apiClient.createRequest(payload);
      if (res?.success && res.request) {
        setNotice(`Request ${res.request.requestId} broadcast successfully.`);
        setForm((prev) => ({
          ...prev,
          patientName: "",
          location: "",
          description: "",
          requiredByDate: defaultDeadlineInput()
        }));
        await loadRequests();
      }
    } catch (err) {
      setError(err.message || "Could not broadcast request.");
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setActionBusy(true);
    setError("");
    try {
      await apiClient.cancelRequest(cancelTarget.requestId, "Cancelled via Hospital Broadcast Console");
      setNotice(`Request ${cancelTarget.requestId} cancelled.`);
      setCancelTarget(null);
      await loadRequests();
    } catch (err) {
      setError(err.message || "Failed to cancel request.");
    } finally {
      setActionBusy(false);
    }
  };

  const submitFulfill = async (e) => {
    e.preventDefault();
    if (!fulfillTarget) return;
    setActionBusy(true);
    setError("");
    try {
      await apiClient.fulfillRequest(fulfillTarget.requestId, {
        donorId: fulfillForm.donorId.trim() || undefined,
        unitsReceived: Number(fulfillForm.unitsReceived) || 1,
        clinicalNotes: fulfillForm.clinicalNotes.trim()
      });
      setNotice(`Request ${fulfillTarget.requestId} marked fulfilled with verified outcome.`);
      setFulfillTarget(null);
      setFulfillForm({ donorId: "", unitsReceived: 1, clinicalNotes: "" });
      await loadRequests();
    } catch (err) {
      setError(err.message || "Failed to fulfill request.");
    } finally {
      setActionBusy(false);
    }
  };

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (filterUrgency !== "all" && r.urgency !== filterUrgency) return false;
      if (filterStatus !== "all" && r.status !== filterStatus) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hay = `${r.requestId} ${r.patientName} ${r.hospitalName} ${r.requiredBloodGroup}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, filterUrgency, filterStatus, searchTerm]);

  return (
    <div>
      <div className="ll-page-header">
        <div>
          <div className="ll-kicker">HOSPITAL COORDINATION</div>
          <h1 className="ll-page-title">Blood Request Broadcast</h1>
          <p className="ll-page-subtitle">
            Publish clinical blood requirements directly to MongoDB and launch matching or emergency escalation.
          </p>
        </div>
        <button type="button" className="ll-btn ll-btn-secondary" onClick={loadRequests} disabled={loading}>
          ↻ Refresh
        </button>
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}
      {notice && <div className="ll-alert ll-alert-success">{notice}</div>}

      <div className="ll-grid-2" style={{ alignItems: "start" }}>
        <div className="ll-card">
          <h2 style={{ fontSize: 20, marginBottom: 4 }}>Broadcast New Blood Request</h2>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
            Facility: <strong>{user?.profile?.institutionName || user?.name}</strong>
          </p>

          <form onSubmit={handleBroadcast}>
            <div className="ll-field">
              <label htmlFor="req-patient">Patient Reference / Name</label>
              <input
                id="req-patient"
                className="ll-input"
                required
                value={form.patientName}
                onChange={(e) => setForm({ ...form, patientName: e.target.value })}
                placeholder="e.g. Emergency Trauma OT-2"
              />
            </div>

            <div className="ll-grid-2">
              <div className="ll-field">
                <label htmlFor="req-bg">Blood Group</label>
                <select
                  id="req-bg"
                  className="ll-select"
                  value={form.requiredBloodGroup}
                  onChange={(e) => setForm({ ...form, requiredBloodGroup: e.target.value })}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
              <div className="ll-field">
                <label htmlFor="req-comp">Component</label>
                <select
                  id="req-comp"
                  className="ll-select"
                  value={form.requiredComponent}
                  onChange={(e) => setForm({ ...form, requiredComponent: e.target.value })}
                >
                  {COMPONENTS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="ll-grid-3">
              <div className="ll-field">
                <label htmlFor="req-units">Units (1–20)</label>
                <input
                  id="req-units"
                  type="number"
                  min={1}
                  max={20}
                  required
                  className="ll-input"
                  value={form.requestedUnits}
                  onChange={(e) => setForm({ ...form, requestedUnits: e.target.value })}
                />
              </div>
              <div className="ll-field">
                <label htmlFor="req-zone">Zone</label>
                <select
                  id="req-zone"
                  className="ll-select"
                  value={form.zone}
                  onChange={(e) => setForm({ ...form, zone: e.target.value })}
                >
                  {ZONES.map((z) => (
                    <option key={z} value={z}>{z}</option>
                  ))}
                </select>
              </div>
              <div className="ll-field">
                <label htmlFor="req-urgency">Urgency</label>
                <select
                  id="req-urgency"
                  className="ll-select"
                  value={form.urgency}
                  onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                >
                  {URGENCIES.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="ll-grid-2">
              <div className="ll-field">
                <label htmlFor="req-location">Ward / Location</label>
                <input
                  id="req-location"
                  className="ll-input"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="e.g. Surgical ICU, Wing B"
                />
              </div>
              <div className="ll-field">
                <label htmlFor="req-deadline">Required By</label>
                <input
                  id="req-deadline"
                  type="datetime-local"
                  required
                  className="ll-input"
                  value={form.requiredByDate}
                  onChange={(e) => setForm({ ...form, requiredByDate: e.target.value })}
                />
              </div>
            </div>

            <div className="ll-field">
              <label htmlFor="req-desc">Clinical Notes</label>
              <textarea
                id="req-desc"
                rows={2}
                className="ll-textarea"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Optional clinical context for coordination staff"
              />
            </div>

            {form.urgency === "Emergency" && (
              <div className="ll-alert ll-alert-warning" style={{ fontSize: 12 }}>
                Emergency requests qualify for progressive radius escalation (5 km → 10 km → 25 km) in the Emergency Escalation module.
              </div>
            )}

            <button type="submit" className="ll-btn ll-btn-primary" style={{ width: "100%" }} disabled={submitting}>
              {submitting ? "Broadcasting..." : "Broadcast Blood Request"}
            </button>
          </form>
        </div>

        <div className="ll-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
            <h2 style={{ fontSize: 20 }}>Active & Recent Requests ({filteredRequests.length})</h2>
          </div>

          <div className="ll-grid-3" style={{ marginBottom: 14 }}>
            <input
              className="ll-input"
              placeholder="Search ID, patient, blood..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select className="ll-select" value={filterUrgency} onChange={(e) => setFilterUrgency(e.target.value)}>
              <option value="all">All Urgencies</option>
              {URGENCIES.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
            <select className="ll-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="coordinating">Coordinating</option>
              <option value="fulfilled">Fulfilled</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
            </select>
          </div>

          {loading ? (
            <div className="ll-empty">Loading blood requests...</div>
          ) : filteredRequests.length === 0 ? (
            <div className="ll-empty">No blood requests match the selected filters.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {filteredRequests.map((reqItem) => {
                const isActive = reqItem.status === "open" || reqItem.status === "coordinating";
                return (
                  <div
                    key={reqItem.requestId}
                    style={{
                      border: "1px solid var(--slate-border)",
                      borderRadius: 12,
                      padding: 14,
                      background: "#fff"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
                          {reqItem.requestId} · {reqItem.hospitalName}
                        </div>
                        <h3 style={{ fontSize: 16, marginTop: 2 }}>{reqItem.patientName}</h3>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <span className="ll-badge ll-badge-red">{reqItem.requiredBloodGroup}</span>
                        <span className={urgencyBadgeClass(reqItem.urgency)}>{reqItem.urgency}</span>
                        <span className={statusBadgeClass(reqItem.status)}>{reqItem.status}</span>
                      </div>
                    </div>

                    <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
                      {reqItem.requestedUnits} unit(s) · {reqItem.requiredComponent} · {reqItem.zone} · Due{" "}
                      {new Date(reqItem.requiredByDate).toLocaleString()}
                    </div>

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                      {isActive && (
                        <>
                          <button
                            type="button"
                            className="ll-btn ll-btn-secondary"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            onClick={() => navigate(`/matcher?requestId=${encodeURIComponent(reqItem.requestId)}`)}
                          >
                            Find Matches
                          </button>
                          <button
                            type="button"
                            className="ll-btn ll-btn-amber"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            onClick={() => navigate(`/escalation?requestId=${encodeURIComponent(reqItem.requestId)}`)}
                          >
                            Escalate Search
                          </button>
                          <button
                            type="button"
                            className="ll-btn ll-btn-emerald"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            onClick={() => {
                              setFulfillTarget(reqItem);
                              setFulfillForm({
                                donorId: "",
                                unitsReceived: reqItem.requestedUnits || 1,
                                clinicalNotes: ""
                              });
                            }}
                          >
                            Verify & Fulfill
                          </button>
                          <button
                            type="button"
                            className="ll-btn ll-btn-secondary"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            onClick={() => setCancelTarget(reqItem)}
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="ll-btn ll-btn-secondary"
                        style={{ padding: "6px 10px", fontSize: 12 }}
                        onClick={() => navigate(`/tracking?requestId=${encodeURIComponent(reqItem.requestId)}`)}
                      >
                        Track Lifecycle
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Blood Request"
        message={`Cancel request ${cancelTarget?.requestId} for ${cancelTarget?.patientName}? Any pending donor invitations will also be cancelled.`}
        confirmLabel="Cancel Request"
        danger
        busy={actionBusy}
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />

      {fulfillTarget && (
        <div className="ll-modal-backdrop" role="dialog" aria-modal="true">
          <div className="ll-modal">
            <h3 style={{ marginBottom: 6 }}>Verify & Fulfill Request</h3>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 14 }}>
              Request <strong>{fulfillTarget.requestId}</strong> ({fulfillTarget.requiredBloodGroup})
            </p>
            <form onSubmit={submitFulfill}>
              <div className="ll-field">
                <label htmlFor="fulfill-donor">Fulfilling Donor ID (optional)</label>
                <input
                  id="fulfill-donor"
                  className="ll-input"
                  value={fulfillForm.donorId}
                  onChange={(e) => setFulfillForm({ ...fulfillForm, donorId: e.target.value })}
                  placeholder="e.g. DNR-2026-001"
                />
              </div>
              <div className="ll-field">
                <label htmlFor="fulfill-units">Verified Units Received</label>
                <input
                  id="fulfill-units"
                  type="number"
                  min={1}
                  max={20}
                  required
                  className="ll-input"
                  value={fulfillForm.unitsReceived}
                  onChange={(e) => setFulfillForm({ ...fulfillForm, unitsReceived: e.target.value })}
                />
              </div>
              <div className="ll-field">
                <label htmlFor="fulfill-notes">Clinical Verification Notes</label>
                <textarea
                  id="fulfill-notes"
                  rows={2}
                  className="ll-textarea"
                  value={fulfillForm.clinicalNotes}
                  onChange={(e) => setFulfillForm({ ...fulfillForm, clinicalNotes: e.target.value })}
                  placeholder="Crossmatch and transfusion verification summary"
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="ll-btn ll-btn-secondary"
                  onClick={() => setFulfillTarget(null)}
                  disabled={actionBusy}
                >
                  Close
                </button>
                <button type="submit" className="ll-btn ll-btn-emerald" disabled={actionBusy}>
                  {actionBusy ? "Saving..." : "Confirm Fulfillment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
