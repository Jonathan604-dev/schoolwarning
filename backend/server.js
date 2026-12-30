import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";

// Config & Middleware
import { connectDB, isDbReady, pool, query } from "./config/db.js";
import errorHandler from "./middleware/errorHandler.js";
import { createLocalFallbackRouter, findLocalUser, useStore } from "./routes/localFallbackRouter.js";
import { createPostgresStore } from "./services/documentStore.js";
import { setUserLookup } from "./middleware/auth.js";
import { DEV_JWT_SECRET, getSecret } from "./utils/secret.js";

// Routes
import authRoutes from "./routes/authRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import moduleRoutes from "./routes/moduleRoutes.js";
import departmentRoutes from "./routes/departmentRoutes.js";
import teacherRoutes from "./routes/teacherRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import announcementRoutes from "./routes/announcementRoutes.js";
import campusRoutes from "./routes/campusRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";
import logsRoutes from "./routes/logsRoutes.js";
import parentRoutes from "./routes/parentRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";

// Load environment variables
dotenv.config();

// The code contains a public development secret; never sign production tokens with it.
if (process.env.NODE_ENV === "production" && getSecret() === DEV_JWT_SECRET) {
  console.error("[SECURITY] JWT_SECRET must be set to a private value in production. Refusing to start.");
  process.exit(1);
}

const app = express();

// Render sits behind one proxy; without this every visitor shares the same req.ip.
if (process.env.RENDER_EXTERNAL_URL) app.set("trust proxy", 1);
const PORT = process.env.PORT || 5000;

// Create HTTP server wrapping Express app
const server = http.createServer(app);

// Allowed Origins for CORS configuration
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "https://ukearlywarningsystem.vercel.app",
  // Only needed when the website is hosted at a different address from this server
  ...(process.env.FRONTEND_URL || "").split(",").map((url) => url.trim().replace(/\/$/, "")).filter(Boolean)
];

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const cleanOrigin = origin.endsWith("/") ? origin.slice(0, -1) : origin;
    const isLocalOrigin =
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleanOrigin);
    if (isLocalOrigin || allowedOrigins.includes(cleanOrigin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
};

// Initialize Socket.io
const io = new Server(server, {
  cors: corsOptions
});

// Expose Socket.io instance to routes/controllers
app.set("io", io);

// Storage: DATABASE_URL set -> school data in PostgreSQL; empty -> local JSON file.
// STORAGE_MODE=relational keeps the older table-based routes, which have fewer features.
if (process.env.STORAGE_MODE === "relational") {
  await connectDB();
} else if (pool) {
  try {
    const store = await createPostgresStore(pool);
    if (!store.read() && process.env.NODE_ENV === "production") {
      throw new Error("The database has no school data yet. Run \"npm run db:import\" first.");
    }
    useStore(store);
    console.log("[STORAGE] School data is stored in PostgreSQL.");
  } catch (error) {
    // Do not fall back to a local file: hosted disks are wiped and the changes would be lost.
    console.error("[STORAGE] Cannot use PostgreSQL:", error.message);
    process.exit(1);
  }
} else {
  console.log("[STORAGE] School data is stored in the local file .local-db.json.");
  if (process.env.NODE_ENV === "production") {
    console.warn("[STORAGE] WARNING: hosting services usually delete local files on restart. Set DATABASE_URL.");
  }
}

// Global Middlewares
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));

// Uptime check for the hosting service
app.get("/api/health", (_req, res) => res.json({ success: true }));

// Serve static uploads directory for profile avatars
app.use("/uploads", express.static("uploads"));

// Logger Middleware (Custom simple dev logging)
app.use((req, res, next) => {
  console.log(`[API REQUEST] ${new Date().toISOString()} - ${req.method} ${req.originalUrl}`);
  next();
});

// Socket connection logger
io.on("connection", (socket) => {
  console.log(`[SOCKET] Client connected: ${socket.id}`);
  socket.on("disconnect", () => {
    console.log(`[SOCKET] Client disconnected: ${socket.id}`);
  });
});

// Mount Routes (use PostgreSQL routes when DB connected, otherwise local persistent fallback)
setUserLookup(
  isDbReady
    ? async (id) =>
        (await query("SELECT name, role, campus, department, status FROM users WHERE id = $1", [id])).rows[0]
    : findLocalUser
);
if (isDbReady) {
  app.use("/api/auth", authRoutes);
  app.use("/api/students", studentRoutes);
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/modules", moduleRoutes);
  app.use("/api/departments", departmentRoutes);
  app.use("/api/teachers", teacherRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/announcements", announcementRoutes);
  app.use("/api/campuses", campusRoutes);
  app.use("/api/attendance", attendanceRoutes);
  app.use("/api/settings", settingsRoutes);
  app.use("/api/logs", logsRoutes);
  app.use("/api/parents", parentRoutes);
  app.use("/api/contact", contactRoutes);
} else {
  app.use("/api", createLocalFallbackRouter({ io }));
}
app.use("/api", (req, res) => {
  res.status(404).json({ success: false, message: "API endpoint not found." });
});

// Base Health Check Route
// If the website was built (npm run build), serve it from this server too.
const WEBSITE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
if (process.env.NODE_ENV === "production" && fs.existsSync(path.join(WEBSITE, "index.html"))) {
  app.use(express.static(WEBSITE));
  app.get(/^\/(?!api\/|uploads\/|socket\.io\/)/, (_req, res) => res.sendFile(path.join(WEBSITE, "index.html")));
}

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "G.S NYAGATARE Early Warning System - AI Retention Insights Backend API is operational with Socket.io real-time support.",
    version: "1.0.0",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString()
  });
});

// Centralized Error Handler (Must be registered last)
app.use(errorHandler);

// Start Server listening
server.listen(PORT, () => {
  const serverUrl = process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
  console.log("==================================================================");
  console.log(`🚀 SERVER ACTIVE IN [${process.env.NODE_ENV || "development"}] MODE`);
  console.log(`📡 PUBLIC URL: ${serverUrl}`);
  console.log(`🔍 HEALTH CHECK: ${serverUrl}/`);
  console.log("==================================================================");

  // Self-ping interval to keep the Render container active/hot (Method 2)
  if (process.env.RENDER_EXTERNAL_URL) {
    console.log(`💡 [SELF-PING] Keep-alive routine loaded! Self-pinging every 10 minutes.`);
    setInterval(() => {
      console.log(`[SELF-PING] Sending scheduled keep-alive request...`);
      fetch(serverUrl)
        .then(res => console.log(`[SELF-PING] Success! Response status: ${res.status}`))
        .catch(err => console.error(`[SELF-PING] Failed to ping self:`, err.message));
    }, 10 * 60 * 1000); // 10 minutes
  }
});
