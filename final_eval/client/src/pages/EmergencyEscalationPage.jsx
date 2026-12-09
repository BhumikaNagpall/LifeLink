import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { apiClient } from "../api/http";
import ConfirmDialog from "../components/ConfirmDialog";

export default function EmergencyEscalationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryRequestId = searchParams.get("requestId") || "";

  const [activeRequests, setActiveRequests] = useState([]);
  const [selectedId, setSelectedId] = useState(queryRequestId);
  const [detail, setDetail] = useState(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [radiusConfig, setRadiusConfig] = useState("5, 10, 25");
  const [minResponses, setMinResponses] = useState(1);
  const [autoExpand, setAutoExpand] = useState(true);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadActiveList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiClient.getActiveEscalations();
      const list = Array.isArray(res?.requests) ? res.requests : [];
      setActiveRequests(list);
      if (!selectedId && list.length > 0) {
        const firstId = list[0].requestId;
        setSelectedId(firstId);
        setSearchParams({ requestId: firstId });
      }
    } catch (err) {
      setError(err.message || "Failed to load active emergency requests.");
    } finally {
      setLoadingList(false);
    }
  }, [selectedId, setSearchParams]);

  const loadDetail = useCallback(async (reqId) => {
    if (!reqId) {
      setDetail(null);
      return;
    }
    setLoadingDetail(true);
    setError("");
    try {
      const res = await apiClient.getEscalationState(reqId);
      setDetail(res);
      if (res?.request?.escalation?.radiusStepsKm?.length) {
        setRadiusConfig(res.request.escalation.radiusStepsKm.join(", "));
      }
      if (res?.request?.escalation?.minRequiredResponses) {
        setMinResponses(res.request.escalation.minRequiredResponses);
      } else if (res?.request?.requestedUnits) {
        setMinResponses(res.request.requestedUnits);
      }
    } catch (err) {
      setError(err.message || "Could not load escalation details.");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadActiveList();
  }, [loadActiveList]);

  useEffect(() => {
    if (queryRequestId) {
      setSelectedId(queryRequestId);
    }
  }, [queryRequestId]);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  const handleSelect = (reqId) => {
    setSelectedId(reqId);
    setSearchParams({ requestId: reqId });
    setNotice("");
  };

  const handleRunEscalation = async () => {
    if (!selectedId) return;
    setEscalating(true);
    setError("");
    setNotice("");
    try {
      const parsedSteps = radiusConfig
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => !isNaN(n) && n > 0);

      const res = await apiClient.runEscalation(selectedId, {
        radiusStepsKm: parsedSteps.length > 0 ? parsedSteps : [5, 10, 25],
        minRequiredResponses: Number(minResponses) || 1,
        autoExpand
      });
      setNotice(res?.message || "Escalation executed.");
      setConfirmOpen(false);
      await Promise.all([loadActiveList(), loadDetail(selectedId)]);
    } catch (err) {
      setError(err.message || "Escalation run failed.");
    } finally {
      setEscalating(false);
    }
  };

  const reqInfo = detail?.request;
  const escalation = reqInfo?.escalation || {};
  const summary = detail?.responseSummary || {};
  const history = detail?.history || [];
  const invitations = detail?.invitations || [];
  const radiusSteps = escalation.radiusStepsKm || [5, 10, 25];

  return (
    <div>
      <div className="ll-page-header">
        <div>
          <div className="ll-kicker">SMART EMERGENCY ESCALATION</div>
          <h1 className="ll-page-title">Progressive Radius Search & Monitoring</h1>
          <p className="ll-page-subtitle">
            Expand compatible donor outreach across 5 km → 10 km → 25 km without notifying the same donor twice.
          </p>
        </div>
        <button
          type="button"
          className="ll-btn ll-btn-secondary"
          onClick={() => {
            loadActiveList();
            if (selectedId) loadDetail(selectedId);
          }}
        >
          ↻ Refresh Status
        </button>
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}
      {notice && <div className="ll-alert ll-alert-success">{notice}</div>}

      <div className="ll-split-left">
        <div className="ll-card">
          <h2 style={{ fontSize: 18, marginBottom: 12 }}>Active Requests ({activeRequests.length})</h2>
          {loadingList ? (
            <div className="ll-empty">Loading active requests...</div>
          ) : activeRequests.length === 0 ? (
            <div className="ll-empty">
              No open or coordinating requests right now.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {activeRequests.map((item) => {
                const isSelected = item.requestId === selectedId;
                return (
                  <button
                    key={item.requestId}
                    type="button"
                    onClick={() => handleSelect(item.requestId)}
                    style={{
                      textAlign: "left",
                      padding: 12,
                      borderRadius: 10,
                      border: isSelected ? "2px solid var(--red-primary)" : "1px solid var(--slate-border)",
                      background: isSelected ? "var(--red-light)" : "#fff",
                      cursor: "pointer"
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <strong style={{ fontSize: 13 }}>{item.requestId}</strong>
                      <span className={`ll-badge ${item.urgency === "Emergency" ? "ll-badge-red" : "ll-badge-amber"}`}>
                        {item.urgency}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4, color: "var(--text-primary)" }}>
                      {item.patientName} · {item.requiredBloodGroup}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                      <span>Radius: {item.escalation?.currentStage ? `${item.escalation.currentRadiusKm} km` : "Not escalated"}</span>
                      <span>
                        {item.responseSummary?.accepted || 0}/{item.requestedUnits} accepted
                      </span>
                    </div>
                    {item.escalation?.isUnresolved && (
                      <div style={{ marginTop: 6 }}>
                        <span className="ll-badge ll-badge-red">Unresolved</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {!selectedId ? (
            <div className="ll-card ll-empty">Select a blood request from the left panel to inspect or escalate.</div>
          ) : loadingDetail && !reqInfo ? (
            <div className="ll-card ll-empty">Loading escalation telemetry...</div>
          ) : reqInfo ? (
            <>
              <div className="ll-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div className="ll-kicker">{reqInfo.requestId} · {reqInfo.zone}</div>
                    <h2 style={{ fontSize: 22 }}>{reqInfo.patientName} ({reqInfo.requiredBloodGroup})</h2>
                    <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" }}>
                      {reqInfo.requestedUnits} unit(s) {reqInfo.requiredComponent} · Status: <strong>{reqInfo.status}</strong>
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {escalation.isUnresolved ? (
                      <span className="ll-badge ll-badge-red">Unresolved Emergency</span>
                    ) : (
                      <span className="ll-badge ll-badge-emerald">Response Threshold Met</span>
                    )}
                    <button
                      type="button"
                      className="ll-btn ll-btn-secondary"
                      style={{ fontSize: 12 }}
                      onClick={() => navigate(`/tracking?requestId=${encodeURIComponent(reqInfo.requestId)}`)}
                    >
                      Open Tracking
                    </button>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                  {radiusSteps.map((km, idx) => {
                    const stageNum = idx + 1;
                    const reached = (escalation.currentStage || 0) >= stageNum;
                    const isCurrent = escalation.currentStage === stageNum;
                    return (
                      <div
                        key={km}
                        style={{
                          flex: "1 1 130px",
                          padding: "10px 12px",
                          borderRadius: 10,
                          border: isCurrent
                            ? "2px solid var(--red-primary)"
                            : reached
                            ? "1px solid rgba(45,125,70,0.4)"
                            : "1px dashed var(--slate-border)",
                          background: reached ? "var(--emerald-light)" : "#fafafa"
                        }}
                      >
                        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
                          STAGE {stageNum}
                        </div>
                        <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-primary)" }}>
                          {km} km
                        </div>
                        <div style={{ fontSize: 11, color: reached ? "var(--emerald)" : "var(--text-muted)" }}>
                          {isCurrent ? "Active Radius" : reached ? "Evaluated" : "Pending"}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="ll-grid-4" style={{ marginTop: 16 }}>
                  <div style={{ padding: 10, background: "var(--bg-secondary)", borderRadius: 10 }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 700 }}>NOTIFIED DONORS</div>
                    <strong style={{ fontSize: 20 }}>{summary.totalNotified || 0}</strong>
                  </div>
                  <div style={{ padding: 10, background: "var(--emerald-light)", borderRadius: 10 }}>
                    <div style={{ fontSize: 11, color: "var(--emerald)", fontWeight: 700 }}>ACCEPTED</div>
                    <strong style={{ fontSize: 20, color: "var(--emerald)" }}>
                      {summary.accepted || 0} / {summary.minRequiredResponses || reqInfo.requestedUnits}
                    </strong>
                  </div>
                  <div style={{ padding: 10, background: "var(--amber-light)", borderRadius: 10 }}>
                    <div style={{ fontSize: 11, color: "var(--amber)", fontWeight: 700 }}>PENDING</div>
                    <strong style={{ fontSize: 20, color: "var(--amber)" }}>{summary.pending || 0}</strong>
                  </div>
                  <div style={{ padding: 10, background: "#f4f1f1", borderRadius: 10 }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 700 }}>DECLINED</div>
                    <strong style={{ fontSize: 20 }}>{summary.declined || 0}</strong>
                  </div>
                </div>

                <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--border-color)" }}>
                  <h3 style={{ fontSize: 15, marginBottom: 10 }}>Escalation Controls</h3>
                  <div className="ll-grid-3" style={{ alignItems: "end" }}>
                    <div className="ll-field" style={{ marginBottom: 0 }}>
                      <label htmlFor="esc-steps">Radius Stages (km, comma-separated)</label>
                      <input
                        id="esc-steps"
                        className="ll-input"
                        value={radiusConfig}
                        onChange={(e) => setRadiusConfig(e.target.value)}
                      />
                    </div>
                    <div className="ll-field" style={{ marginBottom: 0 }}>
                      <label htmlFor="esc-min">Response Threshold (Accepted Donors)</label>
                      <input
                        id="esc-min"
                        type="number"
                        min={1}
                        max={20}
                        className="ll-input"
                        value={minResponses}
                        onChange={(e) => setMinResponses(e.target.value)}
                      />
                    </div>
                    <button
                      type="button"
                      className="ll-btn ll-btn-primary"
                      style={{ height: 41 }}
                      disabled={escalating || ["fulfilled", "cancelled", "expired"].includes(reqInfo.status)}
                      onClick={() => setConfirmOpen(true)}
                    >
                      {escalating
                        ? "Escalating..."
                        : escalation.currentStage
                        ? "Expand Search Radius"
                        : "Start Emergency Escalation"}
                    </button>
                  </div>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 12 }}>
                    <input
                      type="checkbox"
                      checked={autoExpand}
                      onChange={(e) => setAutoExpand(e.target.checked)}
                    />
                    Auto-expand immediately to next radius if insufficient eligible donors are found
                  </label>
                </div>
              </div>

              <div className="ll-card">
                <h3 style={{ fontSize: 18, marginBottom: 12 }}>Escalation History & Timeline ({history.length})</h3>
                {history.length === 0 ? (
                  <div className="ll-empty" style={{ padding: 20 }}>
                    No escalation stages executed yet. Click <strong>Start Emergency Escalation</strong> to search within {radiusSteps[0]} km.
                  </div>
                ) : (
                  <div className="ll-timeline">
                    {history.map((stage) => (
                      <div key={stage._id} className="ll-timeline-item">
                        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                          <strong>
                            Stage {stage.stageNumber}: {stage.radiusKm} km Search
                          </strong>
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {new Date(stage.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div style={{ fontSize: 13, marginTop: 4 }}>
                          Eligible donors in radius: <strong>{stage.eligibleDonorsFound}</strong> · Newly notified:{" "}
                          <strong>{stage.newlyNotifiedCount}</strong> · Outcome:{" "}
                          <span className="ll-badge ll-badge-indigo">{stage.outcome}</span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 3 }}>
                          {stage.triggerReason}
                          {stage.notifiedDonorIds?.length > 0 && ` (Donors: ${stage.notifiedDonorIds.join(", ")})`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="ll-card">
                <h3 style={{ fontSize: 18, marginBottom: 12 }}>Notified Donors & Response Status ({invitations.length})</h3>
                {invitations.length === 0 ? (
                  <div className="ll-empty" style={{ padding: 20 }}>No donors have been notified for this request yet.</div>
                ) : (
                  <div className="ll-table-wrap">
                    <table className="ll-table">
                      <thead>
                        <tr>
                          <th>Donor</th>
                          <th>Blood</th>
                          <th>Zone</th>
                          <th>Stage / Radius</th>
                          <th>Score</th>
                          <th>Response Status</th>
                          <th>Note</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invitations.map((inv) => (
                          <tr key={inv.id}>
                            <td>
                              <strong>{inv.donor?.name || "Donor"}</strong>
                              <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{inv.donor?.donorId}</div>
                            </td>
                            <td>
                              <span className="ll-badge ll-badge-red">{inv.donor?.bloodGroup || "-"}</span>
                            </td>
                            <td>{inv.donor?.zone || "-"}</td>
                            <td>{inv.escalationStage ? `Stage ${inv.escalationStage} (${inv.radiusKm} km)` : "Direct"}</td>
                            <td>{inv.matchScore} pts</td>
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
                            </td>
                            <td style={{ fontSize: 12, color: "var(--text-muted)" }}>{inv.responseNote || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Execute Emergency Radius Escalation"
        message={`Search for compatible, eligible, un-notified donors across [${radiusConfig}] km for ${reqInfo?.requestId} and dispatch unique notifications?`}
        confirmLabel="Run Escalation"
        busy={escalating}
        onConfirm={handleRunEscalation}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
