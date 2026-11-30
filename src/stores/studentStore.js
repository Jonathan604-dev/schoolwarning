import { create } from "zustand";
import { studentAPI } from "@/lib/api";

export const useStudentStore = create((set, get) => ({
  students: [],
  loading: false,
  error: null,

  fetchStudents: async (filters = {}) => {
    set({ loading: true, error: null });
    try {
      const data = await studentAPI.getAll(filters);
      if (data.success) {
        set({ students: data.students, loading: false });
      } else {
        set({ error: data.message || "Failed to load students.", loading: false });
      }
    } catch (err) {
      set({ error: err.message || "Network error loading students.", loading: false });
    }
  },

  addStudent: async (studentPayload) => {
    set({ loading: true, error: null });
    try {
      const data = await studentAPI.create(studentPayload);
      if (data.success) {
        await get().fetchStudents();
        return { success: true, student: data.student };
      } else {
        set({ error: data.message, loading: false });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message, loading: false });
      return { success: false, error: err.message };
    }
  },

  updateStudent: async (id, updatedFields) => {
    set({ loading: true, error: null });
    try {
      const data = await studentAPI.update(id, updatedFields);
      if (data.success) {
        await get().fetchStudents();
        return { success: true, student: data.student };
      } else {
        set({ error: data.message, loading: false });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message, loading: false });
      return { success: false, error: err.message };
    }
  },

  deleteStudent: async (id) => {
    set({ loading: true, error: null });
    try {
      const data = await studentAPI.delete(id);
      if (data.success) {
        await get().fetchStudents();
        return { success: true };
      } else {
        set({ error: data.message, loading: false });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message, loading: false });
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
  }
}));
