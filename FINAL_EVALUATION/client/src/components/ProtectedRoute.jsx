
import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({
  allowedRoles = [],
  requireVerifiedHospital = false,
  children
}) {
  const { loading, isAuthenticated, user, isHospitalVerified } = useAuth();

  if (loading) {
    return <div className="ll-card ll-empty">Verifying your LifeLink session...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return (
      <div className="ll-card">
        <div className="ll-alert ll-alert-error">
          Your account does not have permission to access this module.
        </div>
      </div>
    );
  }

  if (requireVerifiedHospital && !isHospitalVerified) {
    return (
      <div className="ll-card">
        <div className="ll-alert ll-alert-warning">
          Your hospital must be verified before accessing this module.
        </div>
      </div>
    );
  }

  return children;
}
