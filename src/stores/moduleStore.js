import { create } from "zustand";
import { moduleAPI } from "@/lib/api";

export const useModuleStore = create((set, get) => ({
  modules: [],
  loading: false,
  error: null,

  fetchModules: async () => {
    set({ loading: true, error: null });
    try {
      const data = await moduleAPI.getAll();
      if (data.success) {
        set({ modules: data.modules, loading: false });
      } else {
        set({ error: data.message || "Failed to load modules.", loading: false });
      }
    } catch (err) {
      set({ error: err.message || "Network error loading modules.", loading: false });
    }
  },

  addModule: async (modulePayload) => {
    set({ loading: true, error: null });
    try {
      const data = await moduleAPI.create(modulePayload);
      if (data.success) {
        // Refresh local module registry list
        await get().fetchModules();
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

  updateModule: async (id, updatedFields) => {
    set({ loading: true, error: null });
    try {
      const data = await moduleAPI.update(id, updatedFields);
      if (data.success) {
        await get().fetchModules();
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

  deleteModule: async (id) => {
    set({ loading: true, error: null });
    try {
      const data = await moduleAPI.delete(id);
      if (data.success) {
        await get().fetchModules();
        return { success: true };
      } else {
        set({ error: data.message, loading: false });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message, loading: false });
      return { success: false, error: err.message };
    }
  }
}));
