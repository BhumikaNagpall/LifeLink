
import React from "react";
import { NavLink, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const classicSectionUrl = (hash = "") => {
  const base =
    typeof window !== "undefined" && window.location.port === "5173"
      ? "http://localhost:5000/"
      : "/";
  return hash ? `${base}#${hash}` : base;
};

export default function Layout({ children }) {
  const { user, isAuthenticated, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    window.location.href = classicSectionUrl("landing");
  };

  const isHospitalOrAdmin = user?.role === "hospital" || user?.role === "admin";
  const isDonorOrAdmin = user?.role === "donor" || user?.role === "admin";
  const isAdmin = user?.role === "admin";

  return (
    <div className="ll-shell">
      <header className="ll-topbar">
        <a href={classicSectionUrl("landing")} className="ll-brand">
          <div className="ll-brand-mark">+</div>
          <div className="ll-brand-text">
            <strong>LifeLink</strong>
            <span>Unified Blood Donation &amp; Coordination</span>
          </div>
        </a>

        <nav className="ll-nav" aria-label="Unified LifeLink Navigation">
          <a href={classicSectionUrl("landing")} className="ll-nav-link">
            Home
          </a>

          <a href={classicSectionUrl("dashboard")} className="ll-nav-link">
            Dashboard
          </a>

          <a href={classicSectionUrl("donors")} className="ll-nav-link">
            Donors
          </a>

          <a href={classicSectionUrl("register")} className="ll-nav-link">
            Register Wizard
          </a>

          {isAdmin && (
            <a href={classicSectionUrl("admin")} className="ll-nav-link">
              Admin Console
            </a>
          )}

          <NavLink to="/" end className={({ isActive }) => `ll-nav-link ${isActive ? "active" : ""}`}>
            Operations Hub
          </NavLink>

          {(!isAuthenticated || isHospitalOrAdmin) && (
            <>
              <NavLink to="/broadcast" className={({ isActive }) => `ll-nav-link ${isActive ? "active" : ""}`}>
                Broadcast Request
              </NavLink>

              <NavLink to="/matcher" className={({ isActive }) => `ll-nav-link ${isActive ? "active" : ""}`}>
                Live Matcher
              </NavLink>

              <NavLink to="/escalation" className={({ isActive }) => `ll-nav-link ${isActive ? "active" : ""}`}>
                Emergency Escalation
              </NavLink>

              <NavLink to="/inventory" className={({ isActive }) => `ll-nav-link ${isActive ? "active" : ""}`}>
                Blood Inventory
              </NavLink>
            </>
          )}

          {(!isAuthenticated || isDonorOrAdmin) && (
            <>
              <NavLink to="/calendar" className={({ isActive }) => `ll-nav-link ${isActive ? "active" : ""}`}>
                Availability Calendar
              </NavLink>

              <NavLink to="/inbox" className={({ isActive }) => `ll-nav-link ${isActive ? "active" : ""}`}>
                Donor Inbox
              </NavLink>
            </>
          )}

          <NavLink to="/tracking" className={({ isActive }) => `ll-nav-link ${isActive ? "active" : ""}`}>
            Donation Tracking
          </NavLink>
        </nav>

        <div className="ll-user-area">
          {isAuthenticated ? (
            <>
              <div className="ll-user-pill">
                <span>{user.name}</span>
                <span className="ll-role-tag">{user.role}</span>
              </div>

              <button
                type="button"
                className="ll-btn ll-btn-secondary"
                onClick={handleLogout}
              >
                Logout
              </button>
            </>
          ) : (
            <Link to="/login" className="ll-btn ll-btn-primary">
              Sign In
            </Link>
          )}
        </div>
      </header>

      <main className="ll-main">{children}</main>
    </div>
  );
}
