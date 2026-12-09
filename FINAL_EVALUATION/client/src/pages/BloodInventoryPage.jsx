import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../api/http";
import ConfirmDialog from "../components/ConfirmDialog";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const COMPONENTS = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma"];

export default function BloodInventoryPage() {
  const [component, setComponent] = useState("Whole Blood");
  const [inventory, setInventory] = useState([]);
  const [summary, setSummary] = useState({
    totalUnits: 0,
    criticalCount: 0,
    lowStockCount: 0,
    criticalGroups: [],
    lowStockGroups: []
  });
  const [transactions, setTransactions] = useState([]);
  const [txFilterGroup, setTxFilterGroup] = useState("all");

  const [incomingForm, setIncomingForm] = useState({
    bloodGroup: "O-",
    units: 2,
    sourceOrRecipient: "",
    notes: ""
  });
  const [issueForm, setIssueForm] = useState({
    bloodGroup: "O-",
    units: 1,
    sourceOrRecipient: "",
    notes: ""
  });
  const [pendingIssueConfirm, setPendingIssueConfirm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [invRes, txRes] = await Promise.all([
        apiClient.getInventory({ component }),
        apiClient.getInventoryTransactions({
          component,
          ...(txFilterGroup !== "all" ? { bloodGroup: txFilterGroup } : {})
        })
      ]);
      setInventory(Array.isArray(invRes?.inventory) ? invRes.inventory : []);
      setSummary(
        invRes?.summary || {
          totalUnits: 0,
          criticalCount: 0,
          lowStockCount: 0,
          criticalGroups: [],
          lowStockGroups: []
        }
      );
      setTransactions(Array.isArray(txRes?.transactions) ? txRes.transactions : []);
    } catch (err) {
      setError(err.message || "Failed to load blood bank inventory.");
    } finally {
      setLoading(false);
    }
  }, [component, txFilterGroup]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const maxUnits = useMemo(() => {
    return Math.max(10, ...inventory.map((i) => i.unitsAvailable || 0));
  }, [inventory]);

  const handleAddIncoming = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await apiClient.addInventoryStock({
        bloodGroup: incomingForm.bloodGroup,
        component,
        units: Number(incomingForm.units),
        sourceOrRecipient: incomingForm.sourceOrRecipient,
        notes: incomingForm.notes
      });
      setNotice(res?.message || "Incoming stock recorded.");
      setIncomingForm((prev) => ({ ...prev, sourceOrRecipient: "", notes: "" }));
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to add stock.");
    } finally {
      setBusy(false);
    }
  };

  const handleIssueSubmit = (e) => {
    e.preventDefault();
    setError("");
    setPendingIssueConfirm(true);
  };

  const confirmIssueStock = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await apiClient.issueInventoryStock({
        bloodGroup: issueForm.bloodGroup,
        component,
        units: Number(issueForm.units),
        sourceOrRecipient: issueForm.sourceOrRecipient,
        notes: issueForm.notes
      });
      setNotice(res?.message || "Blood units issued.");
      setIssueForm((prev) => ({ ...prev, sourceOrRecipient: "", notes: "" }));
      setPendingIssueConfirm(false);
      await loadData();
    } catch (err) {
      setPendingIssueConfirm(false);
      setError(err.message || "Failed to issue stock.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="ll-page-header">
        <div>
          <div className="ll-kicker">HOSPITAL BLOOD BANK</div>
          <h1 className="ll-page-title">Blood Bank Inventory Management</h1>
          <p className="ll-page-subtitle">
            Monitor blood-group stock, record incoming donations & outgoing issuances, and prevent negative inventory.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select
            className="ll-select"
            style={{ width: 185 }}
            value={component}
            onChange={(e) => setComponent(e.target.value)}
            aria-label="Blood Component"
          >
            {COMPONENTS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <button type="button" className="ll-btn ll-btn-secondary" onClick={loadData} disabled={loading}>
            ↻ Refresh
          </button>
        </div>
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}
      {notice && <div className="ll-alert ll-alert-success">{notice}</div>}

      {summary.criticalGroups?.length > 0 && (
        <div className="ll-alert ll-alert-error">
          <strong>Critical Shortage Alert:</strong> Blood groups{" "}
          <strong>{summary.criticalGroups.join(", ")}</strong> ({component}) are at or below critical threshold.
        </div>
      )}

      {summary.lowStockGroups?.length > 0 && (
        <div className="ll-alert ll-alert-warning">
          <strong>Low Stock Warning:</strong> Blood groups{" "}
          <strong>{summary.lowStockGroups.join(", ")}</strong> ({component}) are running low.
        </div>
      )}

      <div className="ll-grid-3" style={{ marginBottom: 18 }}>
        <div className="ll-card">
          <div className="ll-kicker">TOTAL UNITS ({component})</div>
          <h2 style={{ fontSize: 30 }}>{summary.totalUnits}</h2>
        </div>
        <div className="ll-card">
          <div className="ll-kicker">CRITICAL SHORTAGE GROUPS</div>
          <h2 style={{ fontSize: 30, color: "var(--red-primary)" }}>{summary.criticalCount}</h2>
        </div>
        <div className="ll-card">
          <div className="ll-kicker">LOW STOCK GROUPS</div>
          <h2 style={{ fontSize: 30, color: "var(--amber)" }}>{summary.lowStockCount}</h2>
        </div>
      </div>

      <div className="ll-card" style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 18, marginBottom: 14 }}>Blood-Group-Wise Stock ({component})</h2>
        {loading ? (
          <div className="ll-empty">Loading inventory...</div>
        ) : (
          <div className="ll-grid-4">
            {inventory.map((item) => {
              const badgeCls =
                item.stockStatus === "critical"
                  ? "ll-badge-red"
                  : item.stockStatus === "low"
                  ? "ll-badge-amber"
                  : "ll-badge-emerald";
              const pct = Math.min(100, Math.round((item.unitsAvailable / maxUnits) * 100));
              const barColor =
                item.stockStatus === "critical"
                  ? "var(--red-primary)"
                  : item.stockStatus === "low"
                  ? "var(--amber)"
                  : "var(--emerald)";
              return (
                <div
                  key={item.bloodGroup}
                  style={{
                    border: "1px solid var(--slate-border)",
                    borderRadius: 12,
                    padding: 14,
                    background: "#fff"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ fontSize: 20, fontFamily: "var(--font-display)" }}>
                      {item.bloodGroup}
                    </strong>
                    <span className={`ll-badge ${badgeCls}`}>{item.stockStatus}</span>
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8 }}>
                    {item.unitsAvailable} <span style={{ fontSize: 12, fontWeight: 500, color: "var(--text-muted)" }}>units</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: "#f0eaea", marginTop: 8, overflow: "hidden" }}>
                    <div style={{ width: `${pct}%`, height: "100%", background: barColor }} />
                  </div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                    Low ≤ {item.lowStockThreshold} · Critical ≤ {item.criticalThreshold}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="ll-grid-2" style={{ marginBottom: 18 }}>
        <div className="ll-card">
          <h3 style={{ fontSize: 18, marginBottom: 12 }}>Add Incoming Stock</h3>
          <form onSubmit={handleAddIncoming}>
            <div className="ll-grid-2">
              <div className="ll-field">
                <label htmlFor="inv-in-bg">Blood Group</label>
                <select
                  id="inv-in-bg"
                  className="ll-select"
                  value={incomingForm.bloodGroup}
                  onChange={(e) => setIncomingForm({ ...incomingForm, bloodGroup: e.target.value })}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
              <div className="ll-field">
                <label htmlFor="inv-in-units">Units to Add</label>
                <input
                  id="inv-in-units"
                  type="number"
                  min={1}
                  max={500}
                  required
                  className="ll-input"
                  value={incomingForm.units}
                  onChange={(e) => setIncomingForm({ ...incomingForm, units: e.target.value })}
                />
              </div>
            </div>
            <div className="ll-field">
              <label htmlFor="inv-in-src">Donor / Source Reference</label>
              <input
                id="inv-in-src"
                className="ll-input"
                value={incomingForm.sourceOrRecipient}
                onChange={(e) => setIncomingForm({ ...incomingForm, sourceOrRecipient: e.target.value })}
                placeholder="e.g. DNR-2026-001 or Regional Drive"
              />
            </div>
            <div className="ll-field">
              <label htmlFor="inv-in-notes">Notes</label>
              <input
                id="inv-in-notes"
                className="ll-input"
                value={incomingForm.notes}
                onChange={(e) => setIncomingForm({ ...incomingForm, notes: e.target.value })}
                placeholder="Screening batch / storage rack"
              />
            </div>
            <button type="submit" className="ll-btn ll-btn-emerald" style={{ width: "100%" }} disabled={busy}>
              + Record Incoming Units
            </button>
          </form>
        </div>

        <div className="ll-card">
          <h3 style={{ fontSize: 18, marginBottom: 12 }}>Issue Outgoing Blood Units</h3>
          <form onSubmit={handleIssueSubmit}>
            <div className="ll-grid-2">
              <div className="ll-field">
                <label htmlFor="inv-out-bg">Blood Group</label>
                <select
                  id="inv-out-bg"
                  className="ll-select"
                  value={issueForm.bloodGroup}
                  onChange={(e) => setIssueForm({ ...issueForm, bloodGroup: e.target.value })}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
              <div className="ll-field">
                <label htmlFor="inv-out-units">Units to Issue</label>
                <input
                  id="inv-out-units"
                  type="number"
                  min={1}
                  max={500}
                  required
                  className="ll-input"
                  value={issueForm.units}
                  onChange={(e) => setIssueForm({ ...issueForm, units: e.target.value })}
                />
              </div>
            </div>
            <div className="ll-field">
              <label htmlFor="inv-out-rec">Patient / Ward / Request ID</label>
              <input
                id="inv-out-rec"
                className="ll-input"
                value={issueForm.sourceOrRecipient}
                onChange={(e) => setIssueForm({ ...issueForm, sourceOrRecipient: e.target.value })}
                placeholder="e.g. Trauma OT-2 / REQ-2026-EMERGENCY-01"
              />
            </div>
            <div className="ll-field">
              <label htmlFor="inv-out-notes">Clinical Notes</label>
              <input
                id="inv-out-notes"
                className="ll-input"
                value={issueForm.notes}
                onChange={(e) => setIssueForm({ ...issueForm, notes: e.target.value })}
                placeholder="Crossmatch unit verification note"
              />
            </div>
            <button type="submit" className="ll-btn ll-btn-primary" style={{ width: "100%" }} disabled={busy}>
              Issue Outgoing Units
            </button>
          </form>
        </div>
      </div>

      <div className="ll-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <h3 style={{ fontSize: 18 }}>Inventory Transaction History ({transactions.length})</h3>
          <select
            className="ll-select"
            style={{ width: 160 }}
            value={txFilterGroup}
            onChange={(e) => setTxFilterGroup(e.target.value)}
            aria-label="Filter transactions by blood group"
          >
            <option value="all">All Blood Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>{bg}</option>
            ))}
          </select>
        </div>

        {transactions.length === 0 ? (
          <div className="ll-empty" style={{ padding: 20 }}>No inventory transactions recorded for {component} yet.</div>
        ) : (
          <div className="ll-table-wrap">
            <table className="ll-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Blood Group</th>
                  <th>Type</th>
                  <th>Units</th>
                  <th>Balance</th>
                  <th>Source / Recipient</th>
                  <th>Performed By</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx._id}>
                    <td style={{ fontSize: 12 }}>{new Date(tx.createdAt).toLocaleString()}</td>
                    <td><span className="ll-badge ll-badge-red">{tx.bloodGroup}</span></td>
                    <td>
                      <span className={`ll-badge ${tx.transactionType === "incoming" ? "ll-badge-emerald" : "ll-badge-amber"}`}>
                        {tx.transactionType}
                      </span>
                    </td>
                    <td><strong>{tx.transactionType === "incoming" ? `+${tx.units}` : `-${tx.units}`}</strong></td>
                    <td>{tx.balanceBefore} → <strong>{tx.balanceAfter}</strong></td>
                    <td style={{ fontSize: 12 }}>{tx.sourceOrRecipient || "-"}</td>
                    <td style={{ fontSize: 12 }}>{tx.performedBy?.name || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={pendingIssueConfirm}
        title="Confirm Blood Unit Issuance"
        message={`Issue ${issueForm.units} unit(s) of ${issueForm.bloodGroup} (${component})? Negative stock is strictly blocked on the server.`}
        confirmLabel="Issue Stock"
        danger
        busy={busy}
        onConfirm={confirmIssueStock}
        onCancel={() => setPendingIssueConfirm(false)}
      />
    </div>
  );
}
