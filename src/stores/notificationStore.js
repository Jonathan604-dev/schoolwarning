import { create } from "zustand";
import { announcementAPI } from "../lib/api";

export const useNotificationStore = create((set, get) => ({
  notifications: [],
  loading: false,
  
  fetchNotifications: async () => {
    try {
      set({ loading: true });
      const res = await announcementAPI.getAll();
      if (res?.success) {
        // Load read announcement IDs from localStorage
        const readIds = JSON.parse(localStorage.getItem("read_announcements") || "[]");

        // Map announcements to notifications schema
        const mapped = res.announcements.map((a, idx) => ({
          id: a.id || `notif-${idx}`,
          title: a.title,
          body: a.message.length > 80 ? a.message.substring(0, 80) + "..." : a.message,
          read: readIds.includes(a.id),
          time: a.date || "Just now",
          type: "Announcement"
        }));
        set({ notifications: mapped });
      }
    } catch (err) {
      console.error("Failed to load notifications: ", err);
    } finally {
      set({ loading: false });
    }
  },

  markRead: (id) => {
    const readIds = JSON.parse(localStorage.getItem("read_announcements") || "[]");
    if (!readIds.includes(id)) {
      readIds.push(id);
      localStorage.setItem("read_announcements", JSON.stringify(readIds));
    }
    set({ notifications: get().notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) });
  },
  
  markAllRead: () => {
    const allIds = get().notifications.map((n) => n.id);
    localStorage.setItem("read_announcements", JSON.stringify(allIds));
    set({ notifications: get().notifications.map((n) => ({ ...n, read: true })) });
  },
}));

if (typeof window !== "undefined") {
  window.addEventListener("GSN_auth_logout", () => {
    useNotificationStore.setState({ notifications: [], loading: false });
  });
}