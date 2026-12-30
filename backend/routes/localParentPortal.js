import bcrypt from "bcryptjs";
import { protect, authorize } from "../middleware/auth.js";
import { normalizePhone } from "../services/smsService.js";
import { generatePassword } from "../utils/secret.js";

const MESSAGE_TYPES = {
  absence: "Absence explanation",
  meeting: "Meeting request",
  general: "General message",
};

const phonesOf = (parent) =>
  [parent.phone, ...(parent.phones || [])]
    .flatMap((p) => String(p || "").split(/[/,;]/))
    .map(normalizePhone)
    .filter(Boolean);

/** Parent portal: every handler resolves children from the signed-in account only. */
export function registerParentPortal(router, { readDb, writeDb, emitChange, appendAuditLog, enrichStudentDetail }) {
  const loadParent = (req, res, next) => {
    const db = readDb();
    const account = db.users.find((u) => u.id === req.user.id);
    const parent = (db.parents || []).find((p) => p.id === account?.parentId);
    if (!parent) {
      return res.status(404).json({ success: false, message: "No parent record is linked to this account." });
    }
    req.db = db;
    req.parent = parent;
    // Registering each sibling creates its own parent record, so match those by phone too.
    req.parentRecords = [parent, ...db.parents.filter((p) => p !== parent && phonesOf(p).includes(account.phone))];
    const recordIds = new Set(req.parentRecords.map((p) => p.id));
    const linkedIds = new Set(req.parentRecords.map((p) => p.studentId).filter(Boolean));
    req.children = db.students.filter((s) => recordIds.has(s.parentId) || linkedIds.has(s.id));
    next();
  };
  const guard = [protect, authorize("PARENT"), loadParent];

  const summary = (s) => ({
    id: s.id,
    name: s.name,
    regNo: s.regNo,
    level: s.level,
    attendance: s.attendanceRecorded === false ? null : Number(s.attendance || 0),
    avgGrade: s.marksRecorded === false ? null : Number(s.avgGrade || 0),
    missedDays: Number(s.missedDays || 0),
    needsSupport: s.riskLevel === "High" || s.riskLevel === "Medium",
  });

  router.get("/parent-portal/overview", guard, (req, res) => {
    const childIds = new Set(req.children.map((c) => c.id));
    res.status(200).json({
      success: true,
      parent: {
        name: req.parent.name,
        phone: req.parent.phone,
        preferredLanguage: req.parent.preferredLanguage || "RW",
        smsConsent: req.parent.smsConsent !== false,
      },
      children: req.children.map(summary),
      messages: req.parentRecords
        .flatMap((p) => p.feedback || [])
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .slice(0, 50)
        .map(({ id, author, message, date, isTeacherReply }) => ({ id, author, message, date, isTeacherReply: Boolean(isTeacherReply) })),
      notifications: (req.db.notificationLogs || [])
        .filter((n) => n.status === "sent" && childIds.has(n.studentId))
        .slice(0, 30)
        .map((n) => ({ id: n.id, channel: n.channel, studentName: n.studentName, message: n.message, createdAt: n.createdAt })),
      announcements: (req.db.announcements || [])
        .filter((a) => a.status === "approved")
        .slice(0, 10)
        .map((a) => ({ id: a.id, title: a.title, message: a.message, date: a.date })),
    });
  });

  router.get("/parent-portal/children/:id", guard, (req, res) => {
    const child = req.children.find((c) => c.id === req.params.id);
    if (!child) return res.status(403).json({ success: false, message: "This student is not linked to your account." });
    const { student } = enrichStudentDetail(req.db, child);
    res.status(200).json({
      success: true,
      child: {
        ...summary(child),
        attendanceSummary: student.attendanceSummary,
        currentTerm: student.currentTerm,
        termHistory: student.termHistory,
        recentAttendance: student.recentAttendance.map((a) => ({ id: a.id, date: a.date, subject: a.moduleName, status: a.status })),
        subjects: student.enrolledModules.map((m) => ({
          id: m.id,
          name: m.name,
          teacherName: m.teacherName,
          attendance: m.attendanceRecorded ? m.attendance : null,
          avgGrade: m.marksRecorded ? m.avgGrade : null,
        })),
        assessments: (student.assessmentsSummary || []).map((a) => ({
          id: a.id, title: a.title, date: a.date, score: a.score, maxMarks: a.maxMarks, percentage: a.percentage,
        })),
      },
    });
  });

  router.post("/parent-portal/messages", guard, (req, res) => {
    const { studentId, type, message, absenceDate } = req.body || {};
    const child = req.children.find((c) => c.id === studentId);
    if (!child) return res.status(403).json({ success: false, message: "This student is not linked to your account." });
    const text = String(message || "").trim();
    if (!text || text.length > 1000 || !Object.hasOwn(MESSAGE_TYPES, String(type))) {
      return res.status(400).json({ success: false, message: "Please choose a message type and write up to 1000 characters." });
    }
    if (type === "absence" && !/^\d{4}-\d{2}-\d{2}$/.test(String(absenceDate || ""))) {
      return res.status(400).json({ success: false, message: "Please choose the date of the absence." });
    }
    const label = type === "absence" ? `${MESSAGE_TYPES.absence} (${absenceDate})` : MESSAGE_TYPES[type];
    const entry = {
      id: `fb-${Date.now()}`,
      author: req.parent.name,
      type,
      studentId: child.id,
      message: `${label} - ${child.name}: ${text}`,
      date: new Date().toISOString().slice(0, 10),
    };
    // Store it on the record linked to this child, which is the one the class teacher sees.
    const record = req.parentRecords.find((p) => p.id === child.parentId || p.studentId === child.id) || req.parent;
    if (!Array.isArray(record.feedback)) record.feedback = [];
    record.feedback.unshift(entry);
    record.engagementStatus = "Responsive";
    writeDb(req.db);
    emitChange(req, "parent_change", { id: record.id });
    res.status(201).json({ success: true, message: "Message sent to the school.", entry });
  });

  router.put("/parent-portal/preferences", guard, (req, res) => {
    const { preferredLanguage, smsConsent } = req.body || {};
    for (const record of req.parentRecords) {
      if (["EN", "RW"].includes(preferredLanguage)) record.preferredLanguage = preferredLanguage;
      if (typeof smsConsent === "boolean") record.smsConsent = smsConsent;
    }
    writeDb(req.db);
    emitChange(req, "parent_change", { id: req.parent.id });
    res.status(200).json({ success: true, message: "Preferences saved." });
  });

  // Staff: create the parent's login, or reset its password if it already exists.
  router.post("/parents/:id/account", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res) => {
    const db = readDb();
    const parent = (db.parents || []).find((p) => p.id === req.params.id);
    if (!parent) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
    const phone = phonesOf(parent)[0];
    if (!phone) {
      return res.status(400).json({ success: false, message: "Add a valid Rwandan mobile number for this parent first." });
    }
    // One login per phone: a parent of several learners keeps a single account.
    let account =
      db.users.find((u) => u.role === "PARENT" && u.phone === phone) ||
      db.users.find((u) => u.role === "PARENT" && u.parentId === parent.id);
    const password = generatePassword();
    const existed = Boolean(account);
    if (!account) {
      account = {
        id: `user-p-${Date.now()}`,
        email: "",
        role: "PARENT",
        campus: "Nyagatare",
        department: null,
        permissions: ["VIEW_OWN_CHILDREN"],
        status: "active",
        parentId: parent.id,
        created_at: new Date().toISOString(),
      };
      db.users.push(account);
    }
    account.name = parent.name;
    account.phone = phone;
    account.password_hash = await bcrypt.hash(password, 10);
    account.is_first_login = true;
    appendAuditLog(db, {
      user: req.user.name,
      role: req.user.role,
      action: `${existed ? "Reset" : "Created"} parent portal login for ${parent.name}`,
      category: "SECURITY",
      ipAddress: req.ip,
    });
    writeDb(db);
    res.status(existed ? 200 : 201).json({ success: true, login: phone, temporaryPassword: password });
  });
}
