import axios from "axios";

export const TOKEN_KEY = "lifelink_auth_token";
export const USER_KEY = "lifelink_auth_user";

const resolveBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, "");
  }
  return "";
};

export const API_BASE_URL = resolveBaseUrl();

const http = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json"
  }
});

http.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Ignore storage read error
  }
  return config;
});

http.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.message ||
      "Network request failed";
    const err = new Error(message);
    err.status = error.response?.status;
    err.data = error.response?.data;
    return Promise.reject(err);
  }
);

export const apiClient = {
  // Auth
  login: (email, password) => http.post("/api/auth/login", { email, password }),
  register: (payload) => http.post("/api/auth/register", payload),
  getMe: () => http.get("/api/auth/me"),
  logout: () => http.post("/api/auth/logout"),

  // Requests
  getRequests: (params = {}) => http.get("/api/requests", { params }),
  getRequestById: (id) => http.get(`/api/requests/${id}`),
  createRequest: (payload) => http.post("/api/requests", payload),
  updateRequest: (id, payload) => http.patch(`/api/requests/${id}`, payload),
  cancelRequest: (id, reason) => http.post(`/api/requests/${id}/cancel`, { reason }),
  fulfillRequest: (id, payload) => http.post(`/api/requests/${id}/fulfill`, payload),

  // Matcher
  findMatches: (payload) => http.post("/api/matcher/find-matches", payload),
  findMatchesForRequest: (requestId, params = {}) =>
    http.get(`/api/matcher/request/${requestId}`, { params }),

  // Invitations
  sendInvitation: (payload) => http.post("/api/invitations/send", payload),
  getInvitationsForRequest: (requestId) =>
    http.get(`/api/invitations/request/${requestId}`),
  getDonorInbox: (donorId) =>
    http.get("/api/invitations/inbox", { params: donorId ? { donorId } : {} }),
  respondToInvitation: (id, status, note = "") =>
    http.patch(`/api/invitations/${id}/respond`, { status, note }),

  // Hospital & Notifications
  getDashboardStats: () => http.get("/api/hospital/dashboard-stats"),
  getNotifications: () => http.get("/api/notifications"),
  markNotificationRead: (id) => http.patch(`/api/notifications/${id}/read`),

  // Evaluation 2: Emergency Escalation
  getActiveEscalations: () => http.get("/api/escalation/active"),
  getEscalationState: (requestId) => http.get(`/api/escalation/${requestId}`),
  runEscalation: (requestId, payload = {}) =>
    http.post(`/api/escalation/${requestId}/run`, payload),

  // Evaluation 2: Donor Availability Calendar
  getMyAvailabilityCalendar: (params = {}) =>
    http.get("/api/availability/me", { params }),
  setAvailabilityDate: (payload) => http.put("/api/availability/date", payload),
  bulkSetAvailabilityDates: (payload) => http.put("/api/availability/bulk", payload),
  getDonorAvailabilityCalendar: (donorId, params = {}) =>
    http.get(`/api/availability/donor/${donorId}`, { params }),

  // Evaluation 2: Blood Bank Inventory
  getInventory: (params = {}) => http.get("/api/inventory", { params }),
  addInventoryStock: (payload) => http.post("/api/inventory/incoming", payload),
  issueInventoryStock: (payload) => http.post("/api/inventory/issue", payload),
  updateInventoryThresholds: (payload) =>
    http.patch("/api/inventory/thresholds", payload),
  getInventoryTransactions: (params = {}) =>
    http.get("/api/inventory/transactions", { params }),

  // Evaluation 2: Donation Tracking
  getTrackedRequests: (params = {}) => http.get("/api/tracking/requests", { params }),
  getTrackedRequestDetail: (requestId) =>
    http.get(`/api/tracking/requests/${requestId}`),
  updateDonationStage: (invitationId, payload) =>
    http.patch(`/api/tracking/invitations/${invitationId}/stage`, payload),
  getDonorDonationHistory: () => http.get("/api/tracking/donor/history")
};

export default http;
