import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "../api/http";
import { useAuth } from "../context/AuthContext";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const formatMonthKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
};

const formatDateKey = (year, monthIndex, day) => {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
};

export default function DonorCalendarPage() {
  const { user } = useAuth();
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [adminDonorId, setAdminDonorId] = useState("DNR-2026-001");

  const [donorInfo, setDonorInfo] = useState(null);
  const [entries, setEntries] = useState([]);
  const [summary, setSummary] = useState({ availableCount: 0, unavailableCount: 0 });
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [noteInput, setNoteInput] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const monthKey = useMemo(() => formatMonthKey(cursorDate), [cursorDate]);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = { month: monthKey };
      if (user?.role === "admin" && adminDonorId.trim()) {
        params.donorId = adminDonorId.trim();
      }
      const res = await apiClient.getMyAvailabilityCalendar(params);
      setDonorInfo(res?.donor || null);
      setEntries(Array.isArray(res?.entries) ? res.entries : []);
      setSummary(res?.summary || { availableCount: 0, unavailableCount: 0 });
    } catch (err) {
      setError(err.message || "Failed to load availability calendar.");
    } finally {
      setLoading(false);
    }
  }, [monthKey, user?.role, adminDonorId]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const entriesByDate = useMemo(() => {
    const map = {};
    entries.forEach((e) => {
      map[e.date] = e;
    });
    return map;
  }, [entries]);

  useEffect(() => {
    const current = entriesByDate[selectedDate];
    setNoteInput(current?.note || "");
  }, [selectedDate, entriesByDate]);

  const calendarCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const monthIdx = cursorDate.getMonth();
    const firstWeekday = new Date(year, monthIdx, 1).getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ empty: true, key: `pad-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = formatDateKey(year, monthIdx, day);
      cells.push({
        empty: false,
        day,
        dateStr,
        entry: entriesByDate[dateStr] || null
      });
    }
    return cells;
  }, [cursorDate, entriesByDate]);

  const handleSetSingleDate = async (status) => {
    if (!selectedDate) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        date: selectedDate,
        status,
        note: noteInput.trim()
      };
      if (user?.role === "admin" && adminDonorId.trim()) {
        payload.donorId = adminDonorId.trim();
      }
      const res = await apiClient.setAvailabilityDate(payload);
      setNotice(res?.message || `Updated ${selectedDate} to ${status}.`);
      await loadCalendar();
    } catch (err) {
      setError(err.message || "Failed to update date availability.");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkNextDays = async (daysCount, status) => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const start = new Date(selectedDate || new Date().toISOString().slice(0, 10));
      const dates = [];
      for (let i = 0; i < daysCount; i++) {
        const dt = new Date(start);
        dt.setDate(start.getDate() + i);
        dates.push(dt.toISOString().slice(0, 10));
      }
      await apiClient.bulkSetAvailabilityDates({
        dates,
        status,
        note: noteInput.trim() || `Bulk ${status}`
      });
      setNotice(`Marked ${dates.length} day(s) starting ${dates[0]} as ${status}.`);
      await loadCalendar();
    } catch (err) {
      setError(err.message || "Bulk update failed.");
    } finally {
      setSaving(false);
    }
  };

  const shiftMonth = (delta) => {
    setCursorDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const selectedEntry = entriesByDate[selectedDate];

  return (
    <div>
      <div className="ll-page-header">
        <div>
          <div className="ll-kicker">DONOR SCHEDULING</div>
          <h1 className="ll-page-title">Donor Availability Calendar</h1>
          <p className="ll-page-subtitle">
            Mark specific dates as available or unavailable. Medical eligibility and your 90-day cooldown remain independent.
          </p>
        </div>
        {user?.role === "admin" && (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              className="ll-input"
              style={{ width: 170 }}
              value={adminDonorId}
              onChange={(e) => setAdminDonorId(e.target.value)}
              placeholder="Donor ID"
            />
            <button type="button" className="ll-btn ll-btn-secondary" onClick={loadCalendar}>
              Load Donor
            </button>
          </div>
        )}
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}
      {notice && <div className="ll-alert ll-alert-success">{notice}</div>}

      {donorInfo && (
        <div className="ll-grid-4" style={{ marginBottom: 18 }}>
          <div className="ll-card">
            <div className="ll-kicker">DONOR PROFILE</div>
            <strong>{donorInfo.name}</strong>
            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
              {donorInfo.donorId} · <span className="ll-badge ll-badge-red">{donorInfo.bloodGroup}</span>
            </div>
          </div>
          <div className="ll-card">
            <div className="ll-kicker">MEDICAL COOLDOWN</div>
            <strong style={{ fontSize: 18 }}>
              {donorInfo.cooldownDaysRemaining === 0
                ? "Clear (0 days)"
                : `${donorInfo.cooldownDaysRemaining} day(s) left`}
            </strong>
            <div style={{ fontSize: 12, marginTop: 4 }}>
              <span className={`ll-badge ${donorInfo.medicallyEligible ? "ll-badge-emerald" : "ll-badge-amber"}`}>
                {donorInfo.medicallyEligible ? "Medically Eligible" : "Cooldown / Deferred"}
              </span>
            </div>
          </div>
          <div className="ll-card">
            <div className="ll-kicker">AVAILABLE THIS MONTH</div>
            <strong style={{ fontSize: 26, color: "var(--emerald)" }}>{summary.availableCount || 0}</strong>
          </div>
          <div className="ll-card">
            <div className="ll-kicker">UNAVAILABLE THIS MONTH</div>
            <strong style={{ fontSize: 26, color: "var(--red-primary)" }}>{summary.unavailableCount || 0}</strong>
          </div>
        </div>
      )}

      <div className="ll-split-right">
        <div className="ll-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <button type="button" className="ll-btn ll-btn-secondary" onClick={() => shiftMonth(-1)}>
              ← Prev
            </button>
            <h2 style={{ fontSize: 20 }}>
              {cursorDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </h2>
            <button type="button" className="ll-btn ll-btn-secondary" onClick={() => shiftMonth(1)}>
              Next →
            </button>
          </div>

          <div className="ll-calendar-grid" style={{ marginBottom: 8 }}>
            {WEEKDAYS.map((wd) => (
              <div key={wd} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", padding: "4px 0" }}>
                {wd}
              </div>
            ))}
          </div>

          {loading ? (
            <div className="ll-empty">Loading monthly calendar...</div>
          ) : (
            <div className="ll-calendar-grid">
              {calendarCells.map((cell) => {
                if (cell.empty) {
                  return <div key={cell.key} />;
                }
                const status = cell.entry?.status || "";
                const isSelected = cell.dateStr === selectedDate;
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateStr)}
                    className={`ll-calendar-cell ${status}`}
                    style={{
                      outline: isSelected ? "2px solid var(--red-primary)" : "none",
                      textAlign: "left"
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>{cell.day}</strong>
                    <span
                      className={`ll-badge ${
                        status === "available"
                          ? "ll-badge-emerald"
                          : status === "unavailable"
                          ? "ll-badge-red"
                          : "ll-badge-muted"
                      }`}
                      style={{ fontSize: 10, padding: "2px 6px" }}
                    >
                      {status || "unscheduled"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="ll-card">
          <div className="ll-kicker">UPDATE AVAILABILITY</div>
          <h3 style={{ fontSize: 20, marginBottom: 6 }}>{selectedDate}</h3>
          <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 14 }}>
            Current status:{" "}
            <strong>{selectedEntry ? selectedEntry.status : "Not scheduled (defaults to unconfirmed)"}</strong>
          </p>

          <div className="ll-field">
            <label htmlFor="cal-note">Schedule Note (optional)</label>
            <input
              id="cal-note"
              className="ll-input"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="e.g. Available 9 AM – 2 PM"
            />
          </div>

          <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
            <button
              type="button"
              className="ll-btn ll-btn-emerald"
              style={{ flex: 1 }}
              disabled={saving}
              onClick={() => handleSetSingleDate("available")}
            >
              Mark Available
            </button>
            <button
              type="button"
              className="ll-btn ll-btn-primary"
              style={{ flex: 1 }}
              disabled={saving}
              onClick={() => handleSetSingleDate("unavailable")}
            >
              Mark Unavailable
            </button>
          </div>

          {user?.role !== "admin" && (
            <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 8 }}>
                QUICK RANGE UPDATE (FROM {selectedDate})
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="ll-btn ll-btn-secondary"
                  style={{ fontSize: 12 }}
                  disabled={saving}
                  onClick={() => handleBulkNextDays(7, "available")}
                >
                  Next 7 Days Available
                </button>
                <button
                  type="button"
                  className="ll-btn ll-btn-secondary"
                  style={{ fontSize: 12 }}
                  disabled={saving}
                  onClick={() => handleBulkNextDays(3, "unavailable")}
                >
                  Next 3 Days Unavailable
                </button>
              </div>
            </div>
          )}

          <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: 14, marginTop: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 8 }}>
              MONTH SCHEDULE SUMMARY ({entries.length})
            </div>
            {entries.length === 0 ? (
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>No dates marked this month.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflowY: "auto" }}>
                {entries.map((e) => (
                  <div
                    key={e._id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: 12,
                      padding: "6px 8px",
                      borderRadius: 6,
                      background: "var(--bg-secondary)"
                    }}
                  >
                    <span>
                      <strong>{e.date}</strong> {e.note ? `· ${e.note}` : ""}
                    </span>
                    <span className={`ll-badge ${e.status === "available" ? "ll-badge-emerald" : "ll-badge-red"}`}>
                      {e.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
