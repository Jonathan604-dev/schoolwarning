import { create } from "zustand";
import { studentAPI } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";

const STUDENTS_CACHE_TTL_MS = 60 * 1000;

function getStudentsCacheKey() {
  const uid = useAuthStore.getState()?.user?.id || "anon";
  return `GSN_students_cache_${uid}`;
}

function readStudentsCache() {
  try {
    const raw = sessionStorage.getItem(getStudentsCacheKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < STUDENTS_CACHE_TTL_MS && Array.isArray(parsed.students)) {
      return parsed.students;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeStudentsCache(students) {
  try {
    sessionStorage.setItem(getStudentsCacheKey(), JSON.stringify({ ts: Date.now(), students }));
  } catch {
    // ignore
  }
}

function clearStudentsCache() {
  try {
    sessionStorage.removeItem(getStudentsCacheKey());
  } catch {
    // ignore
  }
}

export const useStudentStore = create((set, get) => ({
  students: [],
  loading: false,
  refreshing: false,
  error: null,

  fetchStudents: async (filtersOrOpts = {}, maybeOpts = {}) => {
    const isOptsOnly =
      filtersOrOpts &&
      (Object.prototype.hasOwnProperty.call(filtersOrOpts, "silent") ||
        Object.prototype.hasOwnProperty.call(filtersOrOpts, "bustCache"));
    const filters = isOptsOnly ? {} : filtersOrOpts || {};
    const { silent = false, bustCache = false } = isOptsOnly ? filtersOrOpts : maybeOpts;
    const hasFilters = Object.keys(filters).length > 0;

    if (bustCache) clearStudentsCache();
    const cached = !hasFilters && !bustCache ? readStudentsCache() : null;
    if (cached && get().students.length === 0) {
      set({ students: cached, loading: false });
    }
    if (!silent && !cached) {
      set({ loading: true, error: null });
    } else {
      set({ refreshing: true, error: null });
    }

    try {
      const data = await studentAPI.getAll(filters);
      if (data.success) {
        const list = data.students || [];
        if (!hasFilters) writeStudentsCache(list);
        set({ students: list, loading: false, refreshing: false });
      } else {
        set({ error: data.message || "Failed to load students.", loading: false, refreshing: false });
      }
    } catch (err) {
      set({ error: err.message || "Network error loading students.", loading: false, refreshing: false });
    }
  },

  addStudent: async (studentPayload) => {
    set({ error: null });
    try {
      const data = await studentAPI.create(studentPayload);
      if (data.success) {
        clearStudentsCache();
        await get().fetchStudents({ silent: true, bustCache: true });
        return { success: true, student: data.student };
      } else {
        set({ error: data.message });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message });
      return { success: false, error: err.message };
    }
  },

  updateStudent: async (id, updatedFields) => {
    set({ error: null });
    try {
      const data = await studentAPI.update(id, updatedFields);
      if (data.success) {
        clearStudentsCache();
        await get().fetchStudents({ silent: true, bustCache: true });
        return { success: true, student: data.student };
      } else {
        set({ error: data.message });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message });
      return { success: false, error: err.message };
    }
  },

  deleteStudent: async (id) => {
    set({ error: null });
    try {
      const data = await studentAPI.delete(id);
      if (data.success) {
        clearStudentsCache();
        await get().fetchStudents({ silent: true, bustCache: true });
        return { success: true };
      } else {
        set({ error: data.message });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message });
      return { success: false, error: err.message };
    }
  },

  intervene: async (id, type, note) => {
    try {
      const data = await studentAPI.intervene(id, type, note);
      if (data.success) {
        return { success: true, intervention: data.intervention };
      } else {
        return { success: false, error: data.message };
      }
    } catch (err) {
      return { success: false, error: err.message };
    }
  },
}));

if (typeof window !== "undefined") {
  window.addEventListener("GSN_auth_logout", () => {
    useStudentStore.setState({ students: [], loading: false, refreshing: false, error: null });
  });
}
