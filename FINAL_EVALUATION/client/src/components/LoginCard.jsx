import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";

const DEMO_ACCOUNTS = [
  { label: "Hospital (Verified)", email: "hospital@citycare.org", password: "HospitalSecurePass123!" },
  { label: "Dr. Jane Doe", email: "jane.doe@citycare.org", password: "JaneDoeSecure123!" },
  { label: "Donor (Aarav O-)", email: "aarav.donor@example.com", password: "DonorSecurePass123!" },
  { label: "Donor (Priya A+)", email: "priya.donor@example.com", password: "DonorSecurePass123!" },
  { label: "Admin", email: "admin@lifelink.internal", password: "AdminSecurePass123!" }
];

export default function LoginCard({ onSuccess }) {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (onSuccess) onSuccess(user);
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ll-card" style={{ maxWidth: 480, margin: "0 auto" }}>
      <div className="ll-kicker">UNIFIED LIFELINK AUTH</div>
      <h2 style={{ marginBottom: 6 }}>Sign In to LifeLink</h2>
      <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
        Uses the existing Express JWT authentication and shares your session with the classic portal.
      </p>

      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
          QUICK DEMO ACCOUNTS
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.email}
              type="button"
              className="ll-btn ll-btn-secondary"
              style={{ padding: "5px 10px", fontSize: 11 }}
              onClick={() => {
                setEmail(acc.email);
                setPassword(acc.password);
              }}
            >
              {acc.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="ll-alert ll-alert-error">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="ll-field">
          <label htmlFor="ll-login-email">Email</label>
          <input
            id="ll-login-email"
            type="email"
            className="ll-input"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="hospital@citycare.org"
          />
        </div>
        <div className="ll-field">
          <label htmlFor="ll-login-password">Password</label>
          <input
            id="ll-login-password"
            type="password"
            className="ll-input"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
          />
        </div>
        <button
          type="submit"
          className="ll-btn ll-btn-primary"
          style={{ width: "100%" }}
          disabled={submitting}
        >
          {submitting ? "Signing in..." : "Sign In"}
        </button>
      </form>
    </div>
  );
}
