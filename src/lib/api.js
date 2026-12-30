import { useAuthStore } from "@/stores/authStore";

const BASE_URL = import.meta.env.VITE_API_URL || "/api";

/**
 * Standardized fetch client with automated JWT headers and same-origin proxy fallback
 */
async function request(endpoint, options = {}) {
  const token = useAuthStore.getState().token;

  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (token && !token.startsWith("mock-")) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const config = {
    ...options,
    headers,
  };

  let response;
  try {
    response = await fetch(`${BASE_URL}${endpoint}`, config);
    if (BASE_URL === "/api" && response.status >= 502) {
      response = await fetch(`http://localhost:5000/api${endpoint}`, config);
    }
  } catch (networkErr) {
    const fallbackUrl =
      BASE_URL === "/api" ? `http://localhost:5000/api${endpoint}` : `/api${endpoint}`;
    try {
      response = await fetch(fallbackUrl, config);
    } catch {
      throw new Error(
        networkErr?.message === "Failed to fetch" || !networkErr?.message
          ? "Cannot reach backend API server on port 5000. Please ensure `cd backend && npm run dev` is running."
          : networkErr.message
      );
    }
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      !endpoint.startsWith("/auth/login") &&
      !endpoint.startsWith("/auth/logout")
    ) {
      const { token: activeToken, logout } = useAuthStore.getState();
      if (activeToken) {
        logout();
      }
    }
    throw new Error(data.message || `API Error: Request failed with status ${response.status}`);
  }

  return data;
}

export const authAPI = {
  login: async (email, password) => {
    return request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },
  logout: async () => {
    return request("/auth/logout", {
      method: "POST",
    });
  },
  getMe: async () => {
    return request("/auth/me");
  },
  updateProfile: async (data) => {
    return request("/auth/profile", {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  changePassword: async (currentPassword, newPassword) => {
    return request("/auth/change-password", {
      method: "PUT",
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },
};

export const studentAPI = {
  generateEnrollmentPins: async (options = {}) => {
    return request("/students/enrollment-pins", { method: "POST", body: JSON.stringify(options) });
  },
  getAll: async (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.search) params.append("search", filters.search);
    if (filters.riskLevel) params.append("riskLevel", filters.riskLevel);
    if (filters.department) params.append("department", filters.department);
    if (filters.moduleId) params.append("moduleId", filters.moduleId);
    
    const queryStr = params.toString() ? `?${params.toString()}` : "";
    return request(`/students${queryStr}`);
  },
  getById: async (id) => {
    return request(`/students/${id}`);
  },
  create: async (data) => {
    return request("/students", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  update: async (id, data) => {
    return request(`/students/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  delete: async (id) => {
    return request(`/students/${id}`, {
      method: "DELETE",
    });
  },
  intervene: async (id, type, note, options = {}) => {
    return request(`/students/${id}/intervene`, {
      method: "POST",
      body: JSON.stringify({ ...options, type, note }),
    });
  },
  getRecentInterventions: async () => {
    return request("/students/interventions/recent");
  },
  rerunAnalyzer: async (id, disciplineScore, feesPaidPercent) => {
    return request(`/students/${id}/re-run-analyzer`, {
      method: "POST",
      body: JSON.stringify({ disciplineScore, feesPaidPercent }),
    });
  },
  reanalyzeAll: async () => {
    return request("/students/re-analyze-all", {
      method: "POST",
    });
  },
  reviewWarning: async (id, payload = {}) => {
    return request(`/students/${id}/review-warning`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};

export const analyticsAPI = {
  getPublicStats: async () => {
    return request("/analytics/public-stats");
  },
  getDashboard: async (period = "term") => {
    return request(`/analytics/dashboard?period=${encodeURIComponent(period)}`);
  },
  getSuperAdminDashboard: async (period = "term") => {
    return request(`/analytics/superadmin-dashboard?period=${encodeURIComponent(period)}`);
  },
  getTeacherDashboard: async (period = "month") => {
    return request(`/analytics/teacher-dashboard?period=${encodeURIComponent(period)}`);
  },
};

export const moduleAPI = {
  getAll: async () => {
    return request("/modules");
  },
  getById: async (id) => {
    return request(`/modules/${id}`);
  },
  create: async (data) => {
    return request("/modules", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  update: async (id, data) => {
    return request(`/modules/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  delete: async (id) => {
    return request(`/modules/${id}`, {
      method: "DELETE",
    });
  },
};

export const departmentAPI = {
  getAll: async () => {
    return request("/departments");
  },
  create: async (data) => {
    return request("/departments", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  update: async (id, data) => {
    return request(`/departments/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  delete: async (id) => {
    return request(`/departments/${id}`, {
      method: "DELETE",
    });
  },
};

export const teacherAPI = {
  getAll: async () => {
    return request("/teachers");
  },
  getById: async (id) => {
    return request(`/teachers/${id}`);
  },
  create: async (data) => {
    return request("/teachers", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  delete: async (id) => {
    return request(`/teachers/${id}`, {
      method: "DELETE",
    });
  },
  update: async (id, data) => {
    return request(`/teachers/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
};

export const userAPI = {
  getAll: async (role) => {
    return request(`/users${role ? `?role=${role}` : ""}`);
  },
  create: async (data) => {
    return request("/users", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  update: async (id, data) => {
    return request(`/users/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  toggleStatus: async (id, status) => {
    return request(`/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },
  delete: async (id) => {
    return request(`/users/${id}`, {
      method: "DELETE",
    });
  },
  resetPassword: async (id, password) => {
    return request(`/users/${id}/reset-password`, {
      method: "POST",
      body: JSON.stringify({ password }),
    });
  },
};

export const announcementAPI = {
  getAll: async () => {
    return request("/announcements");
  },
  create: async (data) => {
    return request("/announcements", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  delete: async (id) => {
    return request(`/announcements/${id}`, {
      method: "DELETE",
    });
  },
  update: async (id, data) => {
    return request(`/announcements/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  approve: async (id) => {
    return request(`/announcements/${id}/approve`, {
      method: "PATCH",
    });
  },
};

export const campusAPI = {
  getAll: async () => {
    return request("/campuses");
  },
  getById: async (id) => {
    return request(`/campuses/${id}`);
  },
  create: async (data) => {
    return request("/campuses", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  update: async (id, data) => {
    return request(`/campuses/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  delete: async (id) => {
    return request(`/campuses/${id}`, {
      method: "DELETE",
    });
  },
};

export const attendanceAPI = {
  getSessions: async (moduleId) => {
    return request(`/attendance/sessions?moduleId=${moduleId}`);
  },
  createSession: async (data) => {
    return request("/attendance/sessions", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  deleteSession: async (id) => {
    return request(`/attendance/sessions/${id}`, {
      method: "DELETE",
    });
  },
  getMessages: (moduleId, date) =>
    request(`/attendance/messages?moduleId=${encodeURIComponent(moduleId)}&date=${encodeURIComponent(date)}`),
  getRegister: async (moduleId) => {
    return request(`/attendance/register?moduleId=${moduleId}`);
  },
  saveRegister: async (data) => {
    return request("/attendance/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  updateRegister: async (data) => {
    return request("/attendance/register", {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  saveMonthlyRegister: async (data) => {
    return request("/attendance/monthly-register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
};

export const marksAPI = {
  getSupport: (moduleId) => request(`/marks/support?moduleId=${encodeURIComponent(moduleId)}`),
  getAssessments: async (moduleId) => {
    return request(`/marks/assessments?moduleId=${encodeURIComponent(moduleId)}`);
  },
  saveAssessment: async (data) => {
    return request("/marks/assessments", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  deleteAssessment: async (id) => {
    return request(`/marks/assessments/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};

export const termAPI = {
  getAll: () => request("/terms"),
  create: (data) => request("/terms", { method: "POST", body: JSON.stringify(data) }),
  update: (id, data) => request(`/terms/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  activate: (id) => request(`/terms/${id}/activate`, { method: "POST" }),
  remove: (id) => request(`/terms/${id}`, { method: "DELETE" }),
  getResults: (id) => request(`/terms/${id}/results`),
};

export const promotionAPI = {
  getAll: () => request("/promotions"),
  preview: (moduleId) => request(`/promotions/preview/${encodeURIComponent(moduleId)}`),
  move: (fromModuleId, decisions) =>
    request("/promotions", { method: "POST", body: JSON.stringify({ fromModuleId, decisions }) }),
  undo: (id) => request(`/promotions/${id}/undo`, { method: "POST" }),
};

export const settingsAPI = {
  get: async () => {
    return request("/settings");
  },
  update: async (payload) => {
    return request("/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  testSms: async (payload = {}) => {
    return request("/settings/test-sms", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  testEmail: async (payload = {}) => {
    return request("/settings/test-email", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateThresholds: async (payload) => {
    return request("/settings/thresholds", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
};

export const parentAPI = {
  importContacts: (rows) => request("/parents/import", { method: "POST", body: JSON.stringify({ rows }) }),
  getAll: async (search = "") => {
    return request(`/parents${search ? `?search=${encodeURIComponent(search)}` : ""}`);
  },
  create: async (data) => {
    return request("/parents", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },
  update: async (id, data) => {
    return request(`/parents/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },
  delete: async (id) => {
    return request(`/parents/${id}`, {
      method: "DELETE",
    });
  },
  sendSms: async (id, payload = {}) => {
    return request(`/parents/${id}/sms`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  createAccount: async (id) => {
    return request(`/parents/${id}/account`, { method: "POST" });
  },
  addFeedback: async (id, message) => {
    return request(`/parents/${id}/feedback`, {
      method: "POST",
      body: JSON.stringify({ message }),
    });
  },
  replyToFeedback: async (id, message) => {
    return request(`/parents/${id}/reply`, {
      method: "POST",
      body: JSON.stringify({ message }),
    });
  },
};

export const parentPortalAPI = {
  getOverview: () => request("/parent-portal/overview"),
  getChild: (id) => request(`/parent-portal/children/${id}`),
  sendMessage: (data) => request("/parent-portal/messages", { method: "POST", body: JSON.stringify(data) }),
  updatePreferences: (data) => request("/parent-portal/preferences", { method: "PUT", body: JSON.stringify(data) }),
};

export const logsAPI = {
  getAll: async (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.role && filters.role !== "all") params.set("role", filters.role);
    if (filters.category && filters.category !== "all") params.set("category", filters.category);
    if (filters.search) params.set("search", filters.search);
    const qs = params.toString();
    return request(`/logs${qs ? `?${qs}` : ""}`);
  },
  clear: async () => {
    return request("/logs", { method: "DELETE" });
  },
};

export const contactAPI = {
  getInfo: async () => {
    return request("/contact/info");
  },
  updateInfo: async (payload) => {
    return request("/contact/info", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },
  send: async (payload) => {
    return request("/contact", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  getMessages: async () => {
    return request("/contact/messages");
  },
  updateMessage: async (id, payload) => {
    return request(`/contact/messages/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deleteMessage: async (id) => {
    return request(`/contact/messages/${id}`, {
      method: "DELETE",
    });
  },
};
