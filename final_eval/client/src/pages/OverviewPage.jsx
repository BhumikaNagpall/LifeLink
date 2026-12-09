import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../api/http";
import { useAuth } from "../context/AuthContext";

const classicSectionUrl = (hash = "") => {
  const base =
    typeof window !== "undefined" && window.location.port === "5173"
      ? "http://localhost:5000/"
      : "/";
  return hash ? `${base}#${hash}` : base;
};

export default function OverviewPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiClient
      .getDashboardStats()
      .then((res) => {
        if (active && res?.success) setStats(res.metrics);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const reactModules = [
    {
      title: "Request Broadcast",
      desc: "Create urgent or emergency blood requests with component & deadline controls.",
      to: "/broadcast",
      roles: ["hospital", "admin"]
    },
    {
      title: "Live Donor Matching",
      desc: "Run safety-filtered ABO/Rh matching with donor calendar availability badges.",
      to: "/matcher",
      roles: ["hospital", "admin"]
    },
    {
      title: "Smart Emergency Escalation",
      desc: "Expand search radius (5 km -> 10 km -> 25 km) automatically without duplicate alerts.",
      to: "/escalation",
      roles: ["hospital", "admin"]
    },
    {
      title: "Donor Availability Calendar",
      desc: "Manage date-by-date donor availability independently of 90-day medical cooldown.",
      to: "/calendar",
      roles: ["donor", "admin"]
    },
    {
      title: "Blood Bank Inventory",
      desc: "Track unit stock by blood group with low/critical alerts and ledger history.",
      to: "/inventory",
      roles: ["hospital", "admin"]
    },
    {
      title: "Donor Inbox & Donation Tracking",
      desc: "Accept/decline invitations and track every step from Request Created to Fulfilled.",
      to: "/tracking",
      roles: ["donor", "hospital", "admin"]
    }
  ];

  const coreModules = [
    {
      title: "Main Dashboard & Analytics",
      desc: "Live operational overview, blood group distribution, and zone coverage.",
      href: classicSectionUrl("dashboard")
    },
    {
      title: "Registered Donor Directory",
      desc: "Search and filter donors by blood group, zone, and eligibility with privacy masking.",
      href: classicSectionUrl("donors")
    },
    {
      title: "10-Step Donor Registration",
      desc: "Guided volunteer registration wizard with health & eligibility checks.",
      href: classicSectionUrl("register")
    },
    {
      title: "Admin Governance Console",
      desc: "Verify hospital licenses, inspect tamper-evident audit logs, and manage users.",
      href: classicSectionUrl("admin")
    }
  ];

  return (
    <div>
      <div className="ll-page-header">
        <div>
          <div className="ll-kicker">UNIFIED LIFELINK PLATFORM</div>
          <h1 className="ll-page-title">Clinical Operations &amp; Donor Hub</h1>
    
        </div>
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}

      {stats && (
        <div className="ll-grid-4" style={{ marginBottom: 22 }}>
          <div className="ll-card">
            <div className="ll-kicker">OPEN / COORDINATING</div>
            <h2 style={{ fontSize: 28 }}>{(stats.openRequests || 0) + (stats.coordinatingRequests || 0)}</h2>
          </div>
          <div className="ll-card">
            <div className="ll-kicker">EMERGENCY REQUESTS</div>
            <h2 style={{ fontSize: 28, color: "var(--red-primary)" }}>{stats.emergencyRequests || 0}</h2>
          </div>
          <div className="ll-card">
            <div className="ll-kicker">AVAILABLE DONORS</div>
            <h2 style={{ fontSize: 28, color: "var(--emerald)" }}>
              {stats.availableDonors || 0} / {stats.totalDonors || 0}
            </h2>
          </div>
          <div className="ll-card">
            <div className="ll-kicker">VERIFIED FULFILLED</div>
            <h2 style={{ fontSize: 28 }}>{stats.fulfilledRequests || 0}</h2>
          </div>
        </div>
      )}

    
      <div className="ll-grid-3" style={{ marginBottom: 26 }}>
        {reactModules.map((c) => {
          const permitted = !user || c.roles.includes(user.role);
          return (
            <div key={c.to} className="ll-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 14 }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <h3 style={{ fontSize: 18 }}>{c.title}</h3>
                  <span className={`ll-badge ${permitted ? "ll-badge-emerald" : "ll-badge-muted"}`}>
                    {c.roles.join(" / ")}
                  </span>
                </div>
                <p style={{ fontSize: 13, color: "var(--text-muted)", margin: 0 }}>{c.desc}</p>
              </div>
              <Link to={c.to} className="ll-btn ll-btn-secondary">
                Open Module →
              </Link>
            </div>
          );
        })}
      </div>

      <h2 style={{ fontSize: 18, marginBottom: 12 }}>Core LifeLink Portal Modules (Preserved)</h2>
      <div className="ll-grid-4">
        {coreModules.map((m) => (
          <div key={m.title} className="ll-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
            <div>
              <h3 style={{ fontSize: 16, marginBottom: 6 }}>{m.title}</h3>
              <p style={{ fontSize: 12, color: "var(--text-muted)", margin: 0 }}>{m.desc}</p>
            </div>
            <a href={m.href} className="ll-btn ll-btn-secondary">
              Open View →
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
