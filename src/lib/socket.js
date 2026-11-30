import { io } from "socket.io-client";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || (typeof window !== "undefined" ? window.location.origin : "http://localhost:5000");

export const socket = io(SOCKET_URL, {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
});

// Setup global listener for real-time synchronization
socket.on("connect", () => {
  console.log("[SOCKET.IO] Connected successfully to G.S NYAGATARE real-time server!");
});

socket.on("db_change", (event) => {
  console.log("[SOCKET.IO] Real-time DB change event received:", event);

  // 1. Dispatch global custom browser event so active page components can intercept instantly
  window.dispatchEvent(new CustomEvent("GSN_db_change", { detail: event }));

  // 2. Fetch fresh store snapshots automatically to update all dependent pages
  if (event.type === "student_change") {
    useStudentStore.getState().fetchStudents();
  } else if (event.type === "module_change") {
    useModuleStore.getState().fetchModules();
  }
});

socket.on("disconnect", () => {
  console.log("[SOCKET.IO] Disconnected from G.S NYAGATARE real-time server.");
});
