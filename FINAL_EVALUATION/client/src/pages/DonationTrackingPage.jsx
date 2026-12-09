import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { apiClient } from "../api/http";
import { useAuth } from "../context/AuthContext";
import ConfirmDialog from "../components/ConfirmDialog";

const STAGES = [
  "Request Created",
  "Donors Notified",
  "Donor Accepted",
  "Donation Scheduled",
  "Donation In Progress",
  "Donation Completed",
  "Request Fulfilled"
];

const NEXT_STAGE_BUTTON = {
  none: { nextStage: "scheduled", label: "Schedule Donation" },
  scheduled: { nextStage: "in_progress", label: "Mark In Progress" },
  in_progress: { nextStage: "completed", label: "Complete Donation" }
};

export default function DonationTrackingPage() {
  const { user, isHospitalVerified } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryRequestId = searchParams.get("requestId") || "";

  const [requests, setRequests] = useState([]);
  const [selectedId, setSelectedId] = useState(queryRequestId);
  const [detail, setDetail] = useState(null);
  const [autoPoll, setAutoPoll] = useState(true);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [stageNote, setStageNote] = useState("");
  const [confirmStage, setConfirmStage] = useState(null);
  const [confirmFulfill, setConfirmFulfill] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isHospitalOrAdmin = (user?.role === "hospital" && isHospitalVerified) || user?.role === "admin";

  const loadList = useCallback(async () => {
    try {
      const res = await apiClient.getTrackedRequests();
      const list = Array.isArray(res?.requests) ? res.requests : [];
      setRequests(list);
      if (!selectedId && list.length > 0) {
        setSelectedId(list[0].requestId);
        setSearchParams({ requestId: list[0].requestId });
      }
    } catch (err) {
      setError(err.message || "Failed to load tracked requests.");
    } finally {
      setLoadingList(false);
    }
  }, [selectedId, setSearchParams]);

  const loadDetail = useCallback(async (reqId) => {
    if (!reqId) return;
    setLoadingDetail(true);
    try {
      const res = await apiClient.getTrackedRequestDetail(reqId);
      setDetail(res);
    } catch (err) {
      setError(err.message || "Failed to load request timeline.");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (queryRequestId) setSelectedId(queryRequestId);
  }, [queryRequestId]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    if (!autoPoll) return undefined;
    const timer = setInterval(() => {
      loadList();
      if (selectedId) loadDetail(selectedId);
    }, 12000);
    return () => clearInterval(timer);
  }, [autoPoll, selectedId, loadList, loadDetail]);

  const handleStageTransition = async () => {
    if (!confirmStage) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await apiClient.updateDonationStage(confirmStage.invitationId, {
        nextStage: confirmStage.nextStage,
        note: stageNote.trim()
      });
      setNotice(res?.message || "Donation stage updated.");
      setStageNote("");
      setConfirmStage(null);
      await Promise.all([loadList(), loadDetail(selectedId)]);
    } catch (err) {
      setConfirmStage(null);
      setError(err.message || "Could not transition donation stage.");
    } finally {
      setBusy(false);
    }
  };

  const handleFulfill = async () => {
    if (!detail?.request?.requestId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const completedInv = (detail.invitations || []).find((i) => i.donationStatus === "completed");
      await apiClient.fulfillRequest(detail.request.requestId, {
        donorId: completedInv?.donor?.donorId,
        unitsReceived: detail.request.requestedUnits || 1,
        clinicalNotes: stageNote.trim() || "Verified fulfillment via Donation Tracking console"
      });
      setNotice(`Request ${detail.request.requestId} marked as Request Fulfilled.`);
      setConfirmFulfill(false);
      setStageNote("");
      await Promise.all([loadList(), loadDetail(selectedId)]);
    } catch (err) {
      setConfirmFulfill(false);
      setError(err.message || "Failed to fulfill request.");
    } finally {
      setBusy(false);
    }
  };

  const reqDoc = detail?.request;
  const timeline = reqDoc?.stageTimeline || [];
  const invitations = detail?.invitations || [];
  const donationRecords = detail?.donationRecords || [];
  const currentStageIndex = reqDoc ? STAGES.indexOf(reqDoc.trackingStage || "Request Created") : 0;

  return (
    <div>
      <div className="ll-page-header">
        <div>
          <div className="ll-kicker">END-TO-END COORDINATION LIFECYCLE</div>
          <h1 className="ll-page-title">Donor Response & Donation Tracking</h1>
          <p className="ll-page-subtitle">
            Monitor donor responses, transition accepted donations cleanly, and audit every timestamped stage.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
            <input
              type="checkbox"
              checked={autoPoll}
              onChange={(e) => setAutoPoll(e.target.checked)}
            />
            Live Polling (12s)
          </label>
          <button
            type="button"
            className="ll-btn ll-btn-secondary"
            onClick={() => {
              loadList();
              if (selectedId) loadDetail(selectedId);
            }}
          >
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}
      {notice && <div className="ll-alert ll-alert-success">{notice}</div>}

      <div className="ll-split-left">
        <div className="ll-card">
          <h2 style={{ fontSize: 18, marginBottom: 12 }}>Tracked Requests ({requests.length})</h2>
          {loadingList ? (
            <div className="ll-empty">Loading tracked requests...</div>
          ) : requests.length === 0 ? (
            <div className="ll-empty">No blood requests found for your account.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {requests.map((r) => {
                const active = r.requestId === selectedId;
                return (
                  <button
                    key={r.requestId}
                    type="button"
                    onClick={() => {
                      setSelectedId(r.requestId);
                      setSearchParams({ requestId: r.requestId });
                      setError("");
                      setNotice("");
                    }}
                    style={{
                      textAlign: "left",
                      padding: 12,
                      borderRadius: 10,
                      border: active ? "2px solid var(--red-primary)" : "1px solid var(--slate-border)",
                      background: active ? "var(--red-light)" : "#fff",
                      cursor: "pointer"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: 13 }}>{r.requestId}</strong>
                      <span className="ll-badge ll-badge-red">{r.requiredBloodGroup}</span>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{r.patientName}</div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                      <span>{r.trackingStage}</span>
                      <span>{r.responseSummary?.accepted || 0} accepted</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {!selectedId ? (
            <div className="ll-card ll-empty">Select a request to view its donation tracking timeline.</div>
          ) : loadingDetail && !reqDoc ? (
            <div className="ll-card ll-empty">Loading tracking details...</div>
          ) : reqDoc ? (
            <>
              <div className="ll-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div className="ll-kicker">{reqDoc.requestId} · {reqDoc.hospitalName}</div>
                    <h2 style={{ fontSize: 22 }}>{reqDoc.patientName} ({reqDoc.requiredBloodGroup})</h2>
                    <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
                      {reqDoc.requestedUnits} unit(s) · {reqDoc.requiredComponent} · Status: <strong>{reqDoc.status}</strong>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span className={`ll-badge ${reqDoc.status === "fulfilled" ? "ll-badge-emerald" : "ll-badge-indigo"}`}>
                      Stage: {reqDoc.trackingStage}
                    </span>
                    {isHospitalOrAdmin && !["fulfilled", "cancelled", "expired"].includes(reqDoc.status) && (
                      <button
                        type="button"
                        className="ll-btn ll-btn-emerald"
                        style={{ fontSize: 12 }}
                        onClick={() => setConfirmFulfill(true)}
                      >
                        Mark Request Fulfilled
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginTop: 16 }}>
                  {STAGES.map((stageName, idx) => {
                    const reached = idx <= currentStageIndex;
                    const entry = timeline.find((t) => t.stage === stageName);
                    return (
                      <div
                        key={stageName}
                        style={{
                          padding: "8px 10px",
                          borderRadius: 8,
                          border: reached ? "1px solid rgba(45,125,70,0.4)" : "1px dashed var(--slate-border)",
                          background: reached ? "var(--emerald-light)" : "#fafafa"
                        }}
                      >
                        <div style={{ fontSize: 10, fontWeight: 700, color: reached ? "var(--emerald)" : "var(--text-muted)" }}>
                          STEP {idx + 1}
                        </div>
                        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>{stageName}</div>
                        <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 3 }}>
                          {entry ? new Date(entry.timestamp).toLocaleTimeString() : "Pending"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="ll-card">
                <h3 style={{ fontSize: 18, marginBottom: 12 }}>Timestamped Status History</h3>
                {timeline.length === 0 ? (
                  <div className="ll-empty" style={{ padding: 20 }}>No status transitions logged yet.</div>
                ) : (
                  <div className="ll-timeline">
                    {timeline.map((item, i) => (
                      <div key={`${item.stage}-${i}`} className="ll-timeline-item">
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                          <strong>{item.stage}</strong>
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {new Date(item.timestamp).toLocaleString()}
                          </span>
                        </div>
                        {item.note && (
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>{item.note}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="ll-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                  <h3 style={{ fontSize: 18 }}>Donor Responses & Donation Progress ({invitations.length})</h3>
                  {isHospitalOrAdmin && (
                    <input
                      className="ll-input"
                      style={{ maxWidth: 280 }}
                      value={stageNote}
                      onChange={(e) => setStageNote(e.target.value)}
                      placeholder="Optional transition note (e.g. Bay 2, 10:30 AM)"
                    />
                  )}
                </div>

                {invitations.length === 0 ? (
                  <div className="ll-empty" style={{ padding: 20 }}>No invitations dispatched for this request yet.</div>
                ) : (
                  <div className="ll-table-wrap">
                    <table className="ll-table">
                      <thead>
                        <tr>
                          <th>Donor</th>
                          <th>Response</th>
                          <th>Donation Stage</th>
                          <th>Timestamps</th>
                          {isHospitalOrAdmin && <th>Action</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {invitations.map((inv) => {
                          const nextAction = NEXT_STAGE_BUTTON[inv.donationStatus || "none"];
                          const canAdvance =
                            isHospitalOrAdmin &&
                            inv.status === "accepted" &&
                            nextAction &&
                            !["fulfilled", "cancelled", "expired"].includes(reqDoc.status);

                          return (
                            <tr key={inv.id}>
                              <td>
                                <strong>{inv.donor?.name || "Donor"}</strong>
                                <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                  {inv.donor?.donorId} · {inv.donor?.bloodGroup}
                                </div>
                              </td>
                              <td>
                                <span
                                  className={`ll-badge ${
                                    inv.status === "accepted"
                                      ? "ll-badge-emerald"
                                      : inv.status === "declined"
                                      ? "ll-badge-red"
                                      : "ll-badge-amber"
                                  }`}
                                >
                                  {inv.status}
                                </span>
                                {inv.responseNote && (
                                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                                    “{inv.responseNote}”
                                  </div>
                                )}
                              </td>
                              <td>
                                <span className="ll-badge ll-badge-indigo">
                                  {inv.donationStatus || "none"}
                                </span>
                              </td>
                              <td style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                <div>Invited: {new Date(inv.invitedAt).toLocaleString()}</div>
                                {inv.respondedAt && <div>Responded: {new Date(inv.respondedAt).toLocaleString()}</div>}
                                {inv.scheduledAt && <div>Scheduled: {new Date(inv.scheduledAt).toLocaleString()}</div>}
                                {inv.inProgressAt && <div>In Progress: {new Date(inv.inProgressAt).toLocaleString()}</div>}
                                {inv.completedAt && <div>Completed: {new Date(inv.completedAt).toLocaleString()}</div>}
                              </td>
                              {isHospitalOrAdmin && (
                                <td>
                                  {canAdvance ? (
                                    <button
                                      type="button"
                                      className="ll-btn ll-btn-primary"
                                      style={{ fontSize: 12, padding: "6px 10px" }}
                                      onClick={() =>
                                        setConfirmStage({
                                          invitationId: inv.id,
                                          donorName: inv.donor?.name || inv.id,
                                          ...nextAction
                                        })
                                      }
                                    >
                                      {nextAction.label}
                                    </button>
                                  ) : (
                                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                      {inv.donationStatus === "completed" ? "Completed" : "-"}
                                    </span>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {donationRecords.length > 0 && (
                <div className="ll-card">
                  <h3 style={{ fontSize: 18, marginBottom: 10 }}>Verified Donation Records ({donationRecords.length})</h3>
                  <div className="ll-table-wrap">
                    <table className="ll-table">
                      <thead>
                        <tr>
                          <th>Donor</th>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Status</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {donationRecords.map((rec) => (
                          <tr key={rec._id}>
                            <td>{rec.donorProfile?.name || "Donor"}</td>
                            <td>{new Date(rec.donationDate).toLocaleString()}</td>
                            <td>{rec.donationType}</td>
                            <td><span className="ll-badge ll-badge-emerald">{rec.status}</span></td>
                            <td style={{ fontSize: 12 }}>{rec.notes || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmStage)}
        title="Confirm Donation Stage Transition"
        message={`Advance ${confirmStage?.donorName}'s donation status to '${confirmStage?.label}'?`}
        confirmLabel={confirmStage?.label || "Confirm"}
        busy={busy}
        onConfirm={handleStageTransition}
        onCancel={() => setConfirmStage(null)}
      />

      <ConfirmDialog
        open={confirmFulfill}
        title="Mark Blood Request Fulfilled"
        message={`Verify outcome and mark ${reqDoc?.requestId} as 'Request Fulfilled'?`}
        confirmLabel="Mark Fulfilled"
        busy={busy}
        onConfirm={handleFulfill}
        onCancel={() => setConfirmFulfill(false)}
      />
    </div>
  );
}
