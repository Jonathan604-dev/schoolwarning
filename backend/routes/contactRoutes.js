import express from "express";
import { query } from "../config/db.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

const DEFAULT_CONTACT_INFO = {
  address: "G.S NYAGATARE, Nyagatare II Village, Nyagatare Cell, Nyagatare Sector, Nyagatare District, Eastern Province, Rwanda",
  phone: "+250 788 100 100",
  email: "info@gsnyagatare.rw",
  website: "https://gsnyagatare.rw",
  officeHours: "School Office Hours: Mon – Fri • 07:30 – 17:00 CAT",
};

async function readSettingJson(key, fallback) {
  const res = await query("SELECT value FROM system_settings WHERE key = $1", [key]);
  if (res.rows.length === 0) return fallback;
  try {
    return JSON.parse(res.rows[0].value);
  } catch {
    return fallback;
  }
}

async function writeSettingJson(key, val) {
  await query(
    `INSERT INTO system_settings (key, value, updated_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
    [key, JSON.stringify(val)]
  );
}

router.get("/info", async (_req, res, next) => {
  try {
    const stored = await readSettingJson("contactInfo", DEFAULT_CONTACT_INFO);
    res.status(200).json({
      success: true,
      contactInfo: { ...DEFAULT_CONTACT_INFO, ...(stored || {}) },
    });
  } catch (err) {
    next(err);
  }
});

router.put("/info", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res, next) => {
  try {
    const current = await readSettingJson("contactInfo", DEFAULT_CONTACT_INFO);
    const { address, phone, email, website, officeHours } = req.body || {};
    const updated = {
      address: String(address ?? current?.address ?? DEFAULT_CONTACT_INFO.address).trim(),
      phone: String(phone ?? current?.phone ?? DEFAULT_CONTACT_INFO.phone).trim(),
      email: String(email ?? current?.email ?? DEFAULT_CONTACT_INFO.email).trim(),
      website: String(website ?? current?.website ?? DEFAULT_CONTACT_INFO.website).trim(),
      officeHours: String(officeHours ?? current?.officeHours ?? DEFAULT_CONTACT_INFO.officeHours).trim(),
    };
    await writeSettingJson("contactInfo", updated);
    req.app.get("io")?.emit("db_change", { type: "contact_info_change", data: updated });
    res.status(200).json({
      success: true,
      message: "School contact information updated successfully.",
      contactInfo: updated,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const { fullName, phone, email, subject, message } = req.body || {};
    if (!fullName || !message) {
      return res.status(400).json({ success: false, message: "Full Name and Message are required." });
    }
    const list = (await readSettingJson("contactMessages", [])) || [];
    const entry = {
      id: `msg-${Date.now()}`,
      fullName: String(fullName).trim(),
      phone: String(phone || "").trim(),
      email: String(email || "").trim(),
      subject: String(subject || "General Inquiry").trim(),
      message: String(message).trim(),
      status: "Unread",
      replyNote: "",
      repliedBy: null,
      repliedAt: null,
      createdAt: new Date().toISOString(),
    };
    list.unshift(entry);
    await writeSettingJson("contactMessages", list);
    req.app.get("io")?.emit("db_change", { type: "contact_message_change", id: entry.id });
    res.status(201).json({
      success: true,
      message: "Message received! G.S NYAGATARE administration will respond shortly.",
      contact: entry,
    });
  } catch (err) {
    next(err);
  }
});

router.get("/messages", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (_req, res, next) => {
  try {
    const list = (await readSettingJson("contactMessages", [])) || [];
    const unreadCount = list.filter((m) => (m.status || "Unread") === "Unread").length;
    res.status(200).json({ success: true, count: list.length, unreadCount, messages: list });
  } catch (err) {
    next(err);
  }
});

router.patch("/messages/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res, next) => {
  try {
    const list = (await readSettingJson("contactMessages", [])) || [];
    const msg = list.find((m) => m.id === req.params.id);
    if (!msg) return res.status(404).json({ success: false, message: "Contact message not found." });
    const { status, replyNote } = req.body || {};
    if (status) msg.status = status;
    if (replyNote !== undefined) {
      msg.replyNote = String(replyNote).trim();
      if (msg.replyNote) {
        msg.status = status || "Replied";
        msg.repliedBy = req.user?.name || "Head Teacher";
        msg.repliedAt = new Date().toISOString();
      }
    }
    await writeSettingJson("contactMessages", list);
    req.app.get("io")?.emit("db_change", { type: "contact_message_change", id: msg.id });
    res.status(200).json({ success: true, message: "Message updated.", contact: msg });
  } catch (err) {
    next(err);
  }
});

router.delete("/messages/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res, next) => {
  try {
    const list = (await readSettingJson("contactMessages", [])) || [];
    const nextList = list.filter((m) => m.id !== req.params.id);
    if (nextList.length === list.length) {
      return res.status(404).json({ success: false, message: "Contact message not found." });
    }
    await writeSettingJson("contactMessages", nextList);
    req.app.get("io")?.emit("db_change", { type: "contact_message_change" });
    res.status(200).json({ success: true, message: "Message deleted." });
  } catch (err) {
    next(err);
  }
});

export default router;
