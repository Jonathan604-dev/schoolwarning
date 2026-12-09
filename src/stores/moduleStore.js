import { create } from "zustand";
import { moduleAPI } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";

const MODULES_CACHE_TTL_MS = 60 * 1000;

function getModulesCacheKey() {
  const uid = useAuthStore.getState()?.user?.id || "anon";
  return `GSN_modules_cache_${uid}`;
}

function readModulesCache() {
  try {
    const raw = sessionStorage.getItem(getModulesCacheKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.ts && Date.now() - parsed.ts < MODULES_CACHE_TTL_MS && Array.isArray(parsed.modules)) {
      return parsed.modules;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeModulesCache(modules) {
  try {
    sessionStorage.setItem(getModulesCacheKey(), JSON.stringify({ ts: Date.now(), modules }));
  } catch {
    // ignore
  }
}

function clearModulesCache() {
  try {
    sessionStorage.removeItem(getModulesCacheKey());
  } catch {
    // ignore
  }
}

export const useModuleStore = create((set, get) => ({
  modules: [],
  loading: false,
  refreshing: false,
  error: null,

  fetchModules: async ({ silent = false, bustCache = false } = {}) => {
    if (bustCache) clearModulesCache();
    const cached = bustCache ? null : readModulesCache();
    if (cached && get().modules.length === 0) {
      set({ modules: cached, loading: false });
    }
    if (!silent && !cached) {
      set({ loading: true, error: null });
    } else {
      set({ refreshing: true, error: null });
    }
    try {
      const data = await moduleAPI.getAll();
      if (data.success) {
        const list = data.modules || [];
        writeModulesCache(list);
        set({ modules: list, loading: false, refreshing: false });
      } else {
        set({ error: data.message || "Failed to load modules.", loading: false, refreshing: false });
      }
    } catch (err) {
      set({ error: err.message || "Network error loading modules.", loading: false, refreshing: false });
    }
  },

  addModule: async (modulePayload) => {
    set({ error: null });
    try {
      const data = await moduleAPI.create(modulePayload);
      if (data.success) {
        clearModulesCache();
        await get().fetchModules({ silent: true, bustCache: true });
        return { success: true, module: data.module };
      } else {
        set({ error: data.message });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message });
      return { success: false, error: err.message };
    }
  },

  updateModule: async (id, updatedFields) => {
    set({ error: null });
    try {
      const data = await moduleAPI.update(id, updatedFields);
      if (data.success) {
        clearModulesCache();
        await get().fetchModules({ silent: true, bustCache: true });
        return { success: true, module: data.module };
      } else {
        set({ error: data.message });
        return { success: false, error: data.message };
      }
    } catch (err) {
      set({ error: err.message });
      return { success: false, error: err.message };
    }
  },

  deleteModule: async (id) => {
    set({ error: null });
    try {
      const data = await moduleAPI.delete(id);
      if (data.success) {
        clearModulesCache();
        await get().fetchModules({ silent: true, bustCache: true });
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
}));

if (typeof window !== "undefined") {
  window.addEventListener("GSN_auth_logout", () => {
    useModuleStore.setState({ modules: [], loading: false, refreshing: false, error: null });
  });
}
