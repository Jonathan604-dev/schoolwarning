import express from "express";
import { query } from "../config/db.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

router.use(protect, authorize("SUPER_ADMIN"));

router.get("/", async (req, res, next) => {
  try {
    const { role, category, search } = req.query;
    const result = await query("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200");
    let logs = result.rows.map((r) => ({
      id: r.id,
      user: r.actor_name,
      role: (r.actor_role || "SYSTEM").replace("_", " "),
      rawRole: r.actor_role || "SYSTEM",
      action: r.action,
      category: r.category || "SYSTEM",
      severity: r.severity || "info",
      ipAddress: r.ip_address || "127.0.0.1",
      time: r.created_at ? new Date(r.created_at).toLocaleString() : "Recently",
      createdAt: r.created_at,
    }));

    if (role && role !== "all") {
      logs = logs.filter((l) => l.rawRole.toLowerCase() === String(role).toLowerCase() || l.role.toLowerCase().includes(String(role).toLowerCase()));
    }
    if (category && category !== "all") {
      logs = logs.filter((l) => l.category.toLowerCase() === String(category).toLowerCase());
    }
    if (search) {
      const q = String(search).toLowerCase();
      logs = logs.filter(
        (l) =>
          l.user.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.category.toLowerCase().includes(q)
      );
    }

    res.status(200).json({ success: true, count: logs.length, logs });
  } catch (error) {
    next(error);
  }
});

router.delete("/", async (req, res, next) => {
  try {
    await query("DELETE FROM audit_logs");
    await query(
      `INSERT INTO audit_logs (id, actor_name, actor_role, action, category, severity, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        `log-${Date.now()}`,
        req.user?.name || "System Administrator",
        req.user?.role || "SUPER_ADMIN",
        "Cleared archived audit log entries",
        "AUDIT",
        "warning",
        req.ip || "127.0.0.1",
      ]
    );
    res.status(200).json({ success: true, message: "Audit logs cleared." });
  } catch (error) {
    next(error);
  }
});

export default router;
