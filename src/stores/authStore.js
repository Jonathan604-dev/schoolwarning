import { create } from "zustand";
import { persist } from "zustand/middleware";
import { authAPI } from "@/lib/api";

// Shared by all tabs, so working in one tab keeps the others signed in.
export const ACTIVITY_KEY = "gsn-last-activity";

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      darkMode: false,
      login: async (email, password) => {
        try {
          const data = await authAPI.login(email, password);
          if (data.success) {
            const user = data.user ? {
              ...data.user,
              role: data.user.role ? data.user.role.toLowerCase() : ""
            } : null;
            localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
            set({ user, token: data.token });
            return { ok: true, user };
          }
          return { ok: false, error: data.message || "Invalid credentials." };
        } catch (error) {
          return { ok: false, error: error.message || "Authentication service unavailable." };
        }
      },
      logout: () => {
        const currentToken = get().token;
        if (currentToken) {
          authAPI.logout().catch(() => { });
        }
        try {
          Object.keys(sessionStorage)
            .filter((k) => k.startsWith("GSN_"))
            .forEach((k) => sessionStorage.removeItem(k));
          Object.keys(localStorage)
            .filter((k) => k.startsWith("GSN_") || k === "read_announcements")
            .forEach((k) => localStorage.removeItem(k));
        } catch {
          // ignore
        }
        set({ user: null, token: null });
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("GSN_auth_logout"));
        }
      },
      changePassword: async (currentPassword, newPassword) => {
        try {
          const res = await authAPI.changePassword(currentPassword, newPassword);
          if (res.success) {
            const u = get().user;
            if (u) {
              set({ user: { ...u, isFirstLogin: false } });
            }
            return { ok: true };
          }
          return { ok: false, error: res.message || "Failed to update password." };
        } catch (error) {
          return { ok: false, error: error.message || "Password service unavailable." };
        }
      },
      updateUser: async (data) => {
        try {
          const res = await authAPI.updateProfile(data);
          if (res.success && res.user) {
            const user = {
              ...res.user,
              role: res.user.role ? res.user.role.toLowerCase() : ""
            };
            set({ user });
            return { ok: true, user };
          }
          return { ok: false, error: res.message || "Failed to update profile." };
        } catch (error) {
          return { ok: false, error: error.message || "Profile service unavailable." };
        }
      },
      toggleDarkMode: () => {
        const next = !get().darkMode;
        set({ darkMode: next });
        if (typeof document !== "undefined") {
          document.documentElement.classList.toggle("dark", next);
        }
      },
      setDarkMode: (val) => {
        set({ darkMode: val });
        if (typeof document !== "undefined") {
          document.documentElement.classList.toggle("dark", val);
        }
      },
    }),
    {
      name: "uk-auth",
      partialize: (s) => ({ user: s.user, token: s.token, darkMode: s.darkMode }),
    }
  )
);

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === "uk-auth") {
      try {
        const parsed = e.newValue ? JSON.parse(e.newValue) : null;
        const nextUser = parsed?.state?.user || null;
        const nextToken = parsed?.state?.token || null;
        if (!nextUser || !nextToken) {
          useAuthStore.setState({ user: null, token: null });
          window.dispatchEvent(new CustomEvent("GSN_auth_logout"));
        }
      } catch {
        useAuthStore.setState({ user: null, token: null });
        window.dispatchEvent(new CustomEvent("GSN_auth_logout"));
      }
    }
  });
}
