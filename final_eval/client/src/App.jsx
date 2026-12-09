import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import Layout from "./components/Layout";
import LoginCard from "./components/LoginCard";
import ProtectedRoute from "./components/ProtectedRoute";
import OverviewPage from "./pages/OverviewPage";
import RequestBroadcastPage from "./pages/RequestBroadcastPage";
import LiveMatcherPage from "./pages/LiveMatcherPage";
import EmergencyEscalationPage from "./pages/EmergencyEscalationPage";
import DonorCalendarPage from "./pages/DonorCalendarPage";
import BloodInventoryPage from "./pages/BloodInventoryPage";
import DonorInboxPage from "./pages/DonorInboxPage";
import DonationTrackingPage from "./pages/DonationTrackingPage";

function ComingSoonPage({ title, subtitle }) {
  return (
    <div className="ll-card">
      <div className="ll-kicker">MODULE INITIALIZED</div>
      <h2 style={{ marginBottom: 6 }}>{title}</h2>
      <p style={{ color: "var(--text-muted)", margin: 0 }}>{subtitle}</p>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename="/app">
        <Layout>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/login" element={<LoginCard />} />
            <Route
              path="/broadcast"
              element={
                <ProtectedRoute allowedRoles={["hospital", "admin"]} requireVerifiedHospital>
                  <RequestBroadcastPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/matcher"
              element={
                <ProtectedRoute allowedRoles={["hospital", "admin"]} requireVerifiedHospital>
                  <LiveMatcherPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/escalation"
              element={
                <ProtectedRoute allowedRoles={["hospital", "admin"]} requireVerifiedHospital>
                  <EmergencyEscalationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/calendar"
              element={
                <ProtectedRoute allowedRoles={["donor", "admin"]}>
                  <DonorCalendarPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inventory"
              element={
                <ProtectedRoute allowedRoles={["hospital", "admin"]} requireVerifiedHospital>
                  <BloodInventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/inbox"
              element={
                <ProtectedRoute allowedRoles={["donor", "admin"]}>
                  <DonorInboxPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tracking"
              element={
                <ProtectedRoute allowedRoles={["donor", "hospital", "admin"]}>
                  <DonationTrackingPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}
