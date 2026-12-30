import express from "express";
import { query } from "../config/db.js";
import { protect, authorize } from "../middleware/auth.js";
import { normalizePhone, sendSms } from "../services/smsService.js";
import { sendParentIssueEmail } from "../services/emailService.js";

const router = express.Router();

export const DEFAULT_SYSTEM_SETTINGS = {
  schoolName: "G.S NYAGATARE",
  district: "Nyagatare District",
  systemStatus: "operational",
  maintenanceMode: false,
  allowSelfService: true,
  attendanceLimit: 80,
  gpaWarningLimit: 60,
  repeatedAbsenceDays: 3,
  autoWarningSms: true,
  incidentWeight: 15,
  aiSyncFrequency: "daily",
  smsEnabled: true,
  smsProvider: "Africa's Talking / MTN Rwanda Gateway",
  smsSenderId: "GS-NYAGATARE",
  defaultSmsLanguage: "EN_RW",
  quietHoursEnabled: true,
  quietHoursStart: "21:00",
  quietHoursEnd: "06:30",
  emailEnabled: true,
  emailProvider: "EmailJS / SMTP Relay",
  emailFromAddress: "alerts@gsnyagatare.rw",
  minPasswordLength: 8,
  requireFirstLoginReset: true,
  sessionTimeoutMinutes: 60,
  maskParentPhones: false,
  lockDeactivatedAccounts: true,
};

export const DEFAULT_ROLES_MATRIX = [
  {
    role: "SUPER_ADMIN",
    label: "System Administrator",
    scope: "Platform governance, user accounts, SMS/Email gateways, security & audit logs",
    permissions: [
      "MANAGE_USERS",
      "ASSIGN_ROLES",
      "ACTIVATE_DEACTIVATE_ACCOUNTS",
      "RESET_PASSWORDS",
      "MANAGE_SYSTEM_SETTINGS",
      "CONFIGURE_SMS_EMAIL",
      "VIEW_AUDIT_LOGS",
      "MANAGE_SECURITY_ACCESS",
      "MONITOR_SYSTEM_HEALTH",
    ],
  },
  {
    role: "CAMPUS_ADMIN",
    label: "School Administrator (Head Teacher)",
    scope: "Student registry, parent linkage, early-warning escalation, follow-ups & school reports",
    permissions: [
      "REGISTER_STUDENTS",
      "LINK_PARENTS",
      "VIEW_EARLY_WARNINGS",
      "RECORD_INTERVENTIONS",
      "TRIGGER_PARENT_SMS",
      "VIEW_SCHOOL_REPORTS",
    ],
  },
  {
    role: "TEACHER",
    label: "Teacher",
    scope: "Daily attendance marking, assessment marks entry, classroom warnings & parent notes",
    permissions: [
      "RECORD_DAILY_ATTENDANCE",
      "ENTER_ACADEMIC_MARKS",
      "VIEW_CLASS_WARNINGS",
      "RECORD_INTERVENTIONS",
      "TRIGGER_PARENT_SMS",
    ],
  },
];

router.use(protect);

router.get("/", async (_req, res, next) => {
  try {
    const result = await query("SELECT key, value FROM system_settings");
    const map = {};
    result.rows.forEach((row) => {
      try {
        map[row.key] = JSON.parse(row.value);
      } catch {
        map[row.key] = row.value;
      }
    });
    res.status(200).json({
      success: true,
      settings: { ...DEFAULT_SYSTEM_SETTINGS, ...(map.systemSettings || {}) },
      rolesMatrix: Array.isArray(map.rolesMatrix) ? map.rolesMatrix : DEFAULT_ROLES_MATRIX,
    });
  } catch (error) {
    next(error);
  }
});

router.put("/", authorize("SUPER_ADMIN"), async (req, res, next) => {
  try {
    const { settings, rolesMatrix } = req.body || {};
    if (settings) {
      await query(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES ('systemSettings', $1, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
        [JSON.stringify({ ...DEFAULT_SYSTEM_SETTINGS, ...settings })]
      );
    }
    if (rolesMatrix) {
      await query(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES ('rolesMatrix', $1, CURRENT_TIMESTAMP)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
        [JSON.stringify(rolesMatrix)]
      );
    }
    await query(
      `INSERT INTO audit_logs (id, actor_name, actor_role, action, category, severity, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        `log-${Date.now()}`,
        req.user?.name || "System Administrator",
        req.user?.role || "SUPER_ADMIN",
        rolesMatrix ? "Updated Roles & Access Control Matrix" : "Updated System, SMS/Email, or Security Settings",
        rolesMatrix ? "SECURITY" : "SETTINGS",
        "info",
        req.ip || "127.0.0.1",
      ]
    );
    res.status(200).json({
      success: true,
      message: "System configuration saved.",
      settings: settings ? { ...DEFAULT_SYSTEM_SETTINGS, ...settings } : undefined,
      rolesMatrix,
    });
  } catch (error) {
    next(error);
  }
});

router.post("/test-sms", authorize("SUPER_ADMIN"), async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  if (!phone) return res.status(400).json({ success: false, message: "Enter a valid Rwandan mobile number." });
  const result = await sendSms([phone], "G.S NYAGATARE: test message from the Early Warning System.");
  if (!result.ok) return res.status(422).json({ success: false, message: result.error });
  res.status(200).json({ success: true, message: `Test SMS accepted by the provider for ${phone}.` });
});

router.post("/test-email", authorize("SUPER_ADMIN"), async (req, res) => {
  const result = await sendParentIssueEmail({ toEmails: [req.body?.email], issueTitle: "Test message", issueDetails: "Test from the Early Warning System." });
  if (!result.sent.length) return res.status(422).json({ success: false, message: "Email was not sent. Check the email provider settings." });
  res.status(200).json({ success: true, message: "Test email accepted." });
});

router.patch("/thresholds", authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res, next) => {
  try {
    const existingRes = await query("SELECT value FROM system_settings WHERE key = 'systemSettings'");
    let current = { ...DEFAULT_SYSTEM_SETTINGS };
    if (existingRes.rows[0]?.value) {
      try {
        current = { ...current, ...JSON.parse(existingRes.rows[0].value) };
      } catch {
        // ignore parse fallback
      }
    }
    const { attendanceLimit, gpaWarningLimit, repeatedAbsenceDays, autoWarningSms } = req.body || {};
    const updated = {
      ...current,
      ...(attendanceLimit !== undefined ? { attendanceLimit: Number(attendanceLimit) } : {}),
      ...(gpaWarningLimit !== undefined ? { gpaWarningLimit: Number(gpaWarningLimit) } : {}),
      ...(repeatedAbsenceDays !== undefined ? { repeatedAbsenceDays: Number(repeatedAbsenceDays) } : {}),
      ...(autoWarningSms !== undefined ? { autoWarningSms: Boolean(autoWarningSms) } : {}),
    };
    await query(
      `INSERT INTO system_settings (key, value, updated_at)
       VALUES ('systemSettings', $1, CURRENT_TIMESTAMP)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP`,
      [JSON.stringify(updated)]
    );
    res.status(200).json({ success: true, message: "School warning thresholds updated.", settings: updated });
  } catch (error) {
    next(error);
  }
});

export default router;
