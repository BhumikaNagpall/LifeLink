import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiClient, TOKEN_KEY, USER_KEY } from "../api/http";

const AuthContext = createContext(null);

function readStoredSession() {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    const rawUser = localStorage.getItem(USER_KEY);
    const user = rawUser ? JSON.parse(rawUser) : null;
    return { token, user };
  } catch {
    return { token: null, user: null };
  }
}

export function AuthProvider({ children }) {
  const initial = readStoredSession();
  const [token, setToken] = useState(initial.token);
  const [user, setUser] = useState(initial.user);
  const [loading, setLoading] = useState(Boolean(initial.token));

  const persistSession = useCallback((nextToken, nextUser) => {
    try {
      if (nextToken) {
        localStorage.setItem(TOKEN_KEY, nextToken);
      } else {
        localStorage.removeItem(TOKEN_KEY);
      }
      if (nextUser) {
        localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      } else {
        localStorage.removeItem(USER_KEY);
      }
    } catch {
      // Ignore storage failures
    }
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const refreshSession = useCallback(async () => {
    const currentToken = localStorage.getItem(TOKEN_KEY);
    if (!currentToken) {
      setLoading(false);
      return null;
    }
    try {
      const res = await apiClient.getMe();
      if (res?.success && res.user) {
        const merged = {
          ...res.user,
          profile: res.profile || null
        };
        persistSession(currentToken, merged);
        return merged;
      }
      return null;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        persistSession(null, null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [persistSession]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (email, password) => {
    const res = await apiClient.login(email, password);
    if (res?.success && res.token && res.user) {
      const sessionUser = {
        ...res.user,
        profile: res.profile || null
      };
      persistSession(res.token, sessionUser);
      return sessionUser;
    }
    throw new Error(res?.message || "Login failed");
  };

  const logout = async () => {
    try {
      if (token) {
        await apiClient.logout();
      }
    } catch {
      // Ignore server logout failure; clear local session regardless
    } finally {
      persistSession(null, null);
    }
  };

  const isHospitalVerified =
    user?.role === "admin" ||
    (user?.role === "hospital" &&
      user?.profile?.verificationStatus === "authorized_institution");

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        loading,
        isAuthenticated: Boolean(token && user),
        isHospitalVerified,
        login,
        logout,
        refreshSession
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
