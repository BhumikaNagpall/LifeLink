import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../api/http";
import { useAuth } from "../context/AuthContext";
import ConfirmDialog from "../components/ConfirmDialog";

export default function DonorInboxPage() {
  const { user } = useAuth();
  const [adminDonorId, setAdminDonorId] = useState("DNR-2026-001");
  const [invitations, setInvitations] = useState([]);
  const [historyData, setHistoryData] = useState(null);
  const [notesByInv, setNotesByInv] = useState({});

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const donorParam = user?.role === "admin" ? adminDonorId.trim() : undefined;
      const [inboxRes, histRes] = await Promise.all([
        apiClient.getDonorInbox(donorParam),
        user?.role === "donor"
          ? apiClient.getDonorDonationHistory().catch(() => null)
          : Promise.resolve(null)
      ]);
      setInvitations(Array.isArray(inboxRes?.invitations) ? inboxRes.invitations : []);
      if (histRes?.success) setHistoryData(histRes);
    } catch (err) {
      setError(err.message || "Failed to load donor inbox.");
    } finally {
      setLoading(false);
    }
  }, [user?.role, adminDonorId]);

  useEffect(() => {
    loadInbox();
    const timer = setInterval(loadInbox, 15000);
    return () => clearInterval(timer);
  }, [loadInbox]);

  const submitResponse = async () => {
    if (!confirmAction) return;
    const { invitationId, status } = confirmAction;
    setBusyId(invitationId);
    setError("");
    setNotice("");
    try {
      const note = notesByInv[invitationId] || "";
      const res = await apiClient.respondToInvitation(invitationId, status, note);
      setNotice(res?.message || `Invitation ${status}.`);
      setConfirmAction(null);
      await loadInbox();
    } catch (err) {
      setConfirmAction(null);
      setError(err.message || "Failed to submit response.");
    } finally {
      setBusyId("");
    }
  };

  const pendingInvitations = invitations.filter((i) => i.status === "pending");
  const pastInvitations = invitations.filter((i) => i.status !== "pending");

  return (
    <div>
      <div className="ll-page-header">
        <div>
          <div className="ll-kicker">DONOR COORDINATION INBOX</div>
          <h1 className="ll-page-title">Blood Request Inbox & Donation History</h1>
          <p className="ll-page-subtitle">
            Review incoming hospital requests, accept or decline once, and inspect your verified donation history.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {user?.role === "admin" && (
            <input
              className="ll-input"
              style={{ width: 165 }}
              value={adminDonorId}
              onChange={(e) => setAdminDonorId(e.target.value)}
              placeholder="Donor ID"
            />
          )}
          <button type="button" className="ll-btn ll-btn-secondary" onClick={loadInbox} disabled={loading}>
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}
      {notice && <div className="ll-alert ll-alert-success">{notice}</div>}

      <div className="ll-card" style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 19, marginBottom: 12 }}>
          Pending Requests ({pendingInvitations.length})
        </h2>
        {loading && invitations.length === 0 ? (
          <div className="ll-empty">Loading your request inbox...</div>
        ) : pendingInvitations.length === 0 ? (
          <div className="ll-empty">
            No pending blood request invitations at the moment.
          </div>
        ) : (
          <div className="ll-grid-2">
            {pendingInvitations.map((inv) => {
              const req = inv.request || {};
              return (
                <div
                  key={inv.id}
                  style={{
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 16,
                    background: "#fff"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)" }}>
                        {req.requestId} · {inv.id}
                      </div>
                      <h3 style={{ fontSize: 17, marginTop: 2 }}>{req.hospitalName}</h3>
                      <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 3 }}>
                        {req.zone} · {req.requiredBloodGroup} ({req.requiredComponent}) · {req.requestedUnits} unit(s)
                      </div>
                    </div>
                    <span className={`ll-badge ${req.urgency === "Emergency" ? "ll-badge-red" : "ll-badge-amber"}`}>
                      {req.urgency}
                    </span>
                  </div>

                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 8 }}>
                    Invited: {new Date(inv.invitedAt).toLocaleString()}
                    {req.requiredByDate && ` · Needed by: ${new Date(req.requiredByDate).toLocaleString()}`}
                  </div>

                  <div className="ll-field" style={{ marginTop: 12, marginBottom: 10 }}>
                    <label htmlFor={`note-${inv.id}`}>Optional Note to Hospital</label>
                    <input
                      id={`note-${inv.id}`}
                      className="ll-input"
                      value={notesByInv[inv.id] || ""}
                      onChange={(e) => setNotesByInv({ ...notesByInv, [inv.id]: e.target.value })}
                      placeholder="e.g. Can arrive within 45 minutes"
                    />
                  </div>

                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="button"
                      className="ll-btn ll-btn-emerald"
                      style={{ flex: 1 }}
                      disabled={busyId === inv.id}
                      onClick={() => setConfirmAction({ invitationId: inv.id, status: "accepted", hospitalName: req.hospitalName })}
                    >
                      ✓ Accept Request
                    </button>
                    <button
                      type="button"
                      className="ll-btn ll-btn-secondary"
                      style={{ flex: 1 }}
                      disabled={busyId === inv.id}
                      onClick={() => setConfirmAction({ invitationId: inv.id, status: "declined", hospitalName: req.hospitalName })}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="ll-card" style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h2 style={{ fontSize: 19 }}>Previously Responded / Closed Invitations ({pastInvitations.length})</h2>
          <Link to="/tracking" className="ll-btn ll-btn-secondary" style={{ fontSize: 12 }}>
            View Live Tracking →
          </Link>
        </div>

        {pastInvitations.length === 0 ? (
          <div className="ll-empty" style={{ padding: 20 }}>No past invitation responses yet.</div>
        ) : (
          <div className="ll-table-wrap">
            <table className="ll-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Hospital</th>
                  <th>Blood</th>
                  <th>Your Response</th>
                  <th>Responded At</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {pastInvitations.map((inv) => (
                  <tr key={inv.id}>
                    <td><strong>{inv.request?.requestId}</strong></td>
                    <td>{inv.request?.hospitalName || "-"}</td>
                    <td><span className="ll-badge ll-badge-red">{inv.request?.requiredBloodGroup || "-"}</span></td>
                    <td>
                      <span
                        className={`ll-badge ${
                          inv.status === "accepted"
                            ? "ll-badge-emerald"
                            : inv.status === "declined"
                            ? "ll-badge-red"
                            : "ll-badge-muted"
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {inv.respondedAt ? new Date(inv.respondedAt).toLocaleString() : "-"}
                    </td>
                    <td style={{ fontSize: 12, color: "var(--text-muted)" }}>{inv.responseNote || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {historyData && (
        <div className="ll-card">
          <h2 style={{ fontSize: 19, marginBottom: 10 }}>
            Completed Donation History ({historyData.donations?.length || 0})
          </h2>
          {historyData.donations?.length === 0 ? (
            <div className="ll-empty" style={{ padding: 20 }}>No completed donations recorded yet.</div>
          ) : (
            <div className="ll-table-wrap">
              <table className="ll-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Institution</th>
                    <th>Request Ref</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {historyData.donations.map((d) => (
                    <tr key={d._id}>
                      <td>{new Date(d.donationDate).toLocaleDateString()}</td>
                      <td>{d.donationType}</td>
                      <td>{d.institutionName}</td>
                      <td>{d.bloodRequest?.requestId || "-"}</td>
                      <td><span className="ll-badge ll-badge-emerald">{d.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.status === "accepted" ? "Confirm Donation Acceptance" : "Confirm Request Decline"}
        message={
          confirmAction?.status === "accepted"
            ? `Accept blood donation request from ${confirmAction?.hospitalName}? Duplicate responses cannot be submitted once confirmed.`
            : `Decline invitation from ${confirmAction?.hospitalName}?`
        }
        confirmLabel={confirmAction?.status === "accepted" ? "Accept" : "Decline"}
        danger={confirmAction?.status === "declined"}
        busy={Boolean(busyId)}
        onConfirm={submitResponse}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
