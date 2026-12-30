import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";
import { protect, authorize, setRequestGate } from "../middleware/auth.js";
import { enrollmentLimiter, loginLimiter } from "../middleware/rateLimit.js";
import { calculateStudentRisk } from "../services/riskAnalysisService.js";
import { isAiConfigured } from "../services/aiService.js";
import { isEmailConfigured, sendParentIssueEmail } from "../services/emailService.js";
import { isSmsConfigured, normalizePhone, sendSms } from "../services/smsService.js";
import { createNotificationWorker, isQuietTime, trimNotificationLogs } from "../services/notificationQueue.js";
import { generatePin, getSecret, hashPin, pinMatches } from "../utils/secret.js";
import { createFileStore } from "../services/documentStore.js";
import { currentTerm, isInTerm, sortedTerms, termLabel, termOf, validateTerm } from "../utils/terms.js";
import { allStudents, decisionThisYear, levelInTerm, moveStudents, nextClasses, studentsInClass, undoMove } from "../utils/promotion.js";
import { supportOutlook } from "../utils/support.js";
import { registerParentPortal } from "./localParentPortal.js";
import { cleanSettings, DEFAULT_SYSTEM_SETTINGS } from "./settingsRoutes.js";
import {
  ACCESS_ALL_CLASSES, cleanMatrix, cleanUserPermissions, DEFAULT_ROLES_MATRIX, effectivePermissions,
  PERMISSION_CATALOG, permissionsForRole, upgradeSavedData,
} from "../utils/permissions.js";

// Swapped for the PostgreSQL store by server.js when DATABASE_URL is set.
let store = createFileStore(path.join(process.cwd(), ".local-db.json"));
export const useStore = (nextStore) => {
  store = nextStore;
};
const SERVER_BOOT_TIME = Date.now();
const DEFAULT_CONTACT_INFO = {
  address: "G.S NYAGATARE, Nyagatare II Village, Nyagatare Cell, Nyagatare Sector, Nyagatare District, Eastern Province, Rwanda",
  phone: "+250 788 100 100",
  email: "",
  website: "",
  officeHours: "School Office Hours: Mon – Fri • 07:30 – 17:00 CAT",
};

const settingsOf = (db) => ({ ...DEFAULT_SYSTEM_SETTINGS, ...(db.systemSettings || {}) });

/** Average of the recorded values, or null when nothing is recorded (never 0). */
const averageOf = (list, digits = 1) =>
  list.length ? Number((list.reduce((sum, v) => sum + Number(v || 0), 0) / list.length).toFixed(digits)) : null;
const averageAttendance = (students, digits) =>
  averageOf(students.filter((s) => s.attendanceRecorded !== false).map((s) => s.attendance), digits);
const averageMarks = (students, digits) =>
  averageOf(students.filter((s) => s.marksRecorded !== false).map((s) => s.avgGrade), digits);
const attendanceText = (s, missing = "not recorded yet") => (s.attendanceRecorded === false ? missing : `${s.attendance}%`);
const marksText = (s, missing = "not recorded yet") => (s.marksRecorded === false ? missing : `${s.avgGrade}%`);

/** A class with its teacher, size and averages. */
const moduleSummary = (db, m) => {
  const enrolledStudents = db.students.filter((s) => isEnrolledIn(db, s, m.id)).map((s) => studentInModule(db, s, m));
  const assignedTeacher = db.users.find((u) => u.id === (m.teacherId || m.createdBy));
  return {
    ...m,
    teacherId: assignedTeacher?.id || m.teacherId || m.createdBy || null,
    teacherName: assignedTeacher?.name || m.teacherName || "Unassigned",
    enrolled: enrolledStudents.length,
    avgAttendance: averageAttendance(enrolledStudents),
    avgGrade: averageMarks(enrolledStudents),
    atRisk: enrolledStudents.filter((s) => s.riskLevel === "High").length,
  };
};

/** Route guard: the person's role and account must both allow this. */
const can = (key) => (req, res, next) => {
  const db = readDb();
  if (effectivePermissions(db, db.users.find((u) => u.id === req.user.id)).includes(key)) return next();
  const label = PERMISSION_CATALOG.find((p) => p.key === key)?.label || key;
  return res.status(403).json({ success: false, message: `The System Administrator has turned this off for you: ${label}.` });
};
const mayMessageParents = (db, req) =>
  effectivePermissions(db, db.users.find((u) => u.id === req.user.id)).includes("TRIGGER_PARENT_SMS");

const MAINTENANCE_MESSAGE = "The system is closed for maintenance. Please try again later.";
const closedToPublic = (_req, res, next) =>
  settingsOf(readDb()).maintenanceMode ? res.status(503).json({ success: false, message: MAINTENANCE_MESSAGE, code: "MAINTENANCE" }) : next();
const isClosedFor = (db, role) => settingsOf(db).maintenanceMode && !["SUPER_ADMIN", "CAMPUS_ADMIN"].includes(role);

/** The account details the website needs, never the password. */
const sessionUser = (db, user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  campus: user.campus,
  department: user.department,
  phone: user.phone || "",
  avatar: user.avatar_url || null,
  bio: user.bio || "",
  qualification: user.qualification || "",
  status: user.status || "active",
  permissions: effectivePermissions(db, user),
  isFirstLogin: Boolean(user.is_first_login) && settingsOf(db).requireFirstLoginReset,
  createdAt: user.created_at || null,
  sessionMinutes: settingsOf(db).sessionTimeoutMinutes,
  minPasswordLength: settingsOf(db).minPasswordLength,
});

/** Phone numbers in log text keep only their last three digits when the setting is on. */
const logsForDisplay = (db, logs) =>
  settingsOf(db).maskParentPhones
    ? logs.map((l) => ({
        ...l,
        action: String(l.action || "").replace(/(?:\+?250|0)[\s-]?7[\d\s-]{7,10}\d/g, (m) => `*** *** ${m.replace(/\D/g, "").slice(-3)}`),
      }))
    : logs;

function hasExtraAccess(db, reqUser) {
  if (!reqUser) return false;
  if (reqUser.role !== "TEACHER") return true;
  const fullUser = db.users.find((u) => u.id === reqUser.id);
  const perms = fullUser?.permissions || [];
  return perms.includes(ACCESS_ALL_CLASSES);
}

function getAssignedModuleIds(db, reqUser) {
  if (!reqUser || reqUser.role !== "TEACHER") return db.modules.map((m) => m.id);
  return db.modules
    .filter((m) => m.teacherId === reqUser.id || m.createdBy === reqUser.id)
    .map((m) => m.id);
}

function canTeacherAccessModule(db, reqUser, moduleId) {
  if (hasExtraAccess(db, reqUser)) return true;
  return getAssignedModuleIds(db, reqUser).includes(moduleId);
}

function canTeacherAccessStudent(db, reqUser, studentId) {
  if (hasExtraAccess(db, reqUser)) return true;
  const assignedMods = getAssignedModuleIds(db, reqUser);
  const stu = db.students.find((s) => s.id === studentId);
  if (!stu) return false;
  if (assignedMods.includes(stu.moduleId)) return true;
  return db.enrollments.some((e) => e.studentId === studentId && assignedMods.includes(e.moduleId));
}

function appendAuditLog(db, { user = "System", role = "SYSTEM", action, category = "SYSTEM", severity = "info", ipAddress = "127.0.0.1" }) {
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    user,
    role: String(role || "SYSTEM").replace("_", " "),
    rawRole: String(role || "SYSTEM").toUpperCase(),
    action,
    category,
    severity,
    ipAddress,
    time: new Date().toLocaleString(),
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 250) {
    db.auditLogs = db.auditLogs.slice(0, 250);
  }
}

function collectParentContacts(student = {}, parentRecord = null) {
  const splitValues = (val, splitter) =>
    String(val || "")
      .split(splitter)
      .map((item) => item.trim())
      .filter(Boolean);

  const phones = Array.from(
    new Set(
      [
        student?.fatherPhone,
        student?.motherPhone,
        student?.parentPhone,
        ...(Array.isArray(student?.parentPhones) ? student.parentPhones : []),
        parentRecord?.fatherPhone,
        parentRecord?.motherPhone,
        parentRecord?.phone,
        ...(Array.isArray(parentRecord?.phones) ? parentRecord.phones : []),
      ].flatMap((p) => splitValues(p, /[/,;]/))
    )
  );
  const emails = Array.from(
    new Set(
      [
        student?.fatherEmail,
        student?.motherEmail,
        student?.parentEmail,
        ...(Array.isArray(student?.parentEmails) ? student.parentEmails : []),
        parentRecord?.fatherEmail,
        parentRecord?.motherEmail,
        parentRecord?.email,
        ...(Array.isArray(parentRecord?.emails) ? parentRecord.emails : []),
      ]
        .flatMap((e) => splitValues(e, /[,;]/))
        .map((e) => e.toLowerCase())
        .filter((e) => e.includes("@"))
    )
  );
  return { phones, emails };
}

// Kinyarwanda SMS texts. Keep them short: long messages are billed as several SMS.
const RW_SMS = {
  contact: (name) => `G.S NYAGATARE: Turabasaba kuvugana n'ishuri ku bijyanye n'umwana wanyu ${name}.`,
  absence: (name, date) =>
    `G.S NYAGATARE: Turabamenyesha ko umwana wanyu ${name} atageze ku ishuri ku wa ${date}. Mwatumenyesha impamvu.`,
  summons: (name, date, days) =>
    `G.S NYAGATARE: Umwana wanyu ${name} yasibye ku wa ${date} (iminsi ${days} muri iki gihembwe). Turabasaba kuza ku ishuri gusobanura impamvu.`,
  attendance: (name, className, rate, limit) =>
    `G.S NYAGATARE: Umwana wanyu ${name} afite ubwitabire bwa ${rate}% muri ${className}, buri munsi ya ${limit}% ishuri risaba. Turabasaba kuvugana n'ishuri.`,
  marks: (name, className, rate) =>
    `G.S NYAGATARE: Umwana wanyu ${name} afite amanota ${rate}% muri ${className}. Turabasaba kumukurikirana no kuvugana n'umwarimu.`,
  progress: (stu) =>
    `G.S NYAGATARE: Umwana wanyu ${stu.name}: ubwitabire ${attendanceText(stu, "ntiburandikwa")}, amanota ${marksText(stu, "ntarandikwa")}. Turabasaba kuvugana n'umwarimu cyangwa ishuri.`,
};

const progressText = (stu) =>
  `G.S NYAGATARE: Your child ${stu.name}: attendance ${attendanceText(stu)}, marks ${marksText(stu)}. Please contact the teacher or the school.`;

// These were published in the source code, so nobody may use them again.
const PUBLIC_PASSWORDS = ["Admin@123", "Teach@123"];
const passwordProblem = (db, password) => {
  const min = settingsOf(db).minPasswordLength;
  if (String(password || "").length < min) return `The password must be at least ${min} characters.`;
  if (PUBLIC_PASSWORDS.includes(String(password))) return "This password is public. Please choose another one.";
  return null;
};

/** Explains a phone or email that could never receive a message, or returns null. Only changed values are checked. */
const contactProblem = (input = {}, current = {}) => {
  const changed = (keys) => keys.filter((k) => input[k] && input[k] !== current[k]).map((k) => String(input[k]));
  const badPhone = changed(["phone", "fatherPhone", "motherPhone", "parentPhone"])
    .flatMap((v) => v.split(/[/,;]/)).map((v) => v.trim()).find((v) => v && !normalizePhone(v));
  if (badPhone) return `"${badPhone}" is not a Rwandan mobile number. Use for example 0788123456.`;
  const badEmail = changed(["email", "fatherEmail", "motherEmail", "parentEmail"])
    .flatMap((v) => v.split(/[,;]/)).map((v) => v.trim()).find((v) => v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
  return badEmail ? `"${badEmail}" is not an email address.` : null;
};

/** A removed teacher leaves their classes without a teacher, ready for the next one. */
const releaseClasses = (db, teacherId) => {
  for (const m of db.modules) {
    if (m.teacherId !== teacherId && m.createdBy !== teacherId) continue;
    if (m.teacherId === teacherId || !m.teacherId) {
      m.teacherId = null;
      m.teacherName = "Unassigned";
    }
    if (m.createdBy === teacherId) m.createdBy = null;
  }
};

let notificationWorker = null;

/**
 * Queue SMS/email to a student's parents. Nothing is sent here: the background
 * worker delivers after the request has saved, and holds SMS during quiet hours.
 * Every message carries Kinyarwanda and English. Text typed by staff in English only
 * gets a Kinyarwanda line asking the parent to contact the school.
 * Pass alertKey + repeatAfterDays to avoid repeating the same alert on every save.
 */
async function dispatchParentIssueAlerts(
  db,
  {
    student,
    parentRecord = null,
    subject,
    subjectRw = "Ubutumwa bw'ishuri",
    message,
    messageRw = null,
    details = "",
    alertKey = null,
    repeatAfterDays = 7,
    absenceDate = null,
    actorName = "School Staff",
    actorRole = "TEACHER",
    ipAddress = "127.0.0.1",
  }
) {
  const nothing = { phones: [], emails: [], smsDispatched: false, emailDispatched: false };
  const cfg = settingsOf(db);
  const linkedParent =
    parentRecord ||
    (db.parents || []).find((p) => p.id === student?.parentId || (student?.id && p.studentId === student.id)) ||
    null;
  if (!Array.isArray(db.notificationLogs)) db.notificationLogs = [];

  if (alertKey) {
    const since = Date.now() - repeatAfterDays * 24 * 60 * 60 * 1000;
    const repeated = db.notificationLogs.some(
      (l) => l.alertKey === alertKey && l.studentId === student?.id && l.status !== "failed" && Date.parse(l.createdAt) > since
    );
    if (repeated) return { ...nothing, repeated: true };
  }

  const contacts = collectParentContacts(student, linkedParent);
  const phones = Array.from(new Set(contacts.phones.map(normalizePhone).filter(Boolean)));
  const { emails } = contacts;
  const studentName = student?.name || linkedParent?.studentName || "Learner";
  const kinyarwanda = messageRw || RW_SMS.contact(studentName);
  const smsText = `${kinyarwanda}\n${message}`;
  const emailText = [kinyarwanda, message, details].filter(Boolean).join("\n\n");

  const enqueue = (channel, recipients, configured, text) => {
    db.notificationLogs.unshift({
      id: `notif-${channel.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      channel,
      status: configured ? "queued" : "not_configured",
      studentId: student?.id || linkedParent?.studentId || null,
      studentName,
      parentId: linkedParent?.id || null,
      parentName: linkedParent?.name || student?.parentName || "Parent / Guardian",
      recipients,
      subject,
      subjectRw,
      message: text,
      alertKey: configured ? alertKey : null,
      absenceDate: absenceDate || undefined,
      createdAt: new Date().toISOString(),
    });
    appendAuditLog(db, {
      user: actorName,
      role: actorRole,
      action: configured
        ? `Queued ${channel} to parent(s) of ${studentName}: ${subject}`
        : `${channel} to parent(s) of ${studentName} was NOT sent (no ${channel} provider configured): ${subject}`,
      category: "NOTIFICATIONS",
      severity: configured ? "info" : "warning",
      ipAddress,
    });
    return configured;
  };

  const smsAllowed = cfg.smsEnabled !== false && linkedParent?.smsConsent !== false && phones.length > 0;
  const smsDispatched = smsAllowed && enqueue("SMS", phones, isSmsConfigured(), smsText);
  const emailDispatched =
    cfg.emailEnabled !== false && emails.length > 0 && enqueue("EMAIL", emails, isEmailConfigured(), emailText);

  db.notificationLogs = trimNotificationLogs(db.notificationLogs);
  if (smsDispatched || emailDispatched) notificationWorker?.kick();
  return {
    phones: smsDispatched ? phones : [],
    emails: emailDispatched ? emails : [],
    smsDispatched,
    emailDispatched,
  };
}

// ---- Results per subject -------------------------------------------------

const isEnrolledIn = (db, stu, moduleId) =>
  stu.moduleId === moduleId || (db.enrollments || []).some((e) => e.studentId === stu.id && e.moduleId === moduleId);

const passMarkOf = (db) => Number(db.systemSettings?.gpaWarningLimit ?? DEFAULT_SYSTEM_SETTINGS.gpaWarningLimit) || 60;

/** Students of one subject who may need extra support before the term ends, weakest first. */
function supportList(db, moduleId) {
  const mod = db.modules.find((m) => m.id === moduleId);
  if (!mod) return [];
  const term = currentTerm(db);
  const scale = { passMark: passMarkOf(db), maxCat: Number(mod.maxCat || 40), maxExam: Number(mod.maxExam || 60) };
  return db.students
    .filter((s) => isEnrolledIn(db, s, moduleId))
    .map((s) => {
      const outlook = supportOutlook(computeMarks(db, s.id, mod), scale);
      if (!outlook) return null;
      const planned = (db.interventions || []).find(
        (i) => i.studentId === s.id && i.type === EXTRA_SUPPORT && (!i.moduleId || i.moduleId === moduleId) && isInSupportPeriod(term, i.date)
      );
      return { studentId: s.id, name: s.name, regNo: s.regNo, ...outlook, supportPlanned: planned ? { date: planned.date, by: planned.teacherName } : null };
    })
    .filter(Boolean)
    .sort((a, b) => a.level.localeCompare(b.level) || a.avgGrade - b.avgGrade);
}
const EXTRA_SUPPORT = "Extra Support";
// Support is often planned in the holiday after the last lesson, so only the start date counts.
const isInSupportPeriod = (term, date) => !term || String(date || "") >= term.startDate;

/** Recalculate risk from what is really recorded. */
const riskFor = (db, stu, options = {}) =>
  calculateStudentRisk(
    stu.attendanceRecorded === false ? null : Number(stu.attendance || 0),
    stu.marksRecorded === false ? null : Number(stu.avgGrade || 0),
    { disciplineScore: stu.disciplineScore, feesPaidPercent: stu.feesPaidPercent, level: stu.level, passMark: passMarkOf(db), ...options }
  );

/** Attendance for one student in a term (current by default); pass moduleId for one subject, or null for all. */
function computeAttendance(db, studentId, moduleId = null, term = currentTerm(db)) {
  const sessionIds = new Set((db.sessions || []).filter((s) => isInTerm(term, s.date)).map((s) => s.id));
  let weighted = 0;
  let count = 0;
  let absent = 0;
  for (const rec of db.attendanceRecords || []) {
    if ((moduleId && rec.moduleId !== moduleId) || !sessionIds.has(rec.sessionId)) continue;
    const st = rec.attendanceMap?.[studentId];
    if (!st) continue;
    count += 1;
    if (st === "present" || st === "excused") weighted += 1;
    else if (st === "late") weighted += 0.75;
    else if (st === "absent") absent += 1;
  }
  return count ? { attendance: Math.round((weighted / count) * 100), missedDays: absent } : null;
}

/** CAT/exam/total for one student in one subject and term, or null when nothing is recorded. */
function computeMarks(db, studentId, mod, term = currentTerm(db)) {
  const maxCat = Number(mod.maxCat || 40);
  const maxExam = Number(mod.maxExam || 60);
  const form = { earned: 0, max: 0 };
  const exam = { earned: 0, max: 0 };
  const summary = [];
  for (const a of db.assessments || []) {
    if (a.moduleId !== mod.id || !isInTerm(term, a.date)) continue;
    const raw = a.scores?.[studentId];
    if (raw === undefined || raw === null || raw === "") continue;
    const score = Number(raw);
    const max = Number(a.maxMarks || 0);
    if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) continue;
    const bucket = a.type === "final_exam" ? exam : form;
    bucket.earned += score;
    bucket.max += max;
    summary.push({
      id: a.id, moduleId: mod.id, type: a.type, title: a.title, date: a.date,
      score, maxMarks: max, percentage: Math.round((score / max) * 100),
    });
  }
  if (!form.max && !exam.max) return null;
  const cat = form.max ? Number(((form.earned / form.max) * maxCat).toFixed(1)) : 0;
  const examMark = exam.max ? Number(((exam.earned / exam.max) * maxExam).toFixed(1)) : 0;
  let avgGrade;
  if (form.max && exam.max) avgGrade = Math.round(((cat + examMark) / (maxCat + maxExam)) * 100);
  else if (form.max) avgGrade = Math.round((form.earned / form.max) * 100);
  else avgGrade = Math.round((exam.earned / exam.max) * 100);
  return { cat, exam: examMark, avgGrade, summary };
}

/** Marks of each enrolled subject; the overall mark is the mean of the subjects. */
function computeOverallMarks(db, stu) {
  const perModule = db.modules
    .filter((m) => isEnrolledIn(db, stu, m.id))
    .map((m) => ({ moduleId: m.id, marks: computeMarks(db, stu.id, m) }))
    .filter((x) => x.marks);
  if (!perModule.length) return null;
  // CAT/exam show the main subject.
  const main = (perModule.find((x) => x.moduleId === stu.moduleId) || perModule[0]).marks;
  return {
    perModule,
    cat: main.cat,
    exam: main.exam,
    avgGrade: meanGrade(perModule.map((x) => x.marks)),
    summary: perModule.flatMap((x) => x.marks.summary),
  };
}

const meanGrade = (marks) => Math.round(marks.reduce((sum, m) => sum + m.avgGrade, 0) / marks.length);

/** One student's results in one term, from the saved records. */
function resultsInTerm(db, stu, term) {
  const att = computeAttendance(db, stu.id, null, term);
  // Past terms may include classes the student has since left.
  const moduleIds = new Set((db.assessments || []).filter((a) => a.scores?.[stu.id] !== undefined).map((a) => a.moduleId));
  const marks = Array.from(moduleIds)
    .map((id) => computeMarks(db, stu.id, db.modules.find((m) => m.id === id) || { id }, term))
    .filter(Boolean);
  const typed = stu.typedResults?.[term.id];
  return {
    attendance: att?.attendance ?? typed?.attendance ?? null,
    missedDays: att?.missedDays ?? typed?.missedDays ?? null,
    avgGrade: marks.length ? meanGrade(marks) : typed?.avgGrade ?? null,
  };
}

const termHistory = (db, stu) =>
  sortedTerms(db)
    .map((t) => ({ id: t.id, label: termLabel(t), current: t.id === db.currentTermId, level: levelInTerm(stu, t), ...resultsInTerm(db, stu, t) }))
    .filter((r) => r.current || r.attendance !== null || r.avgGrade !== null);

/** Make every student's headline figures describe the current term. No alerts are sent. */
async function recalculateAllStudents(db, previousTerm) {
  for (const stu of db.students) {
    const att = computeAttendance(db, stu.id);
    const marks = computeOverallMarks(db, stu);
    const typedAttendance = !att && stu.attendanceRecorded !== false && !stu.attendanceFromRecords;
    const typedMarks = !marks && stu.marksRecorded !== false && !stu.assessmentsSummary?.length;

    // Figures typed by hand have no dated record, so file them under the term being closed.
    if (previousTerm && previousTerm.id !== db.currentTermId && (typedAttendance || typedMarks)) {
      stu.typedResults = {
        ...stu.typedResults,
        [previousTerm.id]: {
          attendance: typedAttendance ? Number(stu.attendance || 0) : null,
          missedDays: typedAttendance ? Number(stu.missedDays || 0) : null,
          avgGrade: typedMarks ? Number(stu.avgGrade || 0) : null,
        },
      };
    }
    const keepTyped = !previousTerm || previousTerm.id === db.currentTermId;

    if (att || !(keepTyped && typedAttendance)) {
      stu.attendanceRecorded = Boolean(att);
      stu.attendance = att?.attendance ?? 0;
      stu.missedDays = att?.missedDays ?? 0;
    }
    stu.attendanceFromRecords = Boolean(att);
    if (marks || !(keepTyped && typedMarks)) {
      stu.marksRecorded = Boolean(marks);
      stu.cat = marks?.cat ?? 0;
      stu.exam = marks?.exam ?? 0;
      stu.avgGrade = marks?.avgGrade ?? 0;
      stu.assessmentsSummary = marks?.summary ?? [];
    }
    // Skip the AI text here: hundreds of calls would block every other save.
    const r = await riskFor(db, stu, { skipAi: true });
    stu.riskLevel = r.riskLevel;
    stu.confidenceScore = r.confidenceScore;
    stu.aiDescription = r.analysis.description;
    stu.aiRecommendations = r.analysis.recommendations;
  }
}

/** Explains why a save with these dates does not change the current results. */
const outsideTermNote = (db, dates) => {
  const term = currentTerm(db);
  if (!term || dates.every((d) => isInTerm(term, d))) return "";
  return ` Note: some dates are outside ${termLabel(term)}, so they do not count in the current results.`;
};

/** View of a student with one subject's results. Students in a single subject are unchanged. */
function studentInModule(db, stu, mod) {
  const others = (db.modules || []).some((m) => m.id !== mod.id && isEnrolledIn(db, stu, m.id));
  if (!others) return stu;
  const att = computeAttendance(db, stu.id, mod.id);
  const marks = computeMarks(db, stu.id, mod);
  return {
    ...stu,
    attendance: att?.attendance ?? 0,
    missedDays: att?.missedDays ?? 0,
    attendanceRecorded: Boolean(att),
    cat: marks?.cat ?? 0,
    exam: marks?.exam ?? 0,
    avgGrade: marks?.avgGrade ?? 0,
    marksRecorded: Boolean(marks),
  };
}

function signToken(db, user) {
  const { id, name, email, role, campus, department } = user;
  // The website renews the token while someone is working. The extra minutes cover a slow connection.
  return jwt.sign({ id, name, email, role, campus, department }, getSecret(), {
    expiresIn: (settingsOf(db).sessionTimeoutMinutes + 5) * 60,
  });
}

function createInitialDb() {
  // Pre-hashed bcrypt strings matching initDb.js ("Admin@123" and "Teach@123")
  const adminHash = "$2a$10$yS56P/Oe383Hjozu3gKw.OimODnzYt5WYacBXOnE9HIuPYk1TGE22";
  const teacherHash = "$2a$10$VWNMIIKtCILUdkNVUhd91uEmpFGX6Ks3wKlI6bjMF01AJdH02yPqy";

  return {
    users: [
      {
        id: "user-super",
        name: "Super Administrator",
        email: "superadmin@gsnyagatare.rw",
        password_hash: adminHash,
        role: "SUPER_ADMIN",
        campus: "Nyagatare",
        department: null,
        phone: "+250 788 000 001",
        avatar_url: null,
        status: "active",
        permissions: permissionsForRole("SUPER_ADMIN"),
        is_first_login: false,
        created_at: new Date().toISOString(),
      },
      {
        id: "user-admin",
        name: "G.S NYAGATARE Admin",
        email: "admin.nyagatare@gsnyagatare.rw",
        password_hash: adminHash,
        role: "CAMPUS_ADMIN",
        campus: "Nyagatare",
        department: null,
        phone: "+250 788 111 111",
        avatar_url: null,
        status: "active",
        permissions: permissionsForRole("CAMPUS_ADMIN"),
        is_first_login: false,
        created_at: new Date().toISOString(),
      },
      {
        id: "user-alice",
        name: "Alice Uwase",
        email: "alice.uwase@gsnyagatare.rw",
        password_hash: adminHash,
        role: "CAMPUS_ADMIN",
        campus: "Nyagatare",
        department: null,
        phone: "+250 788 111 112",
        avatar_url: null,
        status: "active",
        permissions: permissionsForRole("CAMPUS_ADMIN"),
        is_first_login: false,
        created_at: new Date().toISOString(),
      },
      {
        id: "user-teacher",
        name: "Patrick Mugisha",
        email: "teacher@gsnyagatare.rw",
        password_hash: teacherHash,
        role: "TEACHER",
        campus: "Nyagatare",
        department: "Mathematics & Sciences",
        phone: "+250 788 444 444",
        avatar_url: null,
        status: "active",
        permissions: permissionsForRole("TEACHER"),
        is_first_login: false,
        created_at: new Date().toISOString(),
      },
      {
        id: "user-teacher-2",
        name: "Sandrine Ingabire",
        email: "sandrine.ingabire@gsnyagatare.rw",
        password_hash: teacherHash,
        role: "TEACHER",
        campus: "Nyagatare",
        department: "Languages & Humanities",
        phone: "+250 788 444 555",
        avatar_url: null,
        status: "active",
        permissions: permissionsForRole("TEACHER"),
        is_first_login: false,
        created_at: new Date().toISOString(),
      },
    ],
    campuses: [
      {
        id: "c1",
        name: "G.S NYAGATARE Main School",
        code: "GSN-NYA",
        location: "Nyagatare District, Eastern Province, Rwanda",
        phone: "+250 788 100 100",
        email: "nyagatare@gsnyagatare.rw",
        website: "https://gsnyagatare.rw",
        description: "Main school campus of G.S NYAGATARE in Nyagatare District.",
        status: "active",
        admin_id: "user-admin",
        established: "2013-01-15",
      },
    ],
    departments: [
      { id: "dept-1", name: "Mathematics & Sciences", code: "SCI", head: "Patrick Mugisha", campus: "Nyagatare" },
      { id: "dept-2", name: "Languages & Humanities", code: "HUM", head: "Sandrine Ingabire", campus: "Nyagatare" },
      { id: "dept-3", name: "Primary Section", code: "PRI", head: "Alice Uwase", campus: "Nyagatare" },
    ],
    modules: [
      {
        id: "m1",
        code: "MAT-101",
        name: "Mathematics",
        department: "Mathematics & Sciences",
        semester: "Term 2 2026",
        maxCat: 40,
        maxExam: 60,
        level: "Senior 1",
        teacherId: "user-teacher",
        teacherName: "Patrick Mugisha",
        createdBy: "user-teacher",
      },
      {
        id: "m2",
        code: "ENG-101",
        name: "English & Communication",
        department: "Languages & Humanities",
        semester: "Term 2 2026",
        maxCat: 40,
        maxExam: 60,
        level: "Senior 1",
        teacherId: "user-teacher-2",
        teacherName: "Sandrine Ingabire",
        createdBy: "user-teacher-2",
      },
    ],
    students: [
      {
        id: "stu-1",
        name: "David Mugisha",
        email: "david.mugisha@student.gsnyagatare.rw",
        department: "Mathematics & Sciences",
        attendance: 72,
        avgGrade: 52,
        riskLevel: "High",
        confidenceScore: 78,
        moduleId: "m1",
        cat: 18,
        exam: 34,
        discipline: "Fair",
        level: "Senior 1",
        regNo: "GSN-2026-001",
        campus: "Nyagatare",
        disciplineScore: 72,
        feesPaidPercent: 60,
        aiDescription: "Attendance (72%) and recent assessment marks (52%) indicate priority support review.",
        aiRecommendations: ["Contact parent/guardian via SMS", "Schedule tutoring check-in"],
        parentId: "par-1",
        parentName: "Jeanne Mukamana",
        parentPhone: "+250 788 550 101",
        missedDays: 5,
        createdAt: new Date().toISOString(),
      },
      {
        id: "stu-2",
        name: "Chantal Umutoni",
        email: "chantal.umutoni@student.gsnyagatare.rw",
        department: "Languages & Humanities",
        attendance: 84,
        avgGrade: 64,
        riskLevel: "Medium",
        confidenceScore: 48,
        moduleId: "m2",
        cat: 26,
        exam: 38,
        discipline: "Good",
        level: "Senior 1",
        regNo: "GSN-2026-002",
        campus: "Nyagatare",
        disciplineScore: 84,
        feesPaidPercent: 80,
        aiDescription: "Slight attendance dip (84%); proactive parent check-in advised.",
        aiRecommendations: ["Monitor attendance over next 2 weeks", "Encourage classroom participation"],
        parentId: "par-2",
        parentName: "Jean Bosco Habimana",
        parentPhone: "+250 788 550 202",
        missedDays: 2,
        createdAt: new Date().toISOString(),
      },
      {
        id: "stu-3",
        name: "Clarisse Umuhoza",
        email: "clarisse@student.gsnyagatare.rw",
        department: "Mathematics & Sciences",
        attendance: 96,
        avgGrade: 85,
        riskLevel: "Low",
        confidenceScore: 14,
        moduleId: "m1",
        cat: 35,
        exam: 50,
        discipline: "Excellent",
        level: "Senior 1",
        regNo: "GSN-2026-003",
        campus: "Nyagatare",
        disciplineScore: 95,
        feesPaidPercent: 100,
        aiDescription: "Consistent attendance and strong academic performance.",
        aiRecommendations: ["Maintain study routine"],
        parentId: "par-3",
        parentName: "Esperance Nyirahabimana",
        parentPhone: "+250 788 550 303",
        missedDays: 0,
        createdAt: new Date().toISOString(),
      },
    ],
    parents: [
      {
        id: "par-1",
        name: "Jeanne Mukamana",
        phone: "+250 788 550 101",
        email: "jeanne.mukamana@parent.gsnyagatare.rw",
        relationship: "Mother",
        residence: "Nyagatare Sector, Barija Cell",
        preferredLanguage: "RW",
        studentId: "stu-1",
        studentName: "David Mugisha",
        engagementStatus: "Responsive",
        smsSentCount: 3,
        lastContacted: new Date().toISOString().slice(0, 10),
        feedback: [
          {
            id: "fb-1",
            message: "Thank you teacher, David had malaria this week and is returning to class tomorrow.",
            date: new Date().toISOString().slice(0, 10),
          },
        ],
      },
      {
        id: "par-2",
        name: "Jean Bosco Habimana",
        phone: "+250 788 550 202",
        email: "bosco.habimana@parent.gsnyagatare.rw",
        relationship: "Father",
        residence: "Nyagatare Sector, Rutaraka Cell",
        preferredLanguage: "EN_RW",
        studentId: "stu-2",
        studentName: "Chantal Umutoni",
        engagementStatus: "Contacted",
        smsSentCount: 1,
        lastContacted: new Date().toISOString().slice(0, 10),
        feedback: [],
      },
      {
        id: "par-3",
        name: "Esperance Nyirahabimana",
        phone: "+250 788 550 303",
        email: "esperance@parent.gsnyagatare.rw",
        relationship: "Guardian",
        residence: "Karangazi Sector",
        preferredLanguage: "RW",
        studentId: "stu-3",
        studentName: "Clarisse Umuhoza",
        engagementStatus: "Responsive",
        smsSentCount: 1,
        lastContacted: new Date().toISOString().slice(0, 10),
        feedback: [
          {
            id: "fb-2",
            message: "We appreciate the regular SMS progress updates.",
            date: new Date().toISOString().slice(0, 10),
          },
        ],
      },
    ],
    enrollments: [
      { studentId: "stu-1", moduleId: "m1" },
      { studentId: "stu-2", moduleId: "m2" },
      { studentId: "stu-3", moduleId: "m1" },
    ],
    interventions: [
      {
        id: "int-1",
        studentId: "stu-1",
        studentName: "David Mugisha",
        type: "Parent SMS & Counseling Referral",
        note: "Sent bilingual SMS follow-up to parent regarding recent absences.",
        teacherName: "Patrick Mugisha",
        status: "Scheduled",
        date: new Date().toISOString().slice(0, 10),
      },
    ],
    announcements: [
      {
        id: "ann-1",
        title: "Term 2 Parent-Teacher Support Meetings",
        message: "Parents and guardians in Nyagatare District are invited to review learner progress on Friday at 14:00.",
        sender: "School Administrator (Head Teacher)",
        campus: "All",
        status: "approved",
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      },
      {
        id: "ann-2",
        title: "Mathematics Remedial Clinic for Senior 1",
        message: "Extra afternoon revision sessions for Senior 1 learners every Wednesday at 15:30 in Room 2.",
        sender: "Patrick Mugisha",
        campus: "Nyagatare",
        status: "pending",
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      },
    ],
    sessions: [
      { id: "sess-1", moduleId: "m1", name: "Week 1 Morning Roll Call", date: new Date().toISOString().slice(0, 10) },
    ],
    attendanceRecords: [],
    assessments: [],
    retentionMonthlyTrend: [],
    systemSettings: { ...DEFAULT_SYSTEM_SETTINGS },
    rolesMatrix: DEFAULT_ROLES_MATRIX,
    auditLogs: [
      {
        id: "log-init-1",
        user: "Super Administrator",
        role: "SUPER ADMIN",
        rawRole: "SUPER_ADMIN",
        action: "System initialized with G.S NYAGATARE governance & SMS gateway configuration",
        category: "SYSTEM",
        severity: "info",
        ipAddress: "127.0.0.1",
        time: new Date().toLocaleString(),
        createdAt: new Date().toISOString(),
      },
      {
        id: "log-init-2",
        user: "Super Administrator",
        role: "SUPER ADMIN",
        rawRole: "SUPER_ADMIN",
        action: "Verified RBAC policy matrix for System Admin, School Admin, and Teacher roles",
        category: "SECURITY",
        severity: "info",
        ipAddress: "127.0.0.1",
        time: new Date().toLocaleString(),
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

function generateNextRegNo(students = []) {
  const year = new Date().getFullYear();
  const used = new Set(students.map((s) => String(s.regNo || "").trim().toLowerCase()));
  let seq = students.length + 1;
  while (used.has(`gsn-${year}-${String(seq).padStart(3, "0")}`)) {
    seq += 1;
  }
  return `GSN-${year}-${String(seq).padStart(3, "0")}`;
}

function enrichStudentDetail(db, student) {
  const enrolledModuleIds = Array.from(
    new Set([
      ...(student.moduleId ? [student.moduleId] : []),
      ...(db.enrollments || []).filter((e) => e.studentId === student.id).map((e) => e.moduleId),
    ])
  );

  const enrichedModules = (db.modules || []).map((m) => {
    const t = (db.users || []).find((u) => u.id === (m.teacherId || m.createdBy));
    return {
      ...m,
      teacherId: t?.id || m.teacherId || m.createdBy || null,
      teacherName: t?.name || m.teacherName || "Unassigned",
      maxCat: Number(m.maxCat || 40),
      maxExam: Number(m.maxExam || 60),
    };
  });

  const enrolledModules = enrichedModules
    .filter((m) => enrolledModuleIds.includes(m.id))
    .map((m) => {
      const own = studentInModule(db, student, m);
      return {
        ...m,
        attendance: Number(own.attendance || 0),
        attendanceRecorded: own.attendanceRecorded !== false,
        avgGrade: Number(own.avgGrade || 0),
        marksRecorded: own.marksRecorded !== false,
        riskLevel: student.riskLevel || "Low",
      };
    });

  const primaryMod =
    enrichedModules.find((m) => m.id === student.moduleId) || enrolledModules[0] || null;

  const linkedParent =
    (db.parents || []).find((p) => p.id === student.parentId || p.studentId === student.id) || null;

  const interventions = [...(db.interventions || [])]
    .filter((i) => i.studentId === student.id)
    .sort((a, b) => String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || "")));

  const term = currentTerm(db);
  const allAttendanceEntries = (db.attendanceRecords || [])
    .filter((rec) => rec.attendanceMap && Object.prototype.hasOwnProperty.call(rec.attendanceMap, student.id))
    .map((rec) => {
      const sess = (db.sessions || []).find((x) => x.id === rec.sessionId);
      const mod = enrichedModules.find((m) => m.id === rec.moduleId);
      return {
        id: rec.id,
        sessionId: rec.sessionId,
        date: sess?.date || (rec.updatedAt ? String(rec.updatedAt).slice(0, 10) : ""),
        sessionName: sess?.name || "Class Roll Call",
        moduleId: rec.moduleId,
        moduleCode: mod?.code || "",
        moduleName: mod?.name || "Subject",
        status: rec.attendanceMap[student.id],
      };
    })
    .filter((entry) => isInTerm(term, entry.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  const attendanceSummary = allAttendanceEntries.reduce(
    (acc, entry) => {
      const st = String(entry.status || "").toLowerCase();
      acc.totalSessions += 1;
      if (st === "present") acc.present += 1;
      else if (st === "absent") acc.absent += 1;
      else if (st === "late") acc.late += 1;
      else if (st === "excused") acc.excused += 1;
      return acc;
    },
    { totalSessions: 0, present: 0, absent: 0, late: 0, excused: 0 }
  );

  const recentAttendance = allAttendanceEntries.slice(-10).reverse();

  return {
    student: {
      ...student,
      courseCode: primaryMod?.code || student.courseCode || "",
      courseName: primaryMod?.name || student.courseName || "",
      teacherId: primaryMod?.teacherId || student.teacherId || null,
      teacherName: primaryMod?.teacherName || student.teacherName || "Unassigned",
      maxCat: primaryMod?.maxCat ?? 40,
      maxExam: primaryMod?.maxExam ?? 60,
      parentName: student.parentName || linkedParent?.name || null,
      parentPhone: student.parentPhone || linkedParent?.phone || null,
      parentEmail: student.parentEmail || linkedParent?.email || null,
      fatherName: student.fatherName || linkedParent?.fatherName || "",
      fatherPhone: student.fatherPhone || linkedParent?.fatherPhone || "",
      fatherEmail: student.fatherEmail || linkedParent?.fatherEmail || "",
      motherName: student.motherName || linkedParent?.motherName || "",
      motherPhone: student.motherPhone || linkedParent?.motherPhone || "",
      motherEmail: student.motherEmail || linkedParent?.motherEmail || "",
      enrolledModuleIds,
      enrolledModules,
      interventions,
      recentAttendance,
      attendanceSummary,
      currentTerm: term ? termLabel(term) : null,
      termHistory: termHistory(db, student),
    },
    modules: enrichedModules,
    enrolledModuleIds,
  };
}

// The enrollment portal is public and keyed on guessable IDs, so it must never
// return contacts, marks, attendance, risk data or staff notes.
function buildStudentEnrollmentPayload(db, student) {
  const detail = enrichStudentDetail(db, student);
  const publicModule = (m) => ({
    id: m.id,
    code: m.code,
    name: m.name,
    department: m.department,
    level: m.level,
    teacherName: m.teacherName,
  });
  return {
    student: {
      id: student.id,
      name: student.name,
      regNo: student.regNo,
      level: student.level,
      department: student.department,
      campus: student.campus,
      enrolledModules: detail.student.enrolledModules.map(publicModule),
    },
    modules: detail.modules.map(publicModule),
    enrolledModuleIds: detail.enrolledModuleIds,
  };
}

function withoutPasswordHash({ password_hash: _ph, ...user }) {
  return user;
}

// Copies only the listed keys, so request bodies cannot set internal fields.
function assignAllowed(target, body, allowedKeys) {
  for (const key of allowedKeys) {
    if (body?.[key] !== undefined) target[key] = body[key];
  }
}

function readDb() {
  const text = store.read();
  if (text) {
    // A damaged file must stop the request, not be replaced with demo data.
    const parsed = JSON.parse(text);
    let changed = false;
    if (upgradeSavedData(parsed)) {
      // Drop settings that never did anything.
      parsed.systemSettings = { ...DEFAULT_SYSTEM_SETTINGS, ...cleanSettings(parsed.systemSettings) };
      changed = true;
    }
    if (!Array.isArray(parsed.auditLogs)) {
      parsed.auditLogs = createInitialDb().auditLogs;
      changed = true;
    }
    if (!Array.isArray(parsed.parents)) {
      parsed.parents = createInitialDb().parents;
      changed = true;
    }
    if (!parsed.contactInfo || typeof parsed.contactInfo !== "object") {
      parsed.contactInfo = { ...DEFAULT_CONTACT_INFO };
      changed = true;
    }
    if (!Array.isArray(parsed.contactMessages)) {
      parsed.contactMessages = [];
      changed = true;
    } else {
      parsed.contactMessages.forEach((m) => {
        if (!m.status) {
          m.status = "Unread";
          changed = true;
        }
      });
    }
    if (Array.isArray(parsed.announcements)) {
      parsed.announcements.forEach((a) => {
        if (!a.status) {
          a.status = "approved";
          changed = true;
        }
      });
    }
    if (Array.isArray(parsed.users)) {
      parsed.users.forEach((u) => {
        if (!u.status) {
          u.status = "active";
          changed = true;
        }
        if (!Array.isArray(u.permissions) && u.role !== "PARENT") {
          u.permissions = permissionsForRole(u.role);
          changed = true;
        }
      });
    }
    if (Array.isArray(parsed.students)) {
      parsed.students.forEach((s, idx) => {
        if (!s.id) {
          s.id = `stu-${Date.now()}-${idx + 1}`;
          changed = true;
        }
        if (!s.regNo || !String(s.regNo).trim()) {
          s.regNo = generateNextRegNo(allStudents(parsed));
          changed = true;
        }
      });
    }
    if (!Array.isArray(parsed.assessments)) {
      parsed.assessments = [];
      changed = true;
    }
    if (changed) writeDb(parsed);
    return parsed;
  }
  const initial = createInitialDb();
  writeDb(initial);
  return initial;
}

const teacherDashboardCache = new Map();
const adminDashboardCache = new Map();
const superAdminDashboardCache = new Map();
const publicStatsCache = new Map();
const modulesListCache = new Map();
const studentsListCache = new Map();
const attendanceListCache = new Map();
const parentsListCache = new Map();
const announcementsListCache = new Map();
const TEACHER_CACHE_TTL_MS = 15000;

function clearListCaches() {
  teacherDashboardCache.clear();
  adminDashboardCache.clear();
  superAdminDashboardCache.clear();
  publicStatsCache.clear();
  modulesListCache.clear();
  studentsListCache.clear();
  attendanceListCache.clear();
  parentsListCache.clear();
  announcementsListCache.clear();
}

function writeDb(db) {
  clearListCaches();
  store.write(JSON.stringify(db, null, 2));
}

function emitChange(req, type, payload = {}) {
  teacherDashboardCache.clear();
  adminDashboardCache.clear();
  superAdminDashboardCache.clear();
  publicStatsCache.clear();
  modulesListCache.clear();
  studentsListCache.clear();
  attendanceListCache.clear();
  parentsListCache.clear();
  announcementsListCache.clear();
  const io = req.app?.get("io");
  if (io) io.emit("db_change", { type, ...payload });
}

/** An empty parent record for a student; the caller fills in the contacts. */
const newParentRecord = (student, name) => ({
  id: `par-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  name: name || "Parent / Guardian", phone: "", email: "", relationship: "Parent", residence: "Nyagatare Sector",
  smsConsent: true, studentId: student.id, studentName: student.name,
  engagementStatus: "Registered", smsSentCount: 0, lastContacted: null, feedback: [],
});

/** Current account for a token, used by the auth middleware in JSON mode. */
export const findLocalUser = (id) => readDb().users.find((u) => u.id === id) || null;

// Handlers read the whole file, may await, then write it back. Running writers one
// at a time stops two simultaneous saves from silently discarding each other.
let writeChain = Promise.resolve();
const acquireWriteLock = () => {
  let release;
  const previous = writeChain;
  writeChain = new Promise((resolve) => { release = resolve; });
  return previous.then(() => release);
};

const saveChanges = async () => {
  try {
    await store.flush();
  } catch (error) {
    clearListCaches();
    throw error;
  }
};

const refreshStore = async (options) => {
  if (await store.refresh(options)) clearListCaches();
};

const updateDb = async (fn) => {
  const release = await acquireWriteLock();
  try {
    for (let attempt = 1; ; attempt += 1) {
      const db = readDb();
      const result = fn(db);
      const changed = Array.isArray(result) ? result.length > 0 : Boolean(result);
      if (!changed) return result;
      writeDb(db);
      try {
        await saveChanges();
        return result;
      } catch (error) {
        // Another server copy saved first: fn runs again on the fresh data.
        if (error.code !== "STALE" || attempt === 3) throw error;
      }
    }
  } finally {
    release();
  }
};

export function createLocalFallbackRouter({ io = null } = {}) {
  const router = express.Router();

  router.use(async (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      // If the check fails, the copy in memory is still good enough to read.
      await refreshStore().catch((error) => console.error("[STORAGE] Refresh failed:", error.message));
      return next();
    }

    const release = await acquireWriteLock();
    res.once("finish", release);
    // A handler may still be working after the visitor leaves; only a stuck one is cut off.
    res.once("close", () => setTimeout(release, 60_000).unref());

    const unavailable = (error) => {
      console.error("[STORAGE] Save failed:", error.message);
      res.status(503);
      return { success: false, message: "Your change could not be saved. Please try again." };
    };
    const send = res.json.bind(res);
    // Report success only after the data is really stored.
    res.json = (body) => {
      saveChanges()
        .then(() => body, unavailable)
        .then(send)
        .finally(release);
      return res;
    };

    try {
      await refreshStore({ force: true });
    } catch (error) {
      send(unavailable(error));
      return release();
    }
    next();
  });

  setRequestGate((req) =>
    isClosedFor(readDb(), req.user.role) ? { status: 503, message: MAINTENANCE_MESSAGE, code: "MAINTENANCE" } : null
  );

  notificationWorker = createNotificationWorker({
    update: updateDb,
    getConfig: (db) => (settingsOf(db)),
    onChange: () => io?.emit("db_change", { type: "parent_change" }),
  });
  notificationWorker.start();

  registerParentPortal(router, { readDb, writeDb, emitChange, appendAuditLog, enrichStudentDetail });

  // AUTH
  router.post("/auth/login", loginLimiter, async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Please provide both email and password." });
    }
    const db = readDb();
    const login = String(email).trim().toLowerCase();
    const loginPhone = normalizePhone(login);
    const user = db.users.find(
      (u) => (u.email && u.email.toLowerCase() === login) || (loginPhone && u.role === "PARENT" && u.phone === loginPhone)
    );
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      appendAuditLog(db, {
        user: email,
        role: "GUEST",
        action: `Failed sign-in attempt for ${email}`,
        category: "SECURITY",
        severity: "warning",
        ipAddress: req.ip || "127.0.0.1",
      });
      writeDb(db);
      return res.status(401).json({ success: false, message: "Invalid email or password credentials." });
    }
    if ((user.status || "active").toLowerCase() !== "active") {
      appendAuditLog(db, {
        user: user.name,
        role: user.role,
        action: `Blocked login for deactivated account (${user.email})`,
        category: "SECURITY",
        severity: "warning",
        ipAddress: req.ip || "127.0.0.1",
      });
      writeDb(db);
      return res.status(403).json({
        success: false,
        message: "Account deactivated. Please contact the System Administrator.",
      });
    }
    if (isClosedFor(db, user.role)) {
      return res.status(503).json({ success: false, message: MAINTENANCE_MESSAGE, code: "MAINTENANCE" });
    }
    appendAuditLog(db, {
      user: user.name,
      role: user.role,
      action: `Signed in to G.S NYAGATARE portal`,
      category: "AUTH",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: signToken(db, user),
      user: sessionUser(db, user),
    });
  });

  // Keeps a person signed in while they are working.
  router.post("/auth/refresh", protect, (req, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.user.id);
    return res.status(200).json({ success: true, token: signToken(db, user), user: sessionUser(db, user) });
  });

  router.post("/auth/logout", protect, (req, res) => {
    const db = readDb();
    appendAuditLog(db, {
      user: req.user?.name || req.user?.email || "Staff Member",
      role: req.user?.role || "STAFF",
      action: "Signed out of G.S NYAGATARE portal",
      category: "AUTH",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    return res.status(200).json({ success: true, message: "Signed out successfully." });
  });

  router.get("/auth/me", protect, (req, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User profile not found." });
    return res.status(200).json({
      success: true,
      user: sessionUser(db, user),
    });
  });

  router.put("/auth/profile", protect, (req, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    const { name, email, phone, department, campus, bio, qualification, avatar, removeAvatar } =
      req.body || {};

    if (name !== undefined && !String(name).trim()) {
      return res.status(400).json({ success: false, message: "Full name cannot be empty." });
    }
    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes("@")) {
        return res.status(400).json({ success: false, message: "Please provide a valid email address." });
      }
      const duplicate = db.users.some(
        (u) => u.id !== user.id && String(u.email || "").trim().toLowerCase() === cleanEmail
      );
      if (duplicate) {
        return res.status(400).json({ success: false, message: "That email address is already used by another account." });
      }
      user.email = cleanEmail;
    }

    if (name !== undefined) {
      user.name = String(name).trim();
      (db.modules || []).forEach((m) => {
        if (m.teacherId === user.id || m.createdBy === user.id) {
          m.teacherName = user.name;
        }
      });
    }
    if (phone !== undefined) user.phone = String(phone).trim();
    if (department !== undefined) user.department = department ? String(department).trim() : null;
    if (campus !== undefined && String(campus).trim()) user.campus = String(campus).trim();
    if (bio !== undefined) user.bio = String(bio).trim();
    if (qualification !== undefined) user.qualification = String(qualification).trim();
    if (removeAvatar) {
      user.avatar_url = null;
    } else if (avatar !== undefined) {
      if (String(avatar).length > 1_400_000) {
        return res.status(400).json({ success: false, message: "The photo is too large. Please use one under 1 MB." });
      }
      user.avatar_url = avatar;
    }

    appendAuditLog(db, {
      user: user.name,
      role: user.role,
      action: `Updated personal profile details (${user.email})`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "user_change", { id: user.id });
    if (name !== undefined) {
      emitChange(req, "module_change", { teacherId: user.id });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: sessionUser(db, user),
    });
  });

  router.put("/auth/change-password", protect, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    const db = readDb();
    if (passwordProblem(db, newPassword)) return res.status(400).json({ success: false, message: passwordProblem(db, newPassword) });
    const user = db.users.find((u) => u.id === req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    const isMatch = await bcrypt.compare(String(currentPassword || ""), user.password_hash || "");
    if (!isMatch) {
      return res.status(400).json({ success: false, message: "Current password is incorrect." });
    }

    user.password_hash = await bcrypt.hash(String(newPassword), 10);
    user.is_first_login = false;
    appendAuditLog(db, {
      user: user.name,
      role: user.role,
      action: "Changed account password",
      category: "SECURITY",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "user_change", { id: user.id });
    return res.status(200).json({ success: true, message: "Password updated successfully." });
  });

  // ANALYTICS (Public Landing Stats + Role Dashboards)
  router.get("/analytics/public-stats", (_req, res) => {
    const cached = publicStatsCache.get("public");
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }
    const db = readDb();
    const students = db.students || [];
    const teachers = (db.users || []).filter((u) => u.role === "TEACHER");
    const parents = db.parents || [];
    const modules = db.modules || [];
    const recordedAttStudents = students.filter((s) => s.attendanceRecorded !== false);
    const attendanceRate = averageAttendance(students);

    const payload = {
      success: true,
      cached: false,
      stats: {
        totalStudents: students.length,
        totalTeachers: teachers.length,
        totalParents: parents.length,
        totalClasses: modules.length,
        attendanceRate,
        recordedAttendanceStudents: recordedAttStudents.length,
        recordedSessionsCount: (db.sessions || []).length,
      },
    };
    publicStatsCache.set("public", { ts: Date.now(), payload });
    return res.status(200).json(payload);
  });

  router.get("/analytics/superadmin-dashboard", protect, (req, res) => {
    const attPeriod = String(req.query.period || "term");
    const cacheKey = `superadmin:${attPeriod}`;
    const cached = superAdminDashboardCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    const students = db.students || [];
    const users = db.users || [];
    const modules = db.modules || [];
    const high = students.filter((s) => s.riskLevel === "High").length;
    const med = students.filter((s) => s.riskLevel === "Medium").length;
    const low = students.filter((s) => s.riskLevel === "Low").length;
    const totalStudents = students.length;
    const atRiskStudents = high + med;
    const atRiskPct = totalStudents ? Math.round((atRiskStudents / totalStudents) * 100) : 0;

    const avgGrade = averageMarks(students);
    const activeUsers = users.filter((u) => (u.status || "active") === "active").length;
    const deactivatedUsers = users.filter((u) => (u.status || "active") !== "active").length;
    const schoolAdminsCount = users.filter((u) => u.role === "CAMPUS_ADMIN").length;
    const teachersCount = users.filter((u) => u.role === "TEACHER").length;
    const sysAdminsCount = users.filter((u) => u.role === "SUPER_ADMIN").length;
    const cfg = settingsOf(db);
    const attendanceLimit = Number(cfg.attendanceLimit || 80);

    // Real Attendance Trend (Present % vs Absent %) from saved sessions + attendanceRecords
    const now = Date.now();
    const daysWindow = attPeriod === "month" ? 30 : attPeriod === "lastTerm" ? 120 : 365;
    const cutoff = now - daysWindow * 24 * 60 * 60 * 1000;
    const thisTerm = currentTerm(db);
    const chosenTerm =
      attPeriod === "lastTerm" ? sortedTerms(db).filter((t) => t.startDate < thisTerm?.startDate).pop() : thisTerm;
    const inPeriod = (x) => {
      if (attPeriod === "month" || !thisTerm) return !x.ts || x.ts >= cutoff;
      return Boolean(chosenTerm) && isInTerm(chosenTerm, x.label);
    };
    const sessionBars = (db.attendanceRecords || [])
      .map((rec, idx) => {
        const sess = (db.sessions || []).find((x) => x.id === rec.sessionId);
        const dateStr = sess?.date || (rec.updatedAt ? String(rec.updatedAt).slice(0, 10) : "");
        const ts = dateStr ? Date.parse(dateStr) || Date.parse(rec.updatedAt || "") || 0 : 0;
        const vals = Object.values(rec.attendanceMap || {});
        if (vals.length === 0) return null;
        const presentCount = vals.filter((v) => v === "present" || v === "excused" || v === "late").length;
        const absentCount = vals.filter((v) => v === "absent").length;
        const presentRate = Math.round((presentCount / vals.length) * 100);
        const absentRate = Math.round((absentCount / vals.length) * 100);
        return {
          label: dateStr || `Session ${idx + 1}`,
          ts,
          present: presentRate,
          absent: absentRate,
        };
      })
      .filter((x) => x && inPeriod(x))
      .sort((a, b) => a.ts - b.ts);

    const attendanceBars = sessionBars;

    // Recently Recorded Absences strictly from real attendanceRecords or low-attendance students
    const recordedAbsences = [];
    (db.attendanceRecords || []).forEach((rec) => {
      const sess = (db.sessions || []).find((x) => x.id === rec.sessionId);
      const mod = modules.find((m) => m.id === rec.moduleId);
      const dateStr = sess?.date || (rec.updatedAt ? String(rec.updatedAt).slice(0, 10) : "");
      Object.entries(rec.attendanceMap || {}).forEach(([studentId, status]) => {
        if (status === "absent" || status === "late") {
          const stu = students.find((s) => s.id === studentId);
          if (stu) {
            recordedAbsences.push({
              id: `${rec.sessionId || rec.moduleId}-${studentId}`,
              studentId: stu.id,
              studentName: stu.name,
              className: mod ? `${mod.level || ""} • ${mod.code}`.trim() : stu.level || "—",
              date: dateStr,
              status: status === "absent" ? "Absent" : "Late",
            });
          }
        }
      });
    });

    const lowAttFallbackAbsences =
      recordedAbsences.length > 0
        ? recordedAbsences.slice(0, 6)
        : students
            .filter(
              (s) =>
                (s.attendanceRecorded !== false && Number(s.attendance || 0) < attendanceLimit) ||
                Number(s.missedDays || 0) > 0
            )
            .sort((a, b) => Number(a.attendance || 0) - Number(b.attendance || 0))
            .slice(0, 6)
            .map((s) => {
              const mod = modules.find((m) => m.id === s.moduleId);
              return {
                id: `att-${s.id}`,
                studentId: s.id,
                studentName: s.name,
                className: mod ? `${mod.level || ""} • ${mod.code}`.trim() : s.level || "—",
                date: s.createdAt ? String(s.createdAt).slice(0, 10) : "",
                status:
                  s.attendanceRecorded !== false && Number(s.attendance || 0) < attendanceLimit
                    ? "Low Att."
                    : "Missed",
              };
            });

    // Real monthly summary derived strictly from actual user & student createdAt dates
    const monthBuckets = new Map();
    const toMonthKey = (iso) => {
      const d = iso ? new Date(iso) : new Date();
      if (Number.isNaN(d.getTime())) return null;
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    };
    const toMonthLabel = (key) => {
      const [y, m] = key.split("-");
      return new Date(Date.UTC(Number(y), Number(m) - 1, 1)).toLocaleDateString("en-US", {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      });
    };
    users.forEach((u) => {
      const k = toMonthKey(u.created_at || u.createdAt) || toMonthKey(new Date().toISOString());
      if (!monthBuckets.has(k)) monthBuckets.set(k, { users: 0, students: 0 });
      monthBuckets.get(k).users += 1;
    });
    students.forEach((s) => {
      const k = toMonthKey(s.createdAt) || toMonthKey(new Date().toISOString());
      if (!monthBuckets.has(k)) monthBuckets.set(k, { users: 0, students: 0 });
      monthBuckets.get(k).students += 1;
    });
    const sortedKeys = Array.from(monthBuckets.keys()).sort();
    let cumUsers = 0;
    let cumStudents = 0;
    const systemOverview = sortedKeys.map((k) => {
      const b = monthBuckets.get(k);
      cumUsers += b.users;
      cumStudents += b.students;
      return {
        month: toMonthLabel(k),
        users: cumUsers,
        students: cumStudents,
      };
    });

    const payload = {
      success: true,
      cached: false,
      stats: {
        totalCampuses: (db.campuses || []).length,
        totalAdmins: schoolAdminsCount,
        schoolAdminsCount,
        teachersCount,
        sysAdminsCount,
        totalTeachers: teachersCount,
        totalUsers: users.length,
        activeUsers,
        deactivatedUsers,
        totalStudents,
        totalClasses: modules.length,
        atRiskStudents,
        atRiskPct,
        highRiskStudents: high,
        mediumRiskStudents: med,
        studentsWithData: students.filter((s) => s.attendanceRecorded !== false || s.marksRecorded !== false).length,
        risksCheckedAt: db.risksCheckedAt || null,
        passMark: passMarkOf(db),
        aiReady: isAiConfigured(),
        totalModules: modules.length,
        totalAuditEvents: (db.auditLogs || []).length,
        securityWarnings: (db.auditLogs || []).filter((l) => l.severity === "warning").length,
        systemUptimeSeconds: Math.floor((Date.now() - SERVER_BOOT_TIME) / 1000),
        databaseMode: store.kind === "postgres" ? "PostgreSQL database" : "Local file",
        smsGatewayStatus: !isSmsConfigured() ? "Not configured" : cfg.smsEnabled ? "Connected" : "Disabled",
        emailGatewayStatus: !isEmailConfigured() ? "Not configured" : cfg.emailEnabled ? "Connected" : "Disabled",
        securityStatus: cfg.maintenanceMode ? "Maintenance" : "Protected",
      },
      riskByCampus: (db.campuses || []).map((c) => ({
        campus: c.name,
        code: c.code,
        total: totalStudents,
        atRisk: atRiskStudents,
      })),
      riskDistribution: [
        { name: "Low Risk", value: low, color: "#08439E" },
        { name: "Medium Risk", value: med, color: "#059669" },
        { name: "High Risk", value: high, color: "#E2E8F0" },
      ],
      systemOverview,
      attendanceBars,
      recentAbsences: lowAttFallbackAbsences,
      campusAvgMarks: (db.campuses || []).map((c) => ({ campus: c.name, code: c.code, avg: avgGrade })),
      recentActivity: logsForDisplay(db, (db.auditLogs || []).slice(0, 15)),
      enrollmentTrend: systemOverview.map((m) => ({
        month: m.month,
        students: m.students,
      })),
    };

    superAdminDashboardCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json(payload);
  });

  router.get("/analytics/dashboard", protect, (req, res) => {
    const period = req.query.period === "month" ? "month" : "term";
    const cacheKey = `admin:${period}`;
    const cached = adminDashboardCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    const students = db.students || [];
    const teachers = (db.users || []).filter((u) => u.role === "TEACHER");
    const parents = db.parents || [];
    const modules = db.modules || [];
    const cfg = settingsOf(db);
    const attendanceLimit = Number(cfg.attendanceLimit || 80);
    const gpaWarningLimit = Number(cfg.gpaWarningLimit || 60);

    const total = students.length;
    const avgAtt = averageAttendance(students);
    const avgGrd = averageMarks(students);

    const highRiskCount = students.filter((s) => s.riskLevel === "High").length;
    const mediumRiskCount = students.filter((s) => s.riskLevel === "Medium").length;
    const lowRiskCount = students.filter((s) => s.riskLevel === "Low").length;
    const atRiskCount = highRiskCount + mediumRiskCount;

    const responsiveParents = parents.filter(
      (p) => p.engagementStatus === "Responsive" || (p.feedback || []).length > 0
    ).length;
    const smsSentTotal = parents.reduce((sum, p) => sum + Number(p.smsSentCount || 0), 0);
    const repeatedAbsencesCount = students.filter(
      (s) => s.attendanceRecorded !== false && Number(s.attendance || 0) < attendanceLimit
    ).length;

    // Real Attendance Trend from saved attendanceRecords + sessions
    const now = Date.now();
    const monthCutoff = now - 30 * 24 * 60 * 60 * 1000;
    const rawAttendancePoints = (db.attendanceRecords || [])
      .map((rec) => {
        const sess = (db.sessions || []).find((x) => x.id === rec.sessionId);
        const dateStr = sess?.date || (rec.updatedAt ? String(rec.updatedAt).slice(0, 10) : "");
        const ts = dateStr ? Date.parse(dateStr) || Date.parse(rec.updatedAt || "") || 0 : 0;
        const statuses = Object.values(rec.attendanceMap || {});
        if (statuses.length === 0) return null;
        let weighted = 0;
        statuses.forEach((st) => {
          if (st === "present" || st === "excused") weighted += 1;
          else if (st === "late") weighted += 0.75;
        });
        return {
          label: sess?.name ? `${dateStr || ""}` : dateStr || "Roll Call",
          sessionName: sess?.name || "Session",
          date: dateStr,
          ts,
          attendanceRate: Math.round((weighted / statuses.length) * 100),
          targetRate: attendanceLimit,
        };
      })
      .filter((p) => p && (period === "term" ? isInTerm(currentTerm(db), p.date) : !p.ts || p.ts >= monthCutoff))
      .sort((a, b) => a.ts - b.ts);

    const attendanceTrend = rawAttendancePoints.map((p, idx) => ({
      label: p.date || `S${idx + 1}`,
      attendanceRate: p.attendanceRate,
      targetRate: p.targetRate,
      sessionName: p.sessionName,
    }));

    // Real Academic Performance by class level (or module)
    const levelMap = new Map();
    students.forEach((s) => {
      const lvl = s.level || "Unassigned";
      if (!levelMap.has(lvl)) {
        levelMap.set(lvl, { label: lvl, totalGrade: 0, graded: 0, totalAtt: 0, attended: 0, count: 0 });
      }
      const entry = levelMap.get(lvl);
      if (s.marksRecorded !== false) {
        entry.totalGrade += Number(s.avgGrade || 0);
        entry.graded += 1;
      }
      if (s.attendanceRecorded !== false) {
        entry.totalAtt += Number(s.attendance || 0);
        entry.attended += 1;
      }
      entry.count += 1;
    });

    const performanceByLevel = Array.from(levelMap.values()).map((e) => ({
      label: e.label,
      avgGrade: e.graded ? Math.round(e.totalGrade / e.graded) : null,
      avgAttendance: e.attended ? Math.round(e.totalAtt / e.attended) : null,
      students: e.count,
    }));

    const performanceByModule = modules.map((m) => {
      const modStudents = students.filter(
        (s) => s.moduleId === m.id || (Array.isArray(s.enrolledModuleIds) && s.enrolledModuleIds.includes(m.id))
      );
      return {
        label: m.code,
        fullName: m.name,
        avgGrade: averageMarks(modStudents, 0),
        avgAttendance: averageAttendance(modStudents, 0),
        students: modStudents.length,
      };
    });

    // Recent Activities strictly from real interventions & auditLogs
    const recentActivities = [
      ...(db.interventions || []).slice(0, 5).map((inv) => ({
        id: inv.id,
        date: inv.date || "",
        text: `${inv.type} recorded for ${inv.studentName} (${inv.status})`,
        category: "intervention",
      })),
      ...(db.auditLogs || [])
        .filter((l) => l.category !== "AUTH")
        .slice(0, 6)
        .map((log) => ({
          id: log.id,
          date: log.createdAt ? String(log.createdAt).slice(0, 10) : log.time || "",
          text: log.action,
          category: String(log.category || "system").toLowerCase(),
        })),
    ].slice(0, 7);

    const riskPriority = { High: 0, Medium: 1, Low: 2 };
    const recentAttentionStudents = [...students]
      .sort((a, b) => {
        const rp = (riskPriority[a.riskLevel] ?? 2) - (riskPriority[b.riskLevel] ?? 2);
        if (rp !== 0) return rp;
        return Number(a.attendance || 0) - Number(b.attendance || 0);
      })
      .slice(0, 6)
      .map((s) => {
        const mod = modules.find((m) => m.id === s.moduleId);
        return {
          id: s.id,
          regNo: s.regNo || s.id,
          name: s.name,
          classLabel: mod ? `${mod.level || ""} • ${mod.code}`.trim() : s.level || "—",
          attendance: s.attendanceRecorded === false ? null : Number(s.attendance || 0),
          avgGrade: s.marksRecorded === false ? null : Number(s.avgGrade || 0),
          riskLevel: s.riskLevel || "Low",
          warningReviewed: Boolean(s.warningReviewed),
          reason:
            s.attendanceRecorded !== false && Number(s.attendance || 0) < attendanceLimit
              ? `Attendance at ${s.attendance}%`
              : s.marksRecorded !== false && Number(s.avgGrade || 0) < gpaWarningLimit
                ? `Average marks at ${s.avgGrade}%`
                : s.aiDescription || "On Track",
        };
      });

    const payload = {
      success: true,
      cached: false,
      data: {
        summary: {
          totalStudents: total,
          totalTeachers: teachers.length,
          totalParents: parents.length,
          classesCount: modules.length,
          averageAttendance: avgAtt,
          averageGrade: avgGrd,
          atRiskCount,
          highRiskCount,
          mediumRiskCount,
          lowRiskCount,
          activeInterventions: (db.interventions || []).length,
          repeatedAbsencesCount,
          thresholds: {
            attendanceLimit,
            gpaWarningLimit,
            repeatedAbsenceDays: Number(cfg.repeatedAbsenceDays || 3),
          },
          parentEngagement: {
            totalParents: parents.length,
            smsSentTotal,
            responsiveParents,
            engagementRate: parents.length ? Math.round((responsiveParents / parents.length) * 100) : null,
          },
        },
        riskDistribution: [
          { name: "High Risk", value: highRiskCount, color: "#08439E" },
          { name: "Medium Risk", value: mediumRiskCount, color: "#059669" },
          { name: "Low Risk", value: lowRiskCount, color: "#CBD5E1" },
        ],
        attendanceTrend,
        performanceByLevel,
        performanceByModule,
        departmentBreakdown: (db.departments || []).map((d) => {
          const ds = students.filter((s) => s.department === d.name);
          return {
            department: d.name,
            total: ds.length,
            highRisk: ds.filter((s) => s.riskLevel === "High").length,
            avgAttendance: averageAttendance(ds),
            avgGrade: averageMarks(ds),
          };
        }),
        retentionMonthlyTrend: db.retentionMonthlyTrend,
        recentAttentionStudents,
        recentActivities,
        recentRiskIncidents: students
          .filter((s) => s.riskLevel !== "Low")
          .map((s) => ({
            id: s.id,
            studentName: s.name,
            reason:
              s.attendanceRecorded !== false && Number(s.attendance || 0) < attendanceLimit
                ? `Attendance at ${s.attendance}%`
                : `Average grade at ${s.avgGrade}%`,
            risk: s.riskLevel,
            date: (s.createdAt || "").slice(0, 10),
          })),
      },
    };

    adminDashboardCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json(payload);
  });

  router.get("/analytics/teacher-dashboard", protect, (req, res) => {
    const period = req.query.period === "term" ? "term" : "month";
    const cacheKey = `${req.user?.id || "anon"}:${period}`;
    const cached = teacherDashboardCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    const cfg = settingsOf(db);
    const attendanceLimit = Number(cfg.attendanceLimit || 80);
    const gpaWarningLimit = Number(cfg.gpaWarningLimit || 60);

    const assignedIds = getAssignedModuleIds(db, req.user);
    const teacherModules = db.modules.filter((m) => assignedIds.includes(m.id));
    const teacherStudents = db.students.filter((s) => canTeacherAccessStudent(db, req.user, s.id));

    const studentsCount = teacherStudents.length;
    const avgAttendance = averageAttendance(teacherStudents);

    // Real Attendance Overview series from actual saved attendance registers + sessions
    const now = Date.now();
    const monthCutoff = now - 30 * 24 * 60 * 60 * 1000;
    const relevantRecords = (db.attendanceRecords || [])
      .filter((r) => assignedIds.includes(r.moduleId))
      .map((rec) => {
        const sess = (db.sessions || []).find((x) => x.id === rec.sessionId);
        const dateStr = sess?.date || (rec.updatedAt ? String(rec.updatedAt).slice(0, 10) : "");
        const ts = dateStr ? Date.parse(dateStr) || Date.parse(rec.updatedAt || "") || 0 : 0;
        const map = rec.attendanceMap || {};
        const statuses = Object.values(map);
        let pct = null;
        if (statuses.length > 0) {
          let weighted = 0;
          statuses.forEach((st) => {
            if (st === "present" || st === "excused") weighted += 1;
            else if (st === "late") weighted += 0.75;
          });
          pct = Math.round((weighted / statuses.length) * 100);
        }
        return {
          moduleId: rec.moduleId,
          sessionId: rec.sessionId,
          label: sess?.name ? `${dateStr} (${sess.name})` : dateStr || "Roll Call",
          shortLabel: dateStr || sess?.name || "Session",
          date: dateStr,
          ts,
          pct,
        };
      })
      .filter((r) => r.pct !== null && (period === "term" ? isInTerm(currentTerm(db), r.date) : !r.ts || r.ts >= monthCutoff))
      .sort((a, b) => a.ts - b.ts);

    const chartClasses = teacherModules.slice(0, 3).map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      level: m.level || "Senior 1",
    }));

    const seriesMap = new Map();
    relevantRecords.forEach((r) => {
      const key = `${r.date || r.shortLabel}`;
      if (!seriesMap.has(key)) {
        seriesMap.set(key, { label: r.shortLabel, date: r.date });
      }
      seriesMap.get(key)[r.moduleId] = r.pct;
    });
    const attendanceSeries = Array.from(seriesMap.values());

    // Today's live register check
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayRecords = relevantRecords.filter((r) => r.date === todayStr);
    const todayAttendance = todayRecords.length
      ? Number(
        (todayRecords.reduce((acc, r) => acc + Number(r.pct || 0), 0) / todayRecords.length).toFixed(1)
      )
      : avgAttendance;

    const getReason = (s) => {
      if (Number(s.missedDays || 0) >= Number(cfg.repeatedAbsenceDays || 3)) {
        return `Repeated absences (${s.missedDays} days)`;
      }
      if (s.attendanceRecorded !== false && Number(s.attendance || 0) < attendanceLimit) {
        return `Attendance ${s.attendance}%`;
      }
      if (s.marksRecorded !== false && Number(s.avgGrade || 0) < gpaWarningLimit) {
        return `Low performance (${s.avgGrade}%)`;
      }
      return `Attendance ${attendanceText(s)} • Marks ${marksText(s)}`;
    };

    const flaggedStudents = teacherStudents
      .filter(
        (s) =>
          s.riskLevel === "High" ||
          s.riskLevel === "Medium" ||
          (s.attendanceRecorded !== false && Number(s.attendance || 0) < attendanceLimit) ||
          (s.marksRecorded !== false && Number(s.avgGrade || 0) < gpaWarningLimit)
      )
      .sort((a, b) => {
        const order = { High: 0, Medium: 1, Low: 2 };
        return (order[a.riskLevel] ?? 2) - (order[b.riskLevel] ?? 2);
      })
      .map((s) => {
        const mod = db.modules.find((m) => m.id === s.moduleId);
        return {
          id: s.id,
          name: s.name,
          regNo: s.regNo,
          level: s.level || "Senior 1",
          courseCode: mod?.code || "",
          riskLevel: s.riskLevel || "Medium",
          attendance: s.attendanceRecorded === false ? null : Number(s.attendance || 0),
          avgGrade: s.marksRecorded === false ? null : Number(s.avgGrade || 0),
          missedDays: Number(s.missedDays || 0),
          reason: getReason(s),
          warningReviewed: Boolean(s.warningReviewed),
          warningReviewedAt: s.warningReviewedAt || null,
          parentName: s.parentName || null,
        };
      });

    const studentPerformance = teacherStudents.map((s) => {
      const mod = db.modules.find((m) => m.id === s.moduleId);
      const avg = Number(s.avgGrade || 0);
      let status = "Needs Support";
      if (s.marksRecorded === false) status = s.riskLevel === "Low" ? "On Track" : "Needs Support";
      else if (avg >= 75 && s.riskLevel === "Low") status = "Good";
      else if (avg >= gpaWarningLimit && s.riskLevel !== "High") status = "On Track";
      return {
        id: s.id,
        name: s.name,
        regNo: s.regNo,
        level: s.level || "Senior 1",
        courseCode: mod?.code || "",
        attendance: s.attendanceRecorded === false ? null : Number(s.attendance || 0),
        avgGrade: s.marksRecorded === false ? null : avg,
        riskLevel: s.riskLevel || "Low",
        status,
      };
    });

    const recentAnnouncements = (db.announcements || [])
      .filter((a) => !a.status || a.status === "approved")
      .slice(0, 5)
      .map((a) => ({
        id: a.id,
        title: a.title,
        message: a.message || a.content || "",
        sender: a.sender || a.authorName || "Administration",
        date: a.date || (a.createdAt ? String(a.createdAt).slice(0, 10) : ""),
        createdAt: a.createdAt || null,
      }));

    const payload = {
      success: true,
      cached: false,
      generatedAt: new Date().toISOString(),
      period,
      summary: {
        myClassesCount: teacherModules.length,
        totalStudentsCount: studentsCount,
        todayAttendance,
        avgAttendance,
        recordedTodaySessions: todayRecords.length,
        totalRecordedSessions: relevantRecords.length,
        atRiskCount: flaggedStudents.length,
        attendanceLimit,
        gpaWarningLimit,
      },
      chartClasses,
      attendanceSeries,
      earlyWarnings: flaggedStudents,
      studentPerformance,
      recentAnnouncements,
    };

    teacherDashboardCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json(payload);
  });

  // CAMPUSES
  router.get("/campuses", protect, (_req, res) => {
    const db = readDb();
    return res.status(200).json({ success: true, count: db.campuses.length, campuses: db.campuses });
  });
  router.get("/campuses/:id", protect, (req, res) => {
    const db = readDb();
    const campus = db.campuses.find((c) => c.id === req.params.id);
    if (!campus) return res.status(404).json({ success: false, message: "Campus not found." });
    return res.status(200).json({ success: true, campus });
  });
  router.post("/campuses", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const campus = { id: `c-${Date.now()}`, ...req.body, status: req.body.status || "active" };
    db.campuses.push(campus);
    writeDb(db);
    emitChange(req, "campus_change", { id: campus.id });
    return res.status(201).json({ success: true, campus });
  });
  router.put("/campuses/:id", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const campus = db.campuses.find((c) => c.id === req.params.id);
    if (!campus) return res.status(404).json({ success: false, message: "Campus not found." });
    Object.assign(campus, req.body);
    writeDb(db);
    return res.status(200).json({ success: true, campus });
  });
  router.delete("/campuses/:id", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    db.campuses = db.campuses.filter((c) => c.id !== req.params.id);
    writeDb(db);
    return res.status(200).json({ success: true, message: "Campus removed." });
  });

  // USERS & ACCESS CONTROL
  router.get("/users", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const role = req.query.role ? String(req.query.role).toUpperCase() : null;
    const users = db.users
      .filter((u) => !role || role === "ALL" || u.role === role)
      .map(({ password_hash: _ph, ...u }) => ({
        ...u,
        status: u.status || "active",
        permissions: u.permissions || [],
        isFirstLogin: u.is_first_login,
        createdAt: u.created_at?.slice(0, 10),
      }));
    return res.status(200).json({ success: true, count: users.length, users });
  });
  router.post("/users", protect, authorize("SUPER_ADMIN"), async (req, res) => {
    const db = readDb();
    const { name, email, password, role, campus, department, phone, status, permissions } = req.body || {};
    if (!name || !email) {
      return res.status(400).json({ success: false, message: "Name and email are required." });
    }
    if (passwordProblem(db, password)) return res.status(400).json({ success: false, message: passwordProblem(db, password) });
    if (db.users.some((u) => u.email.toLowerCase() === String(email).trim().toLowerCase())) {
      return res.status(400).json({ success: false, message: "An account with this email already exists." });
    }
    const normalizedRole = String(role || "CAMPUS_ADMIN").toUpperCase();
    const hash = await bcrypt.hash(String(password), 10);
    const user = {
      id: `user-${Date.now()}`,
      name,
      email: String(email).trim().toLowerCase(),
      password_hash: hash,
      role: normalizedRole,
      campus: campus || "Nyagatare",
      department: department || (normalizedRole === "TEACHER" ? "Mathematics & Sciences" : null),
      phone: phone || "+250 788 000 000",
      status: status || "active",
      permissions: Array.isArray(permissions) ? cleanUserPermissions(normalizedRole, permissions) : permissionsForRole(normalizedRole),
      is_first_login: true,
      created_at: new Date().toISOString(),
    };
    db.users.unshift(user);
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: `Created ${normalizedRole.replace("_", " ")} account for ${user.name} (${user.email})`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "user_change", { id: user.id });
    const { password_hash: _ph, ...safe } = user;
    return res.status(201).json({ success: true, user: safe });
  });
  router.put("/users/:id", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    const { name, email, phone, campus, department, role, status, permissions } = req.body || {};
    if (email && db.users.some((u) => u.id !== user.id && u.email.toLowerCase() === String(email).trim().toLowerCase())) {
      return res.status(400).json({ success: false, message: "Another user already uses that email." });
    }
    const oldRole = user.role;
    if (name !== undefined) user.name = name;
    if (email !== undefined) user.email = String(email).trim().toLowerCase();
    if (phone !== undefined) user.phone = phone;
    if (campus !== undefined) user.campus = campus;
    if (department !== undefined) user.department = department;
    if (role !== undefined) user.role = String(role).toUpperCase();
    if (status !== undefined) user.status = status;
    if (Array.isArray(permissions)) user.permissions = cleanUserPermissions(user.role, permissions);
    else if (role !== undefined && user.role !== oldRole) user.permissions = permissionsForRole(user.role);
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: `Updated account & permissions for ${user.name} (${user.role})`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "user_change", { id: user.id });
    const { password_hash: _ph, ...safe } = user;
    return res.status(200).json({ success: true, user: safe });
  });
  router.patch("/users/:id/status", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (req.user?.id === user.id) {
      return res.status(400).json({ success: false, message: "You cannot deactivate your own System Administrator account." });
    }
    const nextStatus = req.body?.status === "inactive" ? "inactive" : "active";
    user.status = nextStatus;
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: `${nextStatus === "active" ? "Activated" : "Deactivated"} account for ${user.name} (${user.email})`,
      category: "SECURITY",
      severity: nextStatus === "active" ? "info" : "warning",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "user_change", { id: user.id });
    const { password_hash: _ph, ...safe } = user;
    return res.status(200).json({ success: true, message: `Account ${nextStatus}.`, user: safe });
  });
  router.delete("/users/:id", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ success: false, message: "User not found." });
    if (req.user?.id === target.id) {
      return res.status(400).json({ success: false, message: "You cannot delete your own System Administrator account." });
    }
    db.users = db.users.filter((u) => u.id !== req.params.id);
    releaseClasses(db, target.id);
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: `Deleted user account for ${target.name} (${target.email})`,
      category: "USER_MANAGEMENT",
      severity: "warning",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "user_change", { id: target.id });
    return res.status(200).json({ success: true, message: "User removed." });
  });
  router.post("/users/:id/reset-password", protect, authorize("SUPER_ADMIN"), async (req, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (passwordProblem(db, req.body?.password)) return res.status(400).json({ success: false, message: passwordProblem(db, req.body?.password) });
    user.password_hash = await bcrypt.hash(String(req.body.password), 10);
    user.is_first_login = true;
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: `Reset password for ${user.name} (${user.email})`,
      category: "SECURITY",
      severity: "warning",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    return res.status(200).json({ success: true, message: "Password reset." });
  });

  // SYSTEM SETTINGS, SMS/EMAIL & ROLES MATRIX
  router.get("/settings", protect, (_req, res) => {
    const db = readDb();
    return res.status(200).json({
      success: true,
      settings: settingsOf(db),
      rolesMatrix: cleanMatrix(db.rolesMatrix),
      permissionCatalog: PERMISSION_CATALOG,
      delivery: { smsReady: isSmsConfigured(), smsSender: process.env.AT_SENDER_ID || "", emailReady: isEmailConfigured() },
    });
  });
  router.put("/settings", protect, authorize("SUPER_ADMIN"), async (req, res) => {
    const db = readDb();
    const { settings, rolesMatrix } = req.body || {};
    if (settings) {
      const oldPassMark = passMarkOf(db);
      db.systemSettings = { ...settingsOf(db), ...cleanSettings(settings) };
      // The risk level depends on the pass mark.
      if (passMarkOf(db) !== oldPassMark) await recalculateAllStudents(db, currentTerm(db));
    }
    if (Array.isArray(rolesMatrix)) {
      db.rolesMatrix = cleanMatrix(rolesMatrix);
    }
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: Array.isArray(rolesMatrix)
        ? "Updated Role & Permission Access Control Matrix"
        : "Updated System, SMS/Email Notification, or Security Settings",
      category: Array.isArray(rolesMatrix) ? "SECURITY" : "SETTINGS",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "settings_change");
    return res.status(200).json({
      success: true,
      message: "Configuration saved.",
      settings: db.systemSettings,
      rolesMatrix: db.rolesMatrix,
    });
  });
  router.post("/settings/test-sms", protect, authorize("SUPER_ADMIN"), async (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    if (!phone) return res.status(400).json({ success: false, message: "Enter a valid Rwandan mobile number." });
    const result = await sendSms([phone], "G.S NYAGATARE: Ubu ni ubutumwa bw'igerageza.\nG.S NYAGATARE: This is a test message.");
    if (!result.ok) return res.status(422).json({ success: false, message: result.error });
    return res.status(200).json({ success: true, message: `Test SMS accepted by the provider for ${phone}.` });
  });
  router.post("/settings/test-email", protect, authorize("SUPER_ADMIN"), async (req, res) => {
    const email = String(req.body?.email || "").trim();
    if (!email.includes("@")) return res.status(400).json({ success: false, message: "Enter a valid email address." });
    if (!isEmailConfigured()) return res.status(422).json({ success: false, message: "Email provider is not configured." });
    const result = await sendParentIssueEmail({ toEmails: [email], issueTitle: "Test message", issueTitleRw: "Ubutumwa bw'igerageza", issueDetails: "Ubu ni ubutumwa bw'igerageza.\n\nThis is a test message.", replyTo: settingsOf(readDb()).emailReplyTo });
    if (!result.sent.length) return res.status(422).json({ success: false, message: result.error || "The email provider rejected the message." });
    return res.status(200).json({ success: true, message: `Test email accepted for ${email}.` });
  });
  router.patch("/settings/thresholds", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_SCHOOL_SETUP"), async (req, res) => {
    const db = readDb();
    const { attendanceLimit, gpaWarningLimit, repeatedAbsenceDays, autoWarningSms } = req.body || {};
    db.systemSettings = {
      ...settingsOf(db),
      ...cleanSettings({ attendanceLimit, gpaWarningLimit, repeatedAbsenceDays, autoWarningSms }),
    };
    // The risk level depends on the pass mark.
    if (gpaWarningLimit !== undefined) await recalculateAllStudents(db, currentTerm(db));
    appendAuditLog(db, {
      user: req.user?.name || "School Administrator",
      role: req.user?.role || "CAMPUS_ADMIN",
      action: `Updated school warning thresholds (Attendance < ${db.systemSettings.attendanceLimit}%, Marks < ${db.systemSettings.gpaWarningLimit}%)`,
      category: "SETTINGS",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "settings_change");
    return res.status(200).json({
      success: true,
      message: "School warning thresholds saved.",
      settings: db.systemSettings,
    });
  });

  // PARENTS & GUARDIANS + COMMUNICATION TRACKING
  router.get("/parents", protect, (req, res) => {
    const cacheKey = `${req.user?.id || "anon"}:${req.user?.role || "GUEST"}:${String(req.query.search || "")}`;
    const cached = parentsListCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    let parents = [...(db.parents || [])];
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      parents = parents.filter((p) => p.studentId && canTeacherAccessStudent(db, req.user, p.studentId));
    }
    if (req.query.search) {
      const q = String(req.query.search).toLowerCase();
      parents = parents.filter(
        (p) =>
          String(p.name || "").toLowerCase().includes(q) ||
          String(p.phone || "").toLowerCase().includes(q) ||
          String(p.email || "").toLowerCase().includes(q) ||
          String(p.fatherName || "").toLowerCase().includes(q) ||
          String(p.motherName || "").toLowerCase().includes(q) ||
          String(p.fatherPhone || "").toLowerCase().includes(q) ||
          String(p.motherPhone || "").toLowerCase().includes(q) ||
          String(p.fatherEmail || "").toLowerCase().includes(q) ||
          String(p.motherEmail || "").toLowerCase().includes(q) ||
          String(p.studentName || "").toLowerCase().includes(q)
      );
    }
    const payload = { success: true, count: parents.length, parents };
    parentsListCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json({ ...payload, cached: false });
  });
  router.post("/parents", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_PARENTS"), (req, res) => {
    const db = readDb();
    const { name, phone, email, relationship, residence, preferredLanguage, studentId } = req.body || {};
    if (!name || !phone) {
      return res.status(400).json({ success: false, message: "Parent/Guardian name and phone are required." });
    }
    const problem = contactProblem(req.body);
    if (problem) return res.status(400).json({ success: false, message: problem });
    const student = db.students.find((s) => s.id === studentId);
    const parent = {
      id: `par-${Date.now()}`,
      name,
      phone,
      email: email || "",
      relationship: relationship || "Parent",
      residence: residence || "Nyagatare Sector",
      preferredLanguage: preferredLanguage || "",
      smsConsent: req.body.smsConsent !== false,
      studentId: student?.id || studentId || null,
      studentName: student?.name || req.body.studentName || "Unlinked",
      engagementStatus: "Contacted",
      smsSentCount: 0,
      lastContacted: new Date().toISOString().slice(0, 10),
      feedback: [],
    };
    if (!Array.isArray(db.parents)) db.parents = [];
    db.parents.unshift(parent);
    if (student) {
      student.parentId = parent.id;
      student.parentName = parent.name;
      student.parentPhone = parent.phone;
      if (parent.email) student.parentEmail = parent.email;
    }
    appendAuditLog(db, {
      user: req.user?.name || "School Administrator",
      role: req.user?.role || "CAMPUS_ADMIN",
      action: `Registered Parent/Guardian ${parent.name} linked to ${parent.studentName}`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "parent_change", { id: parent.id });
    return res.status(201).json({ success: true, parent });
  });
  /** Fill in parent contacts for many students at once. Only the given values change. */
  router.post("/parents/import", protect, authorize("TEACHER", "CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_PARENTS"), (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (!rows.length || rows.length > 5000) {
      return res.status(400).json({ success: false, message: "The file has no rows to import." });
    }
    const db = readDb();
    if (!Array.isArray(db.parents)) db.parents = [];
    const byRegNo = new Map(db.students.map((s) => [String(s.regNo || "").trim().toLowerCase(), s]));
    const errors = [];
    let saved = 0;
    let empty = 0;
    rows.forEach((row, i) => {
      const [regNo, name, phoneText, email] = ["regNo", "parentName", "phone", "email"].map((k) => String(row?.[k] ?? "").trim());
      const fail = (message) => errors.push({ line: Number(row?.line) || i + 2, regNo, message });
      if (!phoneText && !email) { empty += 1; return; }
      const student = byRegNo.get(regNo.toLowerCase());
      if (!student || !canTeacherAccessStudent(db, req.user, student.id)) {
        return void fail(req.user.role === "TEACHER" ? "No student in your classes has this registration number." : "No student has this registration number.");
      }
      const phones = phoneText.split(/[/,;]/).map((p) => p.trim()).filter(Boolean);
      const badPhone = phones.find((p) => !normalizePhone(p));
      if (badPhone) return void fail(`"${badPhone}" is not a Rwandan mobile number.`);
      if (email && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) return void fail(`"${email}" is not an email address.`);

      let parent = db.parents.find((p) => p.id === student.parentId || p.studentId === student.id);
      if (!parent) {
        parent = newParentRecord(student, name);
        db.parents.unshift(parent);
      }
      student.parentId = parent.id;
      if (name) parent.name = name;
      if (phones.length) {
        const clean = [...new Set(phones.map(normalizePhone))];
        for (const record of [parent, student]) Object.assign(record, { fatherPhone: null, motherPhone: null });
        Object.assign(parent, { phone: clean.join(" / "), phones: clean });
        Object.assign(student, { parentPhone: parent.phone, parentPhones: clean });
      }
      if (email) {
        for (const record of [parent, student]) Object.assign(record, { fatherEmail: null, motherEmail: null });
        Object.assign(parent, { email: email.toLowerCase(), emails: [email.toLowerCase()] });
        Object.assign(student, { parentEmail: parent.email, parentEmails: parent.emails });
      }
      student.parentName = parent.name;
      saved += 1;
    });
    if (saved) {
      appendAuditLog(db, {
        user: req.user.name,
        role: req.user.role,
        action: `Imported parent contacts for ${saved} student(s)`,
        category: "USER_MANAGEMENT",
        severity: "info",
        ipAddress: req.ip || "127.0.0.1",
      });
      writeDb(db);
      emitChange(req, "parent_change");
      emitChange(req, "student_change");
    }
    return res.status(200).json({
      success: true, saved, empty, errors,
      message: `Saved contacts for ${saved} student(s).${errors.length ? ` ${errors.length} row(s) need correcting.` : ""}`,
    });
  });
  router.put("/parents/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_PARENTS"), (req, res) => {
    const db = readDb();
    const parent = (db.parents || []).find((p) => p.id === req.params.id);
    if (!parent) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
    const problem = contactProblem(req.body, parent);
    if (problem) return res.status(400).json({ success: false, message: problem });
    const previousPhone = parent.phone;
    const previousEmail = parent.email;
    assignAllowed(parent, req.body, [
      "name", "phone", "email", "relationship", "residence", "preferredLanguage",
      "studentId", "studentName", "engagementStatus",
    ]);
    if (typeof req.body?.smsConsent === "boolean") parent.smsConsent = req.body.smsConsent;
    // Drop the old numbers, otherwise they would keep receiving alerts and portal access.
    if (req.body?.phone !== undefined && parent.phone !== previousPhone) {
      const current = String(parent.phone || "").split(/[/,;]/).map((p) => p.trim()).filter(Boolean);
      const keep = new Set(current.map(normalizePhone));
      parent.phones = current;
      for (const record of [parent, ...db.students.filter((s) => s.parentId === parent.id || s.id === parent.studentId)]) {
        if (record.fatherPhone && !keep.has(normalizePhone(record.fatherPhone))) record.fatherPhone = null;
        if (record.motherPhone && !keep.has(normalizePhone(record.motherPhone))) record.motherPhone = null;
        if (record !== parent) {
          record.parentPhone = parent.phone;
          record.parentPhones = current;
        }
      }
    }
    if (req.body?.email !== undefined && parent.email !== previousEmail) {
      const current = String(parent.email || "").split(/[,;]/).map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@"));
      for (const record of [parent, ...db.students.filter((s) => s.parentId === parent.id || s.id === parent.studentId)]) {
        for (const key of ["fatherEmail", "motherEmail"]) {
          if (record[key] && !current.includes(String(record[key]).toLowerCase())) record[key] = null;
        }
        if (record === parent) record.emails = current;
        else {
          record.parentEmail = parent.email;
          record.parentEmails = current;
        }
      }
    }
    if (req.body.studentId) {
      const st = db.students.find((s) => s.id === req.body.studentId);
      if (st) {
        parent.studentName = st.name;
        st.parentId = parent.id;
        st.parentName = parent.name;
        st.parentPhone = parent.phone;
      }
    }
    writeDb(db);
    emitChange(req, "parent_change", { id: parent.id });
    return res.status(200).json({ success: true, parent });
  });
  router.delete("/parents/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_PARENTS"), (req, res) => {
    const db = readDb();
    db.parents = (db.parents || []).filter((p) => p.id !== req.params.id);
    db.users = db.users.filter((u) => !(u.role === "PARENT" && u.parentId === req.params.id));
    writeDb(db);
    emitChange(req, "parent_change");
    return res.status(200).json({ success: true, message: "Parent/Guardian deleted." });
  });
  router.post("/parents/:id/sms", protect, can("TRIGGER_PARENT_SMS"), async (req, res) => {
    const db = readDb();
    const parent = (db.parents || []).find((p) => p.id === req.params.id);
    if (!parent) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
    if (req.user?.role === "TEACHER" && (!parent.studentId || !canTeacherAccessStudent(db, req.user, parent.studentId))) {
      return res.status(403).json({ success: false, message: "Access denied: Parent belongs to an unassigned student." });
    }
    const student = db.students.find((s) => s.id === parent.studentId) || null;
    const msgText =
      req.body?.message ||
      `G.S NYAGATARE: Please contact the school about your child ${parent.studentName}.`;
    const subjectText = req.body?.subject || "School Parent Alert";

    const dispatched = await dispatchParentIssueAlerts(db, {
      student,
      parentRecord: parent,
      subject: subjectText,
      message: msgText,
      messageRw: String(req.body?.messageRw || "").trim() || null,
      actorName: req.user?.name || "School Staff",
      actorRole: req.user?.role || "TEACHER",
      ipAddress: req.ip || "127.0.0.1",
    });

    writeDb(db);
    emitChange(req, "parent_change", { id: parent.id });
    const channels = [
      dispatched.phones.length ? `SMS to ${dispatched.phones.join(", ")}` : null,
      dispatched.emails.length ? `Email to ${dispatched.emails.join(", ")}` : null,
    ].filter(Boolean);
    return res.status(200).json({
      success: true,
      message: channels.length
        ? `Queued ${channels.join(" and ")} for ${parent.studentName}.`
        : `No message sent to ${parent.name}: check their contacts, SMS consent, and that an SMS/email provider is configured.`,
      notifiedPhones: dispatched.phones,
      notifiedEmails: dispatched.emails,
      parent,
    });
  });
  router.post("/parents/:id/feedback", protect, (req, res) => {
    const db = readDb();
    const parent = (db.parents || []).find((p) => p.id === req.params.id);
    if (!parent) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
    if (req.user?.role === "TEACHER" && (!parent.studentId || !canTeacherAccessStudent(db, req.user, parent.studentId))) {
      return res.status(403).json({ success: false, message: "Access denied: Student outside assigned classes." });
    }
    if (!Array.isArray(parent.feedback)) parent.feedback = [];
    parent.feedback.unshift({
      id: `fb-${Date.now()}`,
      author: "Parent / Guardian",
      message: req.body?.message || "Parent acknowledged notification and committed to follow-up.",
      date: new Date().toISOString().slice(0, 10),
      replies: [],
    });
    parent.engagementStatus = "Responsive";
    writeDb(db);
    emitChange(req, "parent_change", { id: parent.id });
    return res.status(200).json({ success: true, parent });
  });
  router.post("/parents/:id/reply", protect, can("TRIGGER_PARENT_SMS"), (req, res) => {
    const db = readDb();
    const parent = (db.parents || []).find((p) => p.id === req.params.id);
    if (!parent) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
    if (req.user?.role === "TEACHER" && (!parent.studentId || !canTeacherAccessStudent(db, req.user, parent.studentId))) {
      return res.status(403).json({ success: false, message: "Access denied: Student outside assigned classes." });
    }
    const { message } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ success: false, message: "Reply message is required." });
    }
    if (!Array.isArray(parent.feedback)) parent.feedback = [];
    parent.feedback.unshift({
      id: `reply-${Date.now()}`,
      author: req.user?.name || "Class Teacher",
      role: req.user?.role || "TEACHER",
      isTeacherReply: true,
      message: String(message).trim(),
      date: new Date().toISOString().slice(0, 10),
    });
    parent.lastContacted = new Date().toISOString().slice(0, 10);
    parent.engagementStatus = "Responsive";
    writeDb(db);
    emitChange(req, "parent_change", { id: parent.id });
    return res.status(200).json({ success: true, message: "Response recorded & shared with parent.", parent });
  });

  // AUDIT LOGS
  router.get("/logs", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const { role, category, search } = req.query;
    let logs = logsForDisplay(db, [...(db.auditLogs || [])]);
    if (role && role !== "all") {
      logs = logs.filter((l) => l.rawRole?.toLowerCase() === String(role).toLowerCase() || l.role?.toLowerCase().includes(String(role).toLowerCase()));
    }
    if (category && category !== "all") {
      logs = logs.filter((l) => String(l.category || "").toLowerCase() === String(category).toLowerCase());
    }
    if (search) {
      const q = String(search).toLowerCase();
      logs = logs.filter(
        (l) =>
          String(l.user || "").toLowerCase().includes(q) ||
          String(l.action || "").toLowerCase().includes(q) ||
          String(l.category || "").toLowerCase().includes(q)
      );
    }
    return res.status(200).json({ success: true, count: logs.length, logs });
  });
  router.delete("/logs", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    db.auditLogs = [];
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: "Cleared previous audit log history",
      category: "AUDIT",
      severity: "warning",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    return res.status(200).json({ success: true, message: "Audit logs cleared." });
  });

  // DEPARTMENTS & TEACHERS & MODULES
  router.get("/departments", protect, (_req, res) => {
    const db = readDb();
    return res.status(200).json({ success: true, departments: db.departments });
  });
  router.post("/departments", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_SCHOOL_SETUP"), (req, res) => {
    const db = readDb();
    const dept = { id: `dept-${Date.now()}`, campus: "Nyagatare" };
    assignAllowed(dept, req.body, ["name", "code", "head", "campus"]);
    db.departments.push(dept);
    writeDb(db);
    emitChange(req, "department_change", { id: dept.id });
    return res.status(201).json({ success: true, department: dept });
  });
  router.put("/departments/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_SCHOOL_SETUP"), (req, res) => {
    const db = readDb();
    const dept = db.departments.find((d) => d.id === req.params.id);
    if (!dept) return res.status(404).json({ success: false, message: "Department not found." });
    assignAllowed(dept, req.body, ["name", "code", "head", "campus"]);
    writeDb(db);
    return res.status(200).json({ success: true, department: dept });
  });
  router.delete("/departments/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_SCHOOL_SETUP"), (req, res) => {
    const db = readDb();
    db.departments = db.departments.filter((d) => d.id !== req.params.id);
    writeDb(db);
    return res.status(200).json({ success: true, message: "Deleted." });
  });

  router.get("/teachers", protect, (_req, res) => {
    const db = readDb();
    const teachers = db.users
      .filter((u) => u.role === "TEACHER")
      .map(({ password_hash: _ph, ...u }) => {
        const assigned = db.modules.filter((m) => m.createdBy === u.id || m.teacherId === u.id);
        return {
          ...u,
          status: u.status || "active",
          modulesCount: assigned.length,
          assignedModules: assigned.map((m) => ({ id: m.id, code: m.code, name: m.name, level: m.level })),
        };
      });
    return res.status(200).json({ success: true, teachers });
  });
  router.get("/teachers/:id", protect, (req, res) => {
    const db = readDb();
    const t = db.users.find((u) => u.id === req.params.id && u.role === "TEACHER");
    if (!t) return res.status(404).json({ success: false, message: "Teacher not found." });
    const modules = db.modules.filter((m) => m.createdBy === t.id || m.teacherId === t.id).map((m) => moduleSummary(db, m));
    const students = db.students.filter((s) => modules.some((m) => isEnrolledIn(db, s, m.id)));
    return res.status(200).json({
      success: true,
      teacher: {
        ...withoutPasswordHash(t),
        status: t.status || "active",
        modules,
        studentsCount: students.length,
        avgAttendance: averageAttendance(students),
      },
    });
  });
  router.post("/teachers", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_TEACHERS"), async (req, res) => {
    const db = readDb();
    const { name, email, phone, department, password } = req.body || {};
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!name || !cleanEmail || !password) {
      return res.status(400).json({ success: false, message: "Name, email and an initial password are required." });
    }
    if (passwordProblem(db, password)) return res.status(400).json({ success: false, message: passwordProblem(db, password) });
    if (db.users.some((u) => String(u.email || "").toLowerCase() === cleanEmail)) {
      return res.status(400).json({ success: false, message: "An account with this email already exists." });
    }
    const teacher = {
      id: `user-t-${Date.now()}`,
      name: String(name).trim(),
      email: cleanEmail,
      password_hash: await bcrypt.hash(String(password), 10),
      role: "TEACHER",
      campus: "Nyagatare",
      department: department || "Mathematics & Sciences",
      phone: phone || "+250 788 000 000",
      is_first_login: true,
      created_at: new Date().toISOString(),
    };
    db.users.push(teacher);
    writeDb(db);
    emitChange(req, "teacher_change", { id: teacher.id });
    return res.status(201).json({ success: true, teacher: withoutPasswordHash(teacher) });
  });
  router.put("/teachers/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_TEACHERS"), (req, res) => {
    const db = readDb();
    const t = db.users.find((u) => u.id === req.params.id && u.role === "TEACHER");
    if (!t) return res.status(404).json({ success: false, message: "Teacher not found." });
    if (req.body?.email !== undefined) {
      const cleanEmail = String(req.body.email).trim().toLowerCase();
      if (!cleanEmail.includes("@")) {
        return res.status(400).json({ success: false, message: "Please provide a valid email address." });
      }
      if (db.users.some((u) => u.id !== t.id && String(u.email || "").toLowerCase() === cleanEmail)) {
        return res.status(400).json({ success: false, message: "Another user already uses that email." });
      }
      t.email = cleanEmail;
    }
    assignAllowed(t, req.body, ["name", "phone", "department"]);
    writeDb(db);
    return res.status(200).json({ success: true, teacher: withoutPasswordHash(t) });
  });
  router.delete("/teachers/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("MANAGE_TEACHERS"), (req, res) => {
    const db = readDb();
    const removed = db.users.find((u) => u.id === req.params.id && u.role === "TEACHER");
    if (!removed) return res.status(404).json({ success: false, message: "Teacher not found." });
    db.users = db.users.filter((u) => u.id !== removed.id);
    releaseClasses(db, removed.id);
    appendAuditLog(db, { user: req.user.name, role: req.user.role, action: `Removed teacher ${removed.name}`, category: "USER_MANAGEMENT", severity: "warning", ipAddress: req.ip });
    writeDb(db);
    emitChange(req, "teacher_change", { id: removed.id });
    return res.status(200).json({ success: true, message: "Teacher removed." });
  });

  router.get("/modules", protect, (req, res) => {
    const cacheKey = `${req.user?.id || "anon"}:${req.user?.role || "GUEST"}`;
    const cached = modulesListCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    let list = [...db.modules];
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      list = list.filter((m) => m.teacherId === req.user.id || m.createdBy === req.user.id);
    }
    const modules = list.map((m) => moduleSummary(db, m));
    const payload = { success: true, cached: false, count: modules.length, modules };
    modulesListCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json(payload);
  });
  router.get("/modules/:id", protect, (req, res) => {
    const db = readDb();
    const mod = db.modules.find((m) => m.id === req.params.id);
    if (!mod) return res.status(404).json({ success: false, message: "Class/Subject not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, mod.id)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: This class/subject is outside your assigned responsibilities.",
      });
    }
    const enrolledIds = (db.enrollments || []).filter((e) => e.moduleId === mod.id).map((e) => e.studentId);
    const enrolledStudents = [...db.students]
      .filter((s) => enrolledIds.includes(s.id) || s.moduleId === mod.id)
      .map((s) => studentInModule(db, s, mod))
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    const enrolledStudentIdSet = new Set(enrolledStudents.map((s) => s.id));
    const assignedTeacher = (db.users || []).find((u) => u.id === (mod.teacherId || mod.createdBy));

    const attRecordedStudents = enrolledStudents.filter((s) => s.attendanceRecorded !== false);
    const marksRecordedStudents = enrolledStudents.filter((s) => s.marksRecorded !== false);

    const riskDistribution = {
      high: enrolledStudents.filter((s) => s.riskLevel === "High").length,
      medium: enrolledStudents.filter((s) => s.riskLevel === "Medium").length,
      low: enrolledStudents.filter((s) => s.riskLevel !== "High" && s.riskLevel !== "Medium").length,
    };

    const genderBreakdown = enrolledStudents.reduce(
      (acc, s) => {
        const g = String(s.gender || "").trim().toLowerCase();
        if (g === "m" || g === "male") acc.male += 1;
        else if (g === "f" || g === "female") acc.female += 1;
        else acc.other += 1;
        return acc;
      },
      { male: 0, female: 0, other: 0 }
    );

    const recentSessions = (db.attendanceRecords || [])
      .filter((rec) => rec.moduleId === mod.id)
      .map((rec) => {
        const sess = (db.sessions || []).find((x) => x.id === rec.sessionId);
        const statuses = Object.values(rec.attendanceMap || {});
        const present = statuses.filter((v) => String(v).toLowerCase() === "present").length;
        const absent = statuses.filter((v) => String(v).toLowerCase() === "absent").length;
        const late = statuses.filter((v) => String(v).toLowerCase() === "late").length;
        const excused = statuses.filter((v) => String(v).toLowerCase() === "excused").length;
        const total = statuses.length;
        return {
          id: rec.id,
          sessionId: rec.sessionId,
          date: sess?.date || (rec.updatedAt ? String(rec.updatedAt).slice(0, 10) : ""),
          sessionName: sess?.name || "Class Roll Call",
          present,
          absent,
          late,
          excused,
          total,
          attendanceRate: total ? Number((((present + late) / total) * 100).toFixed(1)) : 0,
        };
      })
      .slice(-8)
      .reverse();

    const recentInterventions = [...(db.interventions || [])]
      .filter((i) => enrolledStudentIdSet.has(i.studentId))
      .sort((a, b) => String(b.createdAt || b.date || "").localeCompare(String(a.createdAt || a.date || "")))
      .slice(0, 8);

    const enrichedStudents = enrolledStudents.map((s) => {
      const linkedParent =
        (db.parents || []).find((p) => p.id === s.parentId || p.studentId === s.id) || null;
      return {
        ...s,
        parentPhone:
          s.fatherPhone || s.motherPhone || s.parentPhone || linkedParent?.phone || "",
      };
    });

    return res.status(200).json({
      success: true,
      module: {
        ...mod,
        teacherId: assignedTeacher?.id || mod.teacherId || mod.createdBy || null,
        teacherName: assignedTeacher?.name || mod.teacherName || "Unassigned",
        teacherEmail: assignedTeacher?.email || null,
        teacherPhone: assignedTeacher?.phone || null,
        enrolled: enrolledStudents.length,
        attendanceRecordedCount: attRecordedStudents.length,
        marksRecordedCount: marksRecordedStudents.length,
        avgAttendance: averageAttendance(enrolledStudents),
        avgGrade: averageMarks(enrolledStudents),
        atRisk: riskDistribution.high,
        riskDistribution,
        genderBreakdown,
        recentSessions,
        recentInterventions,
        students: enrichedStudents,
      },
    });
  });
  router.post("/modules", protect, can("MANAGE_CLASSES"), (req, res) => {
    const db = readDb();
    const { code, name, department, level, semester, maxCat, maxExam, teacherId } = req.body || {};
    if (!code || !name) {
      return res.status(400).json({ success: false, message: "Class/Subject code and name are required." });
    }
    const cleanCode = String(code).trim().toUpperCase();
    if (db.modules.some((m) => String(m.code || "").trim().toUpperCase() === cleanCode)) {
      return res.status(400).json({ success: false, message: `A class/subject with code "${cleanCode}" already exists.` });
    }

    const isTeacher = req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user);
    const targetTeacherId = isTeacher ? req.user.id : (teacherId || req.user.id);
    const assignedTeacher = db.users.find((u) => u.id === targetTeacherId);
    const mod = {
      id: `m-${Date.now()}`,
      code: cleanCode,
      name: String(name).trim(),
      department: department || req.user?.department || "Mathematics & Sciences",
      semester: currentTerm(db) ? termLabel(currentTerm(db)) : semester || "",
      maxCat: Number(maxCat || 40),
      maxExam: Number(maxExam || 60),
      level: level || "Senior 1",
      teacherId: assignedTeacher?.id || targetTeacherId,
      teacherName: assignedTeacher?.name || req.user?.name || "Class Teacher",
      createdBy: assignedTeacher?.id || targetTeacherId,
    };
    db.modules.push(mod);
    appendAuditLog(db, {
      user: req.user?.name || "Teacher",
      role: req.user?.role || "TEACHER",
      action: `Created class/subject ${mod.code} (${mod.name} - ${mod.level})`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "module_change", { id: mod.id });
    return res.status(201).json({ success: true, module: mod });
  });
  router.put("/modules/:id", protect, can("MANAGE_CLASSES"), (req, res) => {
    const db = readDb();
    const mod = db.modules.find((m) => m.id === req.params.id);
    if (!mod) return res.status(404).json({ success: false, message: "Module not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, mod.id)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: This subject/class is outside your assigned responsibilities.",
      });
    }
    assignAllowed(mod, req.body, ["code", "name", "department", "semester", "level", "maxCat", "maxExam"]);
    if (currentTerm(db)) mod.semester = termLabel(currentTerm(db));
    // Only administrators (or staff with all-class access) may reassign a class.
    if (req.body.teacherId && hasExtraAccess(db, req.user)) {
      const assignedTeacher = db.users.find((u) => u.id === req.body.teacherId);
      mod.teacherId = req.body.teacherId;
      mod.teacherName = assignedTeacher?.name || mod.teacherName;
      mod.createdBy = req.body.teacherId;
    }
    writeDb(db);
    emitChange(req, "module_change", { id: mod.id });
    return res.status(200).json({ success: true, module: mod });
  });
  router.delete("/modules/:id", protect, can("MANAGE_CLASSES"), (req, res) => {
    const db = readDb();
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, req.params.id)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: You can only remove classes/subjects assigned to your account.",
      });
    }
    const mod = db.modules.find((m) => m.id === req.params.id);
    if (!mod) return res.status(404).json({ success: false, message: "Class/Subject not found." });
    const members = db.students.filter((s) => s.moduleId === mod.id).length;
    if (members) {
      return res.status(409).json({
        success: false,
        message: `${mod.name} still has ${members} student${members === 1 ? "" : "s"}. Move them to another class first, then delete it.`,
      });
    }
    db.modules = db.modules.filter((m) => m.id !== mod.id);
    db.enrollments = (db.enrollments || []).filter((e) => e.moduleId !== mod.id);
    appendAuditLog(db, { user: req.user.name, role: req.user.role, action: `Deleted class ${mod.name}`, category: "SETTINGS", severity: "warning", ipAddress: req.ip });
    writeDb(db);
    emitChange(req, "module_change");
    return res.status(200).json({ success: true, message: "Module removed." });
  });

  // TERMS & ACADEMIC YEARS
  const adminOnly = [protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN")];
  const termsPayload = (db) => ({
    success: true,
    currentTermId: db.currentTermId || null,
    terms: sortedTerms(db).map((t) => ({ ...t, label: termLabel(t) })),
  });
  const saveTerms = (req, res, db, action, status = 200) => {
    appendAuditLog(db, { user: req.user.name, role: req.user.role, action, category: "SETTINGS", ipAddress: req.ip });
    writeDb(db);
    emitChange(req, "settings_change");
    emitChange(req, "student_change");
    emitChange(req, "module_change");
    return res.status(status).json({ ...termsPayload(db), message: action });
  };
  const applyCurrentTerm = async (db, previousTerm) => {
    const term = currentTerm(db);
    db.modules.forEach((m) => { m.semester = termLabel(term); });
    await recalculateAllStudents(db, previousTerm);
  };

  router.get("/terms", protect, (_req, res) => res.status(200).json(termsPayload(readDb())));

  router.post("/terms", adminOnly, can("MANAGE_SCHOOL_SETUP"), (req, res) => {
    const db = readDb();
    const { term, error } = validateTerm(db, req.body);
    if (error) return res.status(400).json({ success: false, message: error });
    db.terms = [...(db.terms || []), { id: `term-${Date.now()}`, ...term }];
    return saveTerms(req, res, db, `Added ${termLabel(term)}`, 201);
  });

  router.put("/terms/:id", adminOnly, can("MANAGE_SCHOOL_SETUP"), async (req, res) => {
    const db = readDb();
    const existing = (db.terms || []).find((t) => t.id === req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Term not found." });
    const { term, error } = validateTerm(db, req.body, existing.id);
    if (error) return res.status(400).json({ success: false, message: error });
    Object.assign(existing, term);
    if (existing.id === db.currentTermId) await applyCurrentTerm(db, existing);
    return saveTerms(req, res, db, `Updated ${termLabel(existing)}`);
  });

  router.post("/terms/:id/activate", adminOnly, can("MANAGE_SCHOOL_SETUP"), async (req, res) => {
    const db = readDb();
    const term = (db.terms || []).find((t) => t.id === req.params.id);
    if (!term) return res.status(404).json({ success: false, message: "Term not found." });
    const previousTerm = currentTerm(db);
    db.currentTermId = term.id;
    await applyCurrentTerm(db, previousTerm);
    return saveTerms(req, res, db, `Started ${termLabel(term)}`);
  });

  router.delete("/terms/:id", adminOnly, can("MANAGE_SCHOOL_SETUP"), (req, res) => {
    const db = readDb();
    const term = (db.terms || []).find((t) => t.id === req.params.id);
    if (!term) return res.status(404).json({ success: false, message: "Term not found." });
    if (term.id === db.currentTermId) {
      return res.status(400).json({ success: false, message: "Start another term before deleting this one." });
    }
    db.terms = db.terms.filter((t) => t !== term);
    return saveTerms(req, res, db, `Deleted ${termLabel(term)} (attendance and marks are kept)`);
  });

  router.get("/terms/:id/results", adminOnly, can("VIEW_SCHOOL_REPORTS"), (req, res) => {
    const db = readDb();
    const term = (db.terms || []).find((t) => t.id === req.params.id);
    if (!term) return res.status(404).json({ success: false, message: "Term not found." });
    return res.status(200).json({
      success: true,
      results: allStudents(db)
        .map((s) => ({
          id: s.id,
          name: s.name,
          regNo: s.regNo,
          level: levelInTerm(s, term),
          ...resultsInTerm(db, s, term),
          // Risk is only known for the term in progress.
          riskLevel: term.id === db.currentTermId ? s.riskLevel : null,
        }))
        // Students who have left appear only in the terms they attended.
        .filter((r, i) => i < db.students.length || r.attendance !== null || r.avgGrade !== null),
    });
  });

  // MOVING CLASSES UP
  const NO_TERM = "Add your school terms in Settings and start the first term of the new academic year first.";

  router.get("/promotions", adminOnly, (_req, res) => {
    const db = readDb();
    return res.status(200).json({
      success: true,
      moves: [...(db.promotions || [])].reverse().map(({ before: _before, ...move }) => move),
    });
  });

  router.get("/promotions/preview/:moduleId", adminOnly, (req, res) => {
    const db = readDb();
    const from = db.modules.find((m) => m.id === req.params.moduleId);
    if (!from) return res.status(404).json({ success: false, message: "Class not found." });
    const term = currentTerm(db);
    if (!term) return res.status(400).json({ success: false, message: NO_TERM });
    const brief = (m) => ({ id: m.id, name: m.name, level: m.level });

    return res.status(200).json({
      success: true,
      term: termLabel(term),
      academicYear: term.academicYear,
      from: brief(from),
      targets: nextClasses(db, from).map(brief),
      students: studentsInClass(db, from.id)
        .map((s) => {
          const past = termHistory(db, s).filter((r) => !r.current && r.avgGrade !== null).slice(-3);
          const now = resultsInTerm(db, s, term);
          const decision = decisionThisYear(s, term);
          return {
            id: s.id,
            name: s.name,
            regNo: s.regNo,
            pastResults: past.map((r) => ({ label: r.label, avgGrade: r.avgGrade })),
            hasCurrentResults: now.attendance !== null || now.avgGrade !== null,
            decision: decision && { action: decision.action, fromClass: decision.fromClass },
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name)),
    });
  });

  const saveMove = async (req, res, db, action, extra = {}) => {
    await recalculateAllStudents(db, currentTerm(db));
    appendAuditLog(db, { user: req.user.name, role: req.user.role, action, category: "USER_MANAGEMENT", ipAddress: req.ip });
    writeDb(db);
    emitChange(req, "student_change");
    emitChange(req, "module_change");
    return res.status(200).json({ success: true, message: action, ...extra });
  };

  router.post("/promotions", adminOnly, can("MANAGE_SCHOOL_SETUP"), async (req, res) => {
    const db = readDb();
    const from = db.modules.find((m) => m.id === req.body?.fromModuleId);
    if (!from) return res.status(404).json({ success: false, message: "Class not found." });
    const term = currentTerm(db);
    if (!term) return res.status(400).json({ success: false, message: NO_TERM });
    const { batch, error } = moveStudents(db, { from, term, decisions: req.body.decisions, userName: req.user.name });
    if (error) return res.status(400).json({ success: false, message: error });
    return saveMove(
      req,
      res,
      db,
      `${from.name}: ${batch.moved} moved up, ${batch.repeated} repeating, ${batch.left} left the school`,
      { moveId: batch.id }
    );
  });

  router.post("/promotions/:id/undo", adminOnly, can("MANAGE_SCHOOL_SETUP"), async (req, res) => {
    const db = readDb();
    const { batch, error } = undoMove(db, req.params.id);
    if (error) return res.status(400).json({ success: false, message: error });
    return saveMove(req, res, db, `Undid the class move from ${batch.fromName}`);
  });

  // STUDENTS & ENROLLMENT & INTERVENTIONS
  const PIN_ERROR = "Registration number or PIN is incorrect. Ask your class teacher or the school office for your PIN.";

  // Returns new PINs once; only their hashes are stored.
  router.post("/students/enrollment-pins", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("REGISTER_STUDENTS"), (req, res) => {
    const db = readDb();
    if (!db.enrollmentPins) db.enrollmentPins = {};
    const resetAll = req.body?.resetAll === true;
    const only = Array.isArray(req.body?.studentIds) ? new Set(req.body.studentIds) : null;
    const targets = db.students.filter((s) => (only ? only.has(s.id) : resetAll || !db.enrollmentPins[s.id]));
    const pins = targets.map((s) => {
      const pin = generatePin();
      db.enrollmentPins[s.id] = hashPin(s.id, pin);
      return { studentId: s.id, name: s.name, regNo: s.regNo, level: s.level, pin };
    });
    if (pins.length) {
      appendAuditLog(db, {
        user: req.user.name,
        role: req.user.role,
        action: `Generated enrollment PINs for ${pins.length} student(s)`,
        category: "SECURITY",
        ipAddress: req.ip,
      });
      writeDb(db);
    }
    return res.status(200).json({ success: true, count: pins.length, pins });
  });
  router.post("/students/verify-enrollment", enrollmentLimiter, closedToPublic, (req, res) => {
    const { regNo, studentId, pin } = req.body || {};
    const db = readDb();
    const clean = String(regNo || studentId || "").trim().toLowerCase();
    if (!clean) {
      return res.status(400).json({ success: false, message: "Please enter a Registration Number or Student ID." });
    }
    const student = db.students.find(
      (s) =>
        String(s.regNo || "").trim().toLowerCase() === clean ||
        String(s.id || "").trim().toLowerCase() === clean,
    );
    if (!student || !pinMatches(student.id, pin, db.enrollmentPins?.[student.id])) {
      return res.status(403).json({ success: false, message: PIN_ERROR });
    }
    const payload = buildStudentEnrollmentPayload(db, student);
    return res.status(200).json({ success: true, ...payload });
  });
  router.post("/students/enroll", enrollmentLimiter, closedToPublic, (req, res) => {
    const { studentId, moduleIds, pin } = req.body || {};
    if (!studentId || !Array.isArray(moduleIds)) {
      return res.status(400).json({ success: false, message: "Student ID and target modules array are required." });
    }
    const db = readDb();
    if (moduleIds.some((mId) => !db.modules.some((m) => m.id === mId))) {
      return res.status(400).json({ success: false, message: "One or more selected subjects do not exist." });
    }
    const student = db.students.find((s) => s.id === studentId);
    if (!student || !pinMatches(student.id, pin, db.enrollmentPins?.[student.id])) {
      return res.status(403).json({ success: false, message: PIN_ERROR });
    }
    db.enrollments = db.enrollments.filter((e) => e.studentId !== studentId);
    for (const mId of moduleIds) db.enrollments.push({ studentId, moduleId: mId });
    if (moduleIds.length > 0) {
      student.moduleId = moduleIds[0];
    }
    writeDb(db);
    emitChange(req, "student_change", { id: studentId });
    const payload = buildStudentEnrollmentPayload(db, student);
    return res.status(200).json({ success: true, message: "Self-enrollment updated.", ...payload });
  });
  router.get("/students/interventions/recent", protect, (req, res) => {
    const db = readDb();
    let list = [...db.interventions];
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      list = list.filter((i) => canTeacherAccessStudent(db, req.user, i.studentId));
    }
    return res.status(200).json({ success: true, interventions: list });
  });
  router.post("/students/re-analyze-all", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res) => {
    const db = readDb();
    for (const s of db.students) {
      const r = await riskFor(db, s);
      s.riskLevel = r.riskLevel;
      s.confidenceScore = r.confidenceScore;
      s.aiDescription = r.analysis.description;
      s.aiRecommendations = r.analysis.recommendations;
    }
    db.risksCheckedAt = new Date().toISOString();
    writeDb(db);
    emitChange(req, "student_change");
    return res.status(200).json({ success: true, count: db.students.length, message: "All student risk profiles recalculated." });
  });
  router.get("/students", protect, (req, res) => {
    const cacheKey = `${req.user?.id || "anon"}:${req.user?.role || "GUEST"}:${JSON.stringify(req.query || {})}`;
    const cached = studentsListCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    let list = [...db.students];
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      list = list.filter((s) => canTeacherAccessStudent(db, req.user, s.id));
    }
    if (req.query.search) {
      const q = String(req.query.search).toLowerCase();
      list = list.filter(
        (s) =>
          (s.name || "").toLowerCase().includes(q) ||
          (s.email || "").toLowerCase().includes(q) ||
          (s.regNo || "").toLowerCase().includes(q) ||
          (s.id || "").toLowerCase().includes(q),
      );
    }
    if (req.query.riskLevel && req.query.riskLevel !== "all") {
      list = list.filter((s) => s.riskLevel.toLowerCase() === String(req.query.riskLevel).toLowerCase());
    }
    if (req.query.department && req.query.department !== "all") {
      list = list.filter((s) => s.department.toLowerCase() === String(req.query.department).toLowerCase());
    }
    if (req.query.moduleId && req.query.moduleId !== "all") {
      if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, req.query.moduleId)) {
        return res.status(403).json({
          success: false,
          message: "Access denied: You are not assigned to this class/subject.",
        });
      }
      const enrolledIds = db.enrollments.filter((e) => e.moduleId === req.query.moduleId).map((e) => e.studentId);
      const selected = db.modules.find((m) => m.id === req.query.moduleId);
      list = list
        .filter((s) => s.moduleId === req.query.moduleId || enrolledIds.includes(s.id))
        .map((s) => (selected ? studentInModule(db, s, selected) : s));
    }
    list = list.map((s) => {
      const mod = db.modules.find((m) => m.id === s.moduleId);
      const enrolledModuleIds = Array.from(
        new Set([
          ...(s.moduleId ? [s.moduleId] : []),
          ...db.enrollments.filter((e) => e.studentId === s.id).map((e) => e.moduleId),
        ])
      );
      return { ...s, courseCode: mod?.code, courseName: mod?.name, enrolledModuleIds };
    });
    const payload = { success: true, cached: false, count: list.length, students: list };
    studentsListCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json(payload);
  });
  router.get("/students/:id", protect, (req, res) => {
    const db = readDb();
    const s = db.students.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ success: false, message: "Student not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessStudent(db, req.user, s.id)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Student is outside your assigned classes/subjects.",
      });
    }
    const enriched = enrichStudentDetail(db, s);
    return res.status(200).json({
      success: true,
      student: enriched.student,
    });
  });
  router.post("/students", protect, can("REGISTER_STUDENTS"), async (req, res) => {
    const db = readDb();
    if (!req.body?.name || !req.body?.email) {
      return res.status(400).json({ success: false, message: "Student name and email are required." });
    }
    const requestedReg = String(req.body.regNo || "").trim();
    const finalRegNo = requestedReg || generateNextRegNo(allStudents(db));
    if (allStudents(db).some((s) => String(s.regNo || "").trim().toLowerCase() === finalRegNo.toLowerCase())) {
      return res.status(400).json({ success: false, message: `Registration number "${finalRegNo}" already exists.` });
    }
    const requestedId = String(req.body.id || "").trim();
    const finalId =
      requestedId && !allStudents(db).some((s) => s.id.toLowerCase() === requestedId.toLowerCase())
        ? requestedId
        : `stu-${Date.now()}`;

    const assignedModIds = getAssignedModuleIds(db, req.user);
    const modId =
      req.body.moduleId ||
      (req.user?.role === "TEACHER" ? assignedModIds[0] : null) ||
      db.modules[0]?.id ||
      "m1";

    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, modId)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: You can only register students into your own classes.",
      });
    }

    const problem = contactProblem({ ...req.body, email: undefined });
    if (problem) return res.status(400).json({ success: false, message: problem });
    const targetMod = db.modules.find((m) => m.id === modId);
    // The form sends 0 when nothing is known yet, so 0 means "not recorded".
    const attendanceVal = Number(req.body.attendance) || 0;
    const gradeVal = Number(req.body.avgGrade) || 0;
    const r = await calculateStudentRisk(attendanceVal > 0 ? attendanceVal : null, gradeVal > 0 ? gradeVal : null, { passMark: passMarkOf(db) });

    const fatherName = String(req.body.fatherName || "").trim();
    const motherName = String(req.body.motherName || "").trim();
    const fatherPhoneClean = String(req.body.fatherPhone || "").trim();
    const motherPhoneClean = String(req.body.motherPhone || "").trim();
    const fatherEmailClean = String(req.body.fatherEmail || "").trim();
    const motherEmailClean = String(req.body.motherEmail || "").trim();

    const combinedParentName =
      String(req.body.parentName || "").trim() ||
      [fatherName, motherName].filter(Boolean).join(" & ");
    const parentPhones = Array.from(
      new Set([fatherPhoneClean, motherPhoneClean, String(req.body.parentPhone || "").trim()].filter(Boolean))
    );
    const parentEmails = Array.from(
      new Set(
        [fatherEmailClean, motherEmailClean, String(req.body.parentEmail || "").trim()]
          .map((e) => e.toLowerCase())
          .filter((e) => e.includes("@"))
      )
    );
    const parentPhoneClean = parentPhones[0] || "";
    const parentEmailClean = parentEmails[0] || "";
    const locationAddress = [
      req.body.village,
      req.body.cell,
      req.body.sector,
      req.body.district,
    ]
      .map((x) => String(x || "").trim())
      .filter(Boolean)
      .join(", ");

    let linkedParent = (db.parents || []).find((p) => p.id === req.body.parentId) || null;
    if (!linkedParent && combinedParentName && (parentPhoneClean || parentEmailClean)) {
      linkedParent = {
        id: `par-${Date.now()}`,
        name: combinedParentName,
        fatherName: fatherName || null,
        motherName: motherName || null,
        fatherPhone: fatherPhoneClean || null,
        motherPhone: motherPhoneClean || null,
        fatherEmail: fatherEmailClean || null,
        motherEmail: motherEmailClean || null,
        phones: parentPhones,
        emails: parentEmails,
        phone: parentPhones.join(" / "),
        email: parentEmails.join(", "),
        address: locationAddress || "Nyagatare District",
        relationship: fatherName && motherName ? "Parents" : req.body.parentRelationship || "Guardian",
        studentId: finalId,
        studentName: String(req.body.name).trim(),
        engagementStatus: "Registered",
        smsSentCount: 0,
        lastContacted: null,
        feedback: [],
      };
      if (!Array.isArray(db.parents)) db.parents = [];
      db.parents.unshift(linkedParent);
    }

    const stu = {
      id: finalId,
      name: String(req.body.name).trim(),
      email: String(req.body.email).trim(),
      dateOfBirth: req.body.dateOfBirth ? String(req.body.dateOfBirth).trim() : null,
      years: req.body.years ? String(req.body.years).trim() : String(new Date().getFullYear()),
      academicYear: req.body.academicYear ? String(req.body.academicYear).trim() : currentTerm(db)?.academicYear || String(new Date().getFullYear()),
      department: req.body.department || targetMod?.department || "Mathematics & Sciences",
      attendance: attendanceVal,
      attendanceRecorded: attendanceVal > 0,
      avgGrade: gradeVal,
      marksRecorded: gradeVal > 0,
      riskLevel: r.riskLevel,
      confidenceScore: r.confidenceScore,
      moduleId: modId,
      cat: Number(req.body.cat ?? Math.round(gradeVal * 0.4)),
      exam: Number(req.body.exam ?? Math.round(gradeVal * 0.6)),
      discipline: req.body.discipline || "Good",
      level: req.body.level || targetMod?.level || "Senior 1",
      regNo: finalRegNo,
      campus: "Nyagatare",
      district: String(req.body.district || "").trim() || "Nyagatare",
      sector: String(req.body.sector || "").trim() || "",
      cell: String(req.body.cell || "").trim() || "",
      village: String(req.body.village || "").trim() || "",
      parentId: linkedParent?.id || req.body.parentId || null,
      fatherName: fatherName || null,
      motherName: motherName || null,
      fatherPhone: fatherPhoneClean || null,
      motherPhone: motherPhoneClean || null,
      fatherEmail: fatherEmailClean || null,
      motherEmail: motherEmailClean || null,
      parentPhones,
      parentEmails,
      parentName: linkedParent?.name || combinedParentName || null,
      parentPhone: parentPhones.join(" / ") || linkedParent?.phone || null,
      parentEmail: parentEmails.join(", ") || linkedParent?.email || null,
      missedDays: 0,
      aiDescription: r.analysis.description,
      aiRecommendations: r.analysis.recommendations,
      createdAt: new Date().toISOString(),
    };
    if (linkedParent) {
      linkedParent.studentId = stu.id;
      linkedParent.studentName = stu.name;
    }
    db.students.unshift(stu);
    if (modId && !db.enrollments.some((e) => e.studentId === stu.id && e.moduleId === modId)) {
      db.enrollments.push({ studentId: stu.id, moduleId: modId });
    }
    appendAuditLog(db, {
      user: req.user?.name || "Staff",
      role: req.user?.role || "TEACHER",
      action: `Registered student ${stu.name} (${stu.regNo}) in ${targetMod?.code || modId}`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "student_change", { id: stu.id });
    emitChange(req, "module_change", { id: modId });
    return res.status(201).json({ success: true, student: stu });
  });
  router.put("/students/:id", protect, can("REGISTER_STUDENTS"), async (req, res) => {
    const db = readDb();
    const s = db.students.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ success: false, message: "Student not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessStudent(db, req.user, s.id)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Cannot modify marks or records for unassigned students.",
      });
    }
    const problem = contactProblem({ ...req.body, email: undefined }, s);
    if (problem) return res.status(400).json({ success: false, message: problem });
    const before = { ...s };
    const prevRisk = s.riskLevel;
    const metricsChanged =
      req.body.cat !== undefined ||
      req.body.exam !== undefined ||
      req.body.avgGrade !== undefined ||
      req.body.attendance !== undefined;
    assignAllowed(s, req.body, [
      "name", "email", "gender", "dateOfBirth", "years", "academicYear", "department", "level",
      "attendance", "avgGrade", "cat", "exam", "discipline",
      "fatherName", "fatherPhone", "fatherEmail", "motherName", "motherPhone", "motherEmail",
      "parentName", "parentPhone", "parentEmail",
      "district", "sector", "cell", "village",
    ]);
    // Moving a student between classes or renumbering them is an administrator action.
    if (hasExtraAccess(db, req.user)) assignAllowed(s, req.body, ["moduleId", "regNo", "parentId"]);

    if (req.body.cat !== undefined || req.body.exam !== undefined || req.body.avgGrade !== undefined) {
      s.marksRecorded = true;
    }
    if (req.body.attendance !== undefined) {
      s.attendanceRecorded = true;
    }

    // Keep combined parent fields and linked parent record in sync when parent details are edited
    const hasParentEdit = [
      "fatherName",
      "motherName",
      "fatherPhone",
      "motherPhone",
      "fatherEmail",
      "motherEmail",
      "parentName",
      "parentPhone",
      "parentEmail",
    ].some((k) => req.body[k] !== undefined);
    if (hasParentEdit) {
      const fName = String(s.fatherName || "").trim();
      const mName = String(s.motherName || "").trim();
      const fPhone = String(s.fatherPhone || "").trim();
      const mPhone = String(s.motherPhone || "").trim();
      const fEmail = String(s.fatherEmail || "").trim();
      const mEmail = String(s.motherEmail || "").trim();
      // Contacts that are not the father's or mother's (a guardian, or an imported list) stay unless they are edited.
      const others = (combined, own, splitter) =>
        String(combined || "").split(splitter).map((v) => v.trim()).filter((v) => v && !own.includes(v));
      const guardianPhones = req.body.parentPhone !== undefined
        ? others(req.body.parentPhone, [], /[/,;]/)
        : others(before.parentPhone, [before.fatherPhone, before.motherPhone], /[/,;]/);
      const guardianEmails = req.body.parentEmail !== undefined
        ? others(req.body.parentEmail, [], /[,;]/)
        : others(before.parentEmail, [before.fatherEmail, before.motherEmail].map((e) => String(e || "").toLowerCase()), /[,;]/);
      s.parentPhones = Array.from(new Set([fPhone, mPhone, ...guardianPhones].filter(Boolean)));
      s.parentEmails = Array.from(
        new Set([fEmail, mEmail, ...guardianEmails].map((e) => e.toLowerCase()).filter((e) => e.includes("@")))
      );
      if (req.body.parentName === undefined) {
        s.parentName = [fName, mName].filter(Boolean).join(" & ") || s.parentName || null;
      }
      s.parentPhone = s.parentPhones.join(" / ");
      s.parentEmail = s.parentEmails.join(", ");
      if (!Array.isArray(db.parents)) db.parents = [];
      let linkedParent = db.parents.find((p) => p.id === s.parentId || p.studentId === s.id);
      if (!linkedParent && (s.parentPhone || s.parentEmail)) {
        linkedParent = newParentRecord(s, s.parentName);
        db.parents.unshift(linkedParent);
        s.parentId = linkedParent.id;
      }
      if (linkedParent) {
        linkedParent.name = s.parentName || linkedParent.name;
        linkedParent.fatherName = fName || null;
        linkedParent.motherName = mName || null;
        linkedParent.fatherPhone = fPhone || null;
        linkedParent.motherPhone = mPhone || null;
        linkedParent.fatherEmail = fEmail || null;
        linkedParent.motherEmail = mEmail || null;
        linkedParent.phones = s.parentPhones;
        linkedParent.emails = s.parentEmails;
        linkedParent.phone = s.parentPhone;
        linkedParent.email = s.parentEmail;
      }
    }

    if (
      ["village", "cell", "sector", "district"].some((k) => req.body[k] !== undefined)
    ) {
      s.address = [s.village, s.cell, s.sector, s.district]
        .map((x) => String(x || "").trim())
        .filter(Boolean)
        .join(", ");
    }

    if (metricsChanged || s.attendanceRecorded !== false || s.marksRecorded !== false) {
      const r = await riskFor(db, s);
      s.riskLevel = r.riskLevel;
      s.confidenceScore = r.confidenceScore;
      s.aiDescription = r.analysis.description;
      s.aiRecommendations = r.analysis.recommendations;

      const cfg = settingsOf(db);
      if (
        metricsChanged &&
        cfg.autoWarningSms !== false &&
        (s.riskLevel === "High" || (s.riskLevel === "Medium" && prevRisk === "Low"))
      ) {
        await dispatchParentIssueAlerts(db, {
          student: s,
          subject: `Academic / Performance Alert (${s.riskLevel} Risk)`,
          subjectRw: "Uko umwana wanyu yiga",
          messageRw: RW_SMS.progress(s),
          alertKey: "performance",
          message: progressText(s),
          actorName: req.user?.name || "Class Teacher",
          actorRole: req.user?.role || "TEACHER",
          ipAddress: req.ip || "127.0.0.1",
        });
      }
    }

    writeDb(db);
    emitChange(req, "student_change", { id: s.id });
    if (hasParentEdit) emitChange(req, "parent_change", { studentId: s.id });
    return res.status(200).json({ success: true, student: enrichStudentDetail(db, s).student });
  });
  router.delete("/students/:id", protect, can("REGISTER_STUDENTS"), (req, res) => {
    const db = readDb();
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      return res.status(403).json({ success: false, message: "Only School Administrators can remove students." });
    }
    db.students = db.students.filter((x) => x.id !== req.params.id);
    writeDb(db);
    return res.status(200).json({ success: true, message: "Student removed." });
  });
  router.post("/students/:id/re-run-analyzer", protect, async (req, res) => {
    const db = readDb();
    const s = db.students.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ success: false, message: "Student not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessStudent(db, req.user, s.id)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned student." });
    }
    // Nothing recorded stays empty; it is never filled in as 100.
    for (const key of ["disciplineScore", "feesPaidPercent"]) {
      const value = req.body?.[key];
      if (value === undefined) continue;
      if (value !== null && !(Number.isFinite(value) && value >= 0 && value <= 100)) {
        return res.status(400).json({ success: false, message: "Use a number from 0 to 100." });
      }
      s[key] = value;
    }
    const r = await riskFor(db, s);
    s.riskLevel = r.riskLevel;
    s.confidenceScore = r.confidenceScore;
    s.aiDescription = r.analysis.description;
    s.aiRecommendations = r.analysis.recommendations;
    writeDb(db);
    emitChange(req, "student_change", { id: s.id });
    return res.status(200).json({
      success: true,
      message: "Early-warning indicators recalculated.",
      student: enrichStudentDetail(db, s).student,
    });
  });
  router.post("/students/:id/review-warning", protect, can("RECORD_INTERVENTIONS"), async (req, res) => {
    const db = readDb();
    const s = db.students.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ success: false, message: "Student not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessStudent(db, req.user, s.id)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned student." });
    }
    const { note = "" } = req.body || {};
    const notifyParent = Boolean(req.body?.notifyParent) && mayMessageParents(db, req);
    s.warningReviewed = true;
    s.warningReviewedBy = req.user?.name || "Class Teacher";
    s.warningReviewedAt = new Date().toISOString().slice(0, 10);

    let dispatched = { phones: [], emails: [], smsDispatched: false, emailDispatched: false };
    if (notifyParent) {
      dispatched = await dispatchParentIssueAlerts(db, {
        student: s,
        subject: `Early Warning Alert (${s.riskLevel} Risk)`,
        subjectRw: "Uko umwana wanyu yiga",
        messageRw: note ? null : RW_SMS.progress(s),
        message:
          note || progressText(s),
        actorName: req.user?.name || "Class Teacher",
        actorRole: req.user?.role || "TEACHER",
        ipAddress: req.ip || "127.0.0.1",
      });
    }
    const parentNotified = dispatched.smsDispatched || dispatched.emailDispatched;

    const channels = [
      dispatched.phones.length ? `SMS to ${dispatched.phones.join(", ")}` : null,
      dispatched.emails.length ? `Email to ${dispatched.emails.join(", ")}` : null,
    ].filter(Boolean);

    const inv = {
      id: `int-${Date.now()}`,
      studentId: s.id,
      studentName: s.name,
      teacherName: req.user?.name || "Class Teacher",
      type: notifyParent ? "Teacher Warning Review & Parent Alert" : "Teacher Warning Review",
      note:
        note ||
        `Reviewed ${s.riskLevel} risk alert (attendance ${attendanceText(s)}, marks ${marksText(s)}).${channels.length ? ` Notified via ${channels.join(" & ")}.` : ""
        }`,
      status: parentNotified ? "Parent Notified" : "Reviewed",
      date: new Date().toISOString().slice(0, 10),
    };
    db.interventions.unshift(inv);
    appendAuditLog(db, {
      user: req.user?.name || "Teacher",
      role: req.user?.role || "TEACHER",
      action: `${inv.type} for ${s.name}`,
      category: notifyParent ? "NOTIFICATIONS" : "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "student_change", { id: s.id });
    if (parentNotified) emitChange(req, "parent_change", { studentId: s.id });
    return res.status(200).json({
      success: true,
      message: channels.length
        ? `Warning reviewed and queued ${channels.join(" and ")} for ${s.name}.`
        : `Warning marked as reviewed by ${s.warningReviewedBy}.`,
      notifiedPhones: dispatched.phones,
      notifiedEmails: dispatched.emails,
      student: s,
      intervention: inv,
    });
  });
  router.post("/students/:id/intervene", protect, can("RECORD_INTERVENTIONS"), async (req, res) => {
    const db = readDb();
    const s = db.students.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ success: false, message: "Student not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessStudent(db, req.user, s.id)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned student." });
    }
    const issueType = req.body.type || "Academic Support & Guidance";
    const issueNote = req.body.note || "Scheduled parent outreach and academic support.";
    const dispatched =
      req.body.notifyParent === false || !mayMessageParents(db, req)
        ? { phones: [], emails: [], smsDispatched: false, emailDispatched: false }
        : await dispatchParentIssueAlerts(db, {
          student: s,
          subject: issueType,
          message: issueNote,
          actorName: req.user?.name || "Class Teacher",
          actorRole: req.user?.role || "TEACHER",
          ipAddress: req.ip || "127.0.0.1",
        });

    const inv = {
      id: `int-${Date.now()}`,
      studentId: s.id,
      studentName: s.name,
      teacherName: req.user?.name || "Class Teacher",
      type: issueType,
      moduleId: req.body.moduleId || undefined,
      note: issueNote,
      status: dispatched.smsDispatched || dispatched.emailDispatched ? "Parent Notified" : req.body.status || "Logged",
      date: req.body.date || new Date().toISOString().slice(0, 10),
    };
    db.interventions.unshift(inv);
    writeDb(db);
    emitChange(req, "student_change", { id: s.id });
    if (dispatched.smsDispatched || dispatched.emailDispatched) emitChange(req, "parent_change", { studentId: s.id });
    return res.status(201).json({
      success: true,
      notifiedPhones: dispatched.phones,
      notifiedEmails: dispatched.emails,
      intervention: inv,
    });
  });

  // ANNOUNCEMENTS
  router.get("/announcements", protect, (req, res) => {
    const statusFilter = String(req.query.status || "all");
    const cacheKey = `${req.user?.role || "GUEST"}:${statusFilter}`;
    const cached = announcementsListCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    let list = [...(db.announcements || [])];
    if (statusFilter !== "all") {
      list = list.filter((a) => String(a.status || "").toLowerCase() === statusFilter.toLowerCase());
    }
    const payload = { success: true, count: list.length, announcements: list };
    announcementsListCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json({ ...payload, cached: false });
  });
  router.post("/announcements", protect, can("PUBLISH_ANNOUNCEMENTS"), (req, res) => {
    const db = readDb();
    const title = String(req.body?.title || "").trim();
    const message = String(req.body?.message || req.body?.content || "").trim();
    if (!title || !message) {
      return res.status(400).json({ success: false, message: "Announcement title and message are required." });
    }
    const isTeacher = req.user?.role === "TEACHER";
    const ann = {
      id: `ann-${Date.now()}`,
      title,
      message,
      sender: req.user?.name || "Staff Member",
      senderId: req.user?.id || null,
      senderRole: req.user?.role || "STAFF",
      campus: req.body?.campus || req.user?.campus || "All",
      targetClass: req.body?.targetClass || null,
      priority: req.body?.priority || "normal",
      status: isTeacher ? "pending" : (req.body?.status || "approved"),
      date: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    };
    db.announcements.unshift(ann);
    writeDb(db);
    emitChange(req, "announcement_change", { id: ann.id });
    return res.status(201).json({ success: true, announcement: ann });
  });
  router.put("/announcements/:id", protect, can("PUBLISH_ANNOUNCEMENTS"), (req, res) => {
    const db = readDb();
    const ann = db.announcements.find((a) => a.id === req.params.id);
    if (!ann) return res.status(404).json({ success: false, message: "Announcement not found." });
    if (
      req.user?.role === "TEACHER" &&
      ann.senderId !== req.user.id &&
      ann.sender !== req.user.name
    ) {
      return res.status(403).json({ success: false, message: "Access denied: You can only edit your own notices." });
    }
    if (req.body?.title !== undefined) ann.title = String(req.body.title).trim();
    if (req.body?.message !== undefined) ann.message = String(req.body.message).trim();
    if (req.body?.targetClass !== undefined) ann.targetClass = req.body.targetClass || null;
    if (req.body?.priority !== undefined) ann.priority = req.body.priority || "normal";
    if (req.user?.role !== "TEACHER" && req.body?.status !== undefined) {
      ann.status = req.body.status;
    }
    writeDb(db);
    emitChange(req, "announcement_change", { id: ann.id });
    return res.status(200).json({ success: true, announcement: ann });
  });
  router.patch("/announcements/:id/approve", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), can("PUBLISH_ANNOUNCEMENTS"), (req, res) => {
    const db = readDb();
    const ann = db.announcements.find((a) => a.id === req.params.id);
    if (!ann) return res.status(404).json({ success: false, message: "Announcement not found." });
    ann.status = "approved";
    ann.approvedBy = req.user?.name || "School Administrator (Head Teacher)";
    writeDb(db);
    emitChange(req, "announcement_change", { id: ann.id });
    return res.status(200).json({ success: true, message: "Announcement approved.", announcement: ann });
  });
  router.delete("/announcements/:id", protect, can("PUBLISH_ANNOUNCEMENTS"), (req, res) => {
    const db = readDb();
    const ann = db.announcements.find((a) => a.id === req.params.id);
    if (!ann) return res.status(404).json({ success: false, message: "Announcement not found." });
    if (
      req.user?.role === "TEACHER" &&
      ann.senderId !== req.user.id &&
      ann.sender !== req.user.name
    ) {
      return res.status(403).json({ success: false, message: "Access denied: You can only delete your own notices." });
    }
    db.announcements = db.announcements.filter((a) => a.id !== req.params.id);
    writeDb(db);
    emitChange(req, "announcement_change");
    return res.status(200).json({ success: true, message: "Deleted." });
  });

  // ATTENDANCE (supports Present, Absent, Late, Excused + history + authorized updates)
  router.get("/attendance/sessions", protect, (req, res) => {
    const modId = req.query.moduleId || "all";
    const cacheKey = `sess:${req.user?.id || "anon"}:${req.user?.role || "GUEST"}:${modId}`;
    const cached = attendanceListCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    if (req.query.moduleId && req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, req.query.moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const assignedIds = getAssignedModuleIds(db, req.user);
    const sessions = req.query.moduleId
      ? db.sessions.filter((s) => s.moduleId === req.query.moduleId)
      : db.sessions.filter((s) => assignedIds.includes(s.moduleId));
    const payload = { success: true, cached: false, sessions };
    attendanceListCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json(payload);
  });
  router.post("/attendance/sessions", protect, can("RECORD_DAILY_ATTENDANCE"), (req, res) => {
    const db = readDb();
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, req.body?.moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const session = { id: `sess-${Date.now()}`, ...req.body, createdBy: req.user?.name || "Teacher" };
    db.sessions.push(session);
    writeDb(db);
    emitChange(req, "attendance_change", { moduleId: req.body?.moduleId, sessionId: session.id });
    return res.status(201).json({ success: true, session });
  });
  router.get("/attendance/register", protect, (req, res) => {
    const modId = req.query.moduleId || "all";
    const cacheKey = `reg:${req.user?.id || "anon"}:${req.user?.role || "GUEST"}:${modId}`;
    const cached = attendanceListCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < TEACHER_CACHE_TTL_MS) {
      return res.status(200).json({ ...cached.payload, cached: true });
    }

    const db = readDb();
    if (req.query.moduleId && req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, req.query.moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const records = (db.attendanceRecords || []).filter((r) => !req.query.moduleId || r.moduleId === req.query.moduleId);
    const registerMap = {};
    records.forEach((rec) => {
      const map = rec.attendanceMap || {};
      Object.entries(map).forEach(([studentId, status]) => {
        if (!registerMap[studentId]) registerMap[studentId] = {};
        registerMap[studentId][rec.sessionId] = status;
      });
    });
    const payload = { success: true, cached: false, register: registerMap, history: records };
    attendanceListCache.set(cacheKey, { ts: Date.now(), payload });
    return res.status(200).json(payload);
  });
  /** The days a student was absent in the same term as `date`, oldest first. */
  const absentDaysInTerm = (db, studentId, date) => {
    const dateOf = new Map((db.sessions || []).map((s) => [s.id, s.date]));
    const termId = termOf(db, date)?.id;
    const days = new Set();
    for (const rec of db.attendanceRecords || []) {
      if (rec.attendanceMap?.[studentId] !== "absent") continue;
      const day = dateOf.get(rec.sessionId) || String(rec.updatedAt || "").slice(0, 10);
      if (day && termOf(db, day)?.id === termId) days.add(day);
    }
    return [...days].sort();
  };

  /** A corrected register withdraws messages that have not left yet (for example during quiet hours). */
  const withdrawAbsenceMessages = (db, corrected) => {
    for (const [studentId, dates] of corrected) {
      for (const date of dates) {
        if (absentDaysInTerm(db, studentId, date).includes(date)) continue; // still absent in another subject
        const isWaiting = (l) => l.studentId === studentId && l.absenceDate === date && l.status === "queued";
        if (!(db.notificationLogs || []).some(isWaiting)) continue;
        db.notificationLogs = db.notificationLogs.filter((l) => !isWaiting(l));
        db.interventions = (db.interventions || []).filter((i) => !(i.studentId === studentId && i.absenceDate === date));
      }
    }
  };

  const recomputeModuleAttendance = async (
    db,
    moduleId,
    {
      newlyAbsentDatesByStudent = new Map(),
      correctedDatesByStudent = new Map(),
      actorName = "Class Teacher",
      actorRole = "TEACHER",
      ipAddress = "127.0.0.1",
    } = {}
  ) => {
    const cfg = settingsOf(db);
    const modObj = (db.modules || []).find((m) => m.id === moduleId);
    if (!Array.isArray(db.interventions)) db.interventions = [];
    withdrawAbsenceMessages(db, correctedDatesByStudent);

    // A parent who was just told about an absence does not need a second message about the percentage.
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const toldOfAbsenceRecently = (studentId) =>
      (db.notificationLogs || []).some((l) => l.studentId === studentId && l.absenceDate && Date.parse(l.createdAt) > weekAgo);

    let alertsTriggered = 0;
    let summonsTriggered = 0;
    const notifiedStudents = [];

    for (const stu of db.students) {
      if (
        stu.moduleId !== moduleId &&
        !db.enrollments.some((e) => e.studentId === stu.id && e.moduleId === moduleId)
      ) {
        continue;
      }

      const own = computeAttendance(db, stu.id, moduleId);
      const overall = computeAttendance(db, stu.id);

      if (overall) {
        stu.attendanceRecorded = true;
        stu.attendance = overall.attendance;
        stu.missedDays = overall.missedDays;
        stu.attendanceFromRecords = true;
        const risk = await riskFor(db, stu);
        stu.riskLevel = risk.riskLevel;
        stu.confidenceScore = risk.confidenceScore;
        stu.aiDescription = risk.analysis.description;
      } else {
        stu.attendanceRecorded = false;
        stu.attendanceFromRecords = false;
        stu.attendance = 0;
        stu.missedDays = 0;
        const risk = await riskFor(db, stu);
        stu.riskLevel = risk.riskLevel;
        stu.confidenceScore = risk.confidenceScore;
        stu.aiDescription = risk.analysis.description;
      }

      // Absence messages do not depend on the current term: parents must hear about every absence.
      const newDates = [...(newlyAbsentDatesByStudent.get(stu.id) || [])].sort();
      const who = { student: stu, actorName, actorRole, ipAddress };
      const className = modObj?.name || moduleId;

      if (newDates.length > 0) {
        const date = newDates.at(-1);
        const days = absentDaysInTerm(db, stu.id, date);
        // First absence: tell the parent. From the second day on: ask the parent to come to school.
        const summons = days.length >= 2;
        const disp = await dispatchParentIssueAlerts(db, {
          ...who,
          subject: summons
            ? `Please come to school: ${stu.name} was absent ${days.length} days`
            : `${stu.name} was absent on ${date}`,
          subjectRw: summons
            ? `Turabasaba kuza ku ishuri: ${stu.name} yasibye iminsi ${days.length}`
            : `${stu.name} ntiyageze ku ishuri ku wa ${date}`,
          messageRw: summons ? RW_SMS.summons(stu.name, date, days.length) : RW_SMS.absence(stu.name, date),
          message: summons
            ? `G.S NYAGATARE: Your child ${stu.name} was absent on ${date} (${days.length} days this term). Please come to school to explain why.`
            : `G.S NYAGATARE: Your child ${stu.name} was absent from school on ${date}. Please tell us the reason.`,
          details: summons ? `Iminsi yasibye / Absent on: ${days.join(", ")}` : "",
          absenceDate: date,
          // Several subjects can mark the same day; the parent needs one message.
          alertKey: `absence:${date}`,
          repeatAfterDays: 400,
        });
        if (disp.smsDispatched || disp.emailDispatched) alertsTriggered += 1;
        if (disp.repeated) continue;
        notifiedStudents.push({ studentId: stu.id, studentName: stu.name, summons, absentDays: days.length, ...disp });

        if (summons) {
          summonsTriggered += 1;
          if (!db.interventions.some((i) => i.studentId === stu.id && i.absenceDate === date)) {
            db.interventions.unshift({
              id: `int-summons-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              studentId: stu.id,
              studentName: stu.name,
              teacherName: actorName,
              absenceDate: date,
              type: "School Visit Request (Repeated Absence)",
              note: `Parent asked to come to school after ${days.length} absences this term (${days.join(", ")}).`,
              status: disp.smsDispatched || disp.emailDispatched ? "Parent Notified" : "Pending Contact",
              date: new Date().toISOString().slice(0, 10),
              createdAt: new Date().toISOString(),
            });
          }
        }
      } else if (
        own &&
        cfg.autoWarningSms !== false &&
        own.attendance < Number(cfg.attendanceLimit || 80) &&
        !toldOfAbsenceRecently(stu.id)
      ) {
        const disp = await dispatchParentIssueAlerts(db, {
          ...who,
          subject: `Attendance Alert (${own.attendance}%)`,
          subjectRw: `Ubwitabire (${own.attendance}%)`,
          messageRw: RW_SMS.attendance(stu.name, className, own.attendance, Number(cfg.attendanceLimit || 80)),
          alertKey: `attendance:${moduleId}`,
          message: `G.S NYAGATARE: Your child ${stu.name} has ${own.attendance}% attendance in ${className}, below the school limit of ${Number(cfg.attendanceLimit || 80)}%. Please contact the school.`,
        });
        if (disp.smsDispatched || disp.emailDispatched) alertsTriggered += 1;
      }
    }
    return { alertsTriggered, summonsTriggered, notifiedStudents };
  };

  const saveOrUpdateAttendance = async (req, res) => {
    const db = readDb();
    const { moduleId, sessionId, attendanceMap = {}, note = "" } = req.body || {};
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, moduleId)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Cannot modify attendance outside your assigned classes/subjects.",
      });
    }
    if (!Array.isArray(db.attendanceRecords)) db.attendanceRecords = [];
    const cleanedMap = {};
    Object.entries(attendanceMap || {}).forEach(([stuId, st]) => {
      if (st && ["present", "absent", "late", "excused"].includes(String(st).toLowerCase())) {
        cleanedMap[stuId] = String(st).toLowerCase();
      }
    });

    const existingIdx = db.attendanceRecords.findIndex(
      (r) => r.moduleId === moduleId && r.sessionId === sessionId
    );
    const isUpdate = existingIdx >= 0;
    const prevMap = isUpdate ? db.attendanceRecords[existingIdx].attendanceMap || {} : {};
    const targetSess = (db.sessions || []).find((s) => s.id === sessionId);
    const sessDate = targetSess?.date || new Date().toISOString().slice(0, 10);

    const newlyAbsentDatesByStudent = new Map();
    Object.entries(cleanedMap).forEach(([stuId, st]) => {
      if (st === "absent" && (!isUpdate || prevMap[stuId] !== "absent")) {
        if (!newlyAbsentDatesByStudent.has(stuId)) newlyAbsentDatesByStudent.set(stuId, new Set());
        newlyAbsentDatesByStudent.get(stuId).add(sessDate);
      }
    });
    const correctedDatesByStudent = new Map(
      Object.keys(prevMap)
        .filter((stuId) => prevMap[stuId] === "absent" && cleanedMap[stuId] !== "absent")
        .map((stuId) => [stuId, new Set([sessDate])])
    );

    const entry = {
      id: isUpdate ? db.attendanceRecords[existingIdx].id : `att-${Date.now()}`,
      moduleId,
      sessionId,
      attendanceMap: cleanedMap,
      note,
      updatedBy: req.user?.name || "Teacher",
      updatedAt: new Date().toISOString(),
    };
    if (isUpdate) {
      db.attendanceRecords[existingIdx] = entry;
    } else {
      db.attendanceRecords.unshift(entry);
    }

    const { alertsTriggered, summonsTriggered, notifiedStudents } = await recomputeModuleAttendance(
      db,
      moduleId,
      {
        newlyAbsentDatesByStudent,
        correctedDatesByStudent,
        actorName: req.user?.name || "Class Teacher",
        actorRole: req.user?.role || "TEACHER",
        ipAddress: req.ip || "127.0.0.1",
      }
    );

    appendAuditLog(db, {
      user: req.user?.name || "Teacher",
      role: req.user?.role || "TEACHER",
      action: `${isUpdate ? "Updated" : "Recorded"} daily attendance register for module ${moduleId}`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "attendance_change", { moduleId, sessionId });
    emitChange(req, "student_change");
    if (alertsTriggered > 0 || summonsTriggered > 0) emitChange(req, "parent_change");
    return res.status(200).json({
      success: true,
      alertsTriggered,
      summonsTriggered,
      notifiedStudents,
      message: `${isUpdate ? "Attendance record updated." : "Daily attendance register saved."}${alertsTriggered > 0 ? ` Queued alert(s) to ${alertsTriggered} parent(s).` : ""}${summonsTriggered > 0 ? ` Requested ${summonsTriggered} parent(s) to visit school (absent more than once this term).` : ""}${outsideTermNote(db, [sessDate])}`,
      record: entry,
    });
  };

  router.delete("/attendance/sessions/:id", protect, can("RECORD_DAILY_ATTENDANCE"), async (req, res) => {
    const db = readDb();
    const sessIdx = (db.sessions || []).findIndex((s) => s.id === req.params.id);
    if (sessIdx < 0) {
      return res.status(404).json({ success: false, message: "Attendance session not found." });
    }
    const targetSess = db.sessions[sessIdx];
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, targetSess.moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    db.sessions.splice(sessIdx, 1);
    db.attendanceRecords = (db.attendanceRecords || []).filter((r) => r.sessionId !== targetSess.id);
    await recomputeModuleAttendance(db, targetSess.moduleId);
    writeDb(db);
    emitChange(req, "attendance_change", { moduleId: targetSess.moduleId, sessionId: targetSess.id });
    emitChange(req, "student_change");
    return res.status(200).json({ success: true, message: "Attendance session deleted." });
  });

  const saveMonthlyAttendance = async (req, res) => {
    const db = readDb();
    const { moduleId, records = [] } = req.body || {};
    if (!moduleId || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ success: false, message: "Please provide moduleId and attendance records." });
    }
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, moduleId)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Cannot modify attendance outside your assigned classes/subjects.",
      });
    }
    if (!Array.isArray(db.sessions)) db.sessions = [];
    if (!Array.isArray(db.attendanceRecords)) db.attendanceRecords = [];

    const correctedDatesByStudent = new Map();
    const newlyAbsentDatesByStudent = new Map();
    let savedSessionsCount = 0;
    const savedDates = [];

    for (const item of records) {
      const dateStr = String(item?.date || "").trim();
      let targetSession = item?.sessionId
        ? db.sessions.find((s) => s.id === item.sessionId && s.moduleId === moduleId)
        : null;
      if (!targetSession && dateStr) {
        targetSession = db.sessions.find((s) => s.moduleId === moduleId && s.date === dateStr);
      }
      if (!targetSession) {
        if (!dateStr) continue;
        targetSession = {
          id: `sess-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          moduleId,
          name: String(item?.sessionName || `Roll Call (${dateStr})`).trim(),
          date: dateStr,
          createdBy: req.user?.name || "Teacher",
        };
        db.sessions.push(targetSession);
      }

      const effDate = targetSession.date || dateStr || new Date().toISOString().slice(0, 10);
      savedDates.push(effDate);
      const cleanedMap = {};
      Object.entries(item?.attendanceMap || {}).forEach(([stuId, st]) => {
        if (st && ["present", "absent", "late", "excused"].includes(String(st).toLowerCase())) {
          cleanedMap[stuId] = String(st).toLowerCase();
        }
      });

      const existingIdx = db.attendanceRecords.findIndex(
        (r) => r.moduleId === moduleId && r.sessionId === targetSession.id
      );
      const prevMap = existingIdx >= 0 ? db.attendanceRecords[existingIdx].attendanceMap || {} : {};
      Object.entries(cleanedMap).forEach(([stuId, st]) => {
        if (st === "absent" && prevMap[stuId] !== "absent") {
          if (!newlyAbsentDatesByStudent.has(stuId)) newlyAbsentDatesByStudent.set(stuId, new Set());
          newlyAbsentDatesByStudent.get(stuId).add(effDate);
        }
      });
      Object.keys(prevMap).forEach((stuId) => {
        if (prevMap[stuId] !== "absent" || cleanedMap[stuId] === "absent") return;
        if (!correctedDatesByStudent.has(stuId)) correctedDatesByStudent.set(stuId, new Set());
        correctedDatesByStudent.get(stuId).add(effDate);
      });

      if (Object.keys(cleanedMap).length === 0) {
        if (existingIdx >= 0) db.attendanceRecords.splice(existingIdx, 1);
      } else {
        const entry = {
          id: existingIdx >= 0 ? db.attendanceRecords[existingIdx].id : `att-${Date.now()}-${savedSessionsCount}`,
          moduleId,
          sessionId: targetSession.id,
          attendanceMap: cleanedMap,
          note: String(item?.note || "").trim(),
          updatedBy: req.user?.name || "Teacher",
          updatedAt: new Date().toISOString(),
        };
        if (existingIdx >= 0) {
          db.attendanceRecords[existingIdx] = entry;
        } else {
          db.attendanceRecords.unshift(entry);
        }
      }
      savedSessionsCount += 1;
    }

    const { alertsTriggered, summonsTriggered, notifiedStudents } = await recomputeModuleAttendance(
      db,
      moduleId,
      {
        newlyAbsentDatesByStudent,
        correctedDatesByStudent,
        actorName: req.user?.name || "Class Teacher",
        actorRole: req.user?.role || "TEACHER",
        ipAddress: req.ip || "127.0.0.1",
      }
    );
    appendAuditLog(db, {
      user: req.user?.name || "Teacher",
      role: req.user?.role || "TEACHER",
      action: `Saved ${savedSessionsCount} attendance day(s) for module ${moduleId}`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "attendance_change", { moduleId });
    emitChange(req, "student_change");
    if (alertsTriggered > 0 || summonsTriggered > 0) emitChange(req, "parent_change");

    const updatedSessions = db.sessions.filter((s) => s.moduleId === moduleId);
    const updatedRecords = db.attendanceRecords.filter((r) => r.moduleId === moduleId);
    const registerMap = {};
    updatedRecords.forEach((rec) => {
      Object.entries(rec.attendanceMap || {}).forEach(([studentId, status]) => {
        if (!registerMap[studentId]) registerMap[studentId] = {};
        registerMap[studentId][rec.sessionId] = status;
      });
    });

    return res.status(200).json({
      success: true,
      alertsTriggered,
      summonsTriggered,
      notifiedStudents,
      savedSessionsCount,
      message: `Saved attendance across ${savedSessionsCount} day(s).${alertsTriggered > 0 ? ` Queued alert(s) to ${alertsTriggered} parent(s).` : ""}${summonsTriggered > 0 ? ` Requested ${summonsTriggered} parent(s) to visit school (absent more than once this term).` : ""}${outsideTermNote(db, savedDates)}`,
      sessions: updatedSessions,
      register: registerMap,
      history: updatedRecords,
    });
  };
  // What happened to the message for every student absent on one day, including why none was sent.
  /** Messages to parents with their delivery result, newest first. */
  router.get("/notifications", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const logs = readDb().notificationLogs || [];
    const counts = { all: logs.length };
    logs.forEach((l) => { counts[l.status] = (counts[l.status] || 0) + 1; });
    const status = String(req.query.status || "all");
    const messages = logs
      .filter((l) => status === "all" || l.status === status)
      .slice(0, 200)
      .map(({ id, channel, status: result, studentName, recipients, message, error, createdAt }) => ({
        id, channel, status: result, studentName, recipients: recipients || [], message, error: error || null, createdAt,
      }));
    return res.status(200).json({ success: true, counts, messages, delivery: { smsReady: isSmsConfigured(), emailReady: isEmailConfigured() } });
  });

  router.get("/attendance/messages", protect, (req, res) => {
    const { moduleId, date } = req.query;
    const db = readDb();
    if (!canTeacherAccessModule(db, req.user, moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const cfg = settingsOf(db);
    const sessionIds = new Set((db.sessions || []).filter((s) => s.moduleId === moduleId && s.date === date).map((s) => s.id));
    const absentIds = new Set(
      (db.attendanceRecords || [])
        .filter((r) => r.moduleId === moduleId && sessionIds.has(r.sessionId))
        .flatMap((r) => Object.keys(r.attendanceMap || {}).filter((id) => r.attendanceMap[id] === "absent"))
    );
    const messages = db.students.filter((s) => absentIds.has(s.id)).map((s) => {
      const parent = (db.parents || []).find((p) => p.id === s.parentId || p.studentId === s.id) || null;
      const contacts = collectParentContacts(s, parent);
      const logs = (db.notificationLogs || []).filter((l) => l.studentId === s.id && l.absenceDate === date);
      const state = (channel, reason) => {
        const log = logs.find((l) => l.channel === channel);
        if (log) return { status: log.status, to: log.recipients, error: log.error || null };
        return { status: "none", reason: reason || "Not sent" };
      };
      const days = absentDaysInTerm(db, s.id, date);
      return {
        studentId: s.id,
        name: s.name,
        absentDays: days.length,
        summons: logs.length ? /come to school/i.test(logs[0].subject) : days.length >= 2,
        sms: state("SMS",
          !contacts.phones.some(normalizePhone) ? "No parent phone saved"
            : parent?.smsConsent === false ? "Parent refused SMS"
              : cfg.smsEnabled === false ? "SMS is turned off" : ""),
        email: state("EMAIL", !contacts.emails.length ? "No parent email saved" : cfg.emailEnabled === false ? "Email is turned off" : ""),
      };
    });
    return res.status(200).json({ success: true, messages, smsWaiting: isQuietTime(cfg), smsResumesAt: cfg.quietHoursEnd });
  });

  router.post("/attendance/monthly-register", protect, can("RECORD_DAILY_ATTENDANCE"), saveMonthlyAttendance);
  router.put("/attendance/monthly-register", protect, can("RECORD_DAILY_ATTENDANCE"), saveMonthlyAttendance);

  router.post("/attendance/register", protect, can("RECORD_DAILY_ATTENDANCE"), saveOrUpdateAttendance);
  router.put("/attendance/register", protect, can("RECORD_DAILY_ATTENDANCE"), saveOrUpdateAttendance);

  // CLASS ASSESSMENTS & MARKS (Quiz, Test, Mid-Term, Final Exam with custom Max Marks)
  const ASSESSMENT_TYPES = new Set(["quiz", "test", "midterm", "final_exam"]);

  const recomputeModuleAssessments = async (
    db,
    moduleId,
    { resetEmptyToUnrecorded = false, actorName = "Class Teacher", actorRole = "TEACHER", ipAddress = "127.0.0.1" } = {}
  ) => {
    const modObj = (db.modules || []).find((m) => m.id === moduleId);
    if (!modObj) return 0;
    const cfg = settingsOf(db);
    let alertsTriggered = 0;

    for (const stu of db.students) {
      if (
        stu.moduleId !== moduleId &&
        !(db.enrollments || []).some((e) => e.studentId === stu.id && e.moduleId === moduleId)
      ) {
        continue;
      }

      const overall = computeOverallMarks(db, stu);
      const own = overall?.perModule.find((x) => x.moduleId === moduleId)?.marks || null;
      const prevRisk = stu.riskLevel;

      if (overall) {
        stu.marksRecorded = true;
        stu.cat = overall.cat;
        stu.exam = overall.exam;
        stu.avgGrade = overall.avgGrade;
        stu.assessmentsSummary = overall.summary;
      } else if (resetEmptyToUnrecorded || stu.assessmentsSummary?.length) {
        stu.marksRecorded = false;
        stu.cat = 0;
        stu.exam = 0;
        stu.avgGrade = 0;
        stu.assessmentsSummary = [];
      } else {
        continue;
      }

      const r = await riskFor(db, stu);
      stu.riskLevel = r.riskLevel;
      stu.confidenceScore = r.confidenceScore;
      stu.aiDescription = r.analysis.description;
      stu.aiRecommendations = r.analysis.recommendations;

      if (
        own &&
        cfg.autoWarningSms !== false &&
        (own.avgGrade < Number(cfg.gpaWarningLimit || 60) ||
          stu.riskLevel === "High" ||
          (stu.riskLevel === "Medium" && prevRisk === "Low"))
      ) {
        const disp = await dispatchParentIssueAlerts(db, {
          student: stu,
          subject: `Academic Marks Alert (${modObj?.code || moduleId})`,
          subjectRw: `Amanota (${modObj?.code || moduleId})`,
          messageRw: RW_SMS.marks(stu.name, modObj?.name || moduleId, own.avgGrade),
          alertKey: `marks:${moduleId}`,
          message: `G.S NYAGATARE: Your child ${stu.name} has ${own.avgGrade}% in ${modObj?.name || moduleId}. Please follow up and contact the teacher.`,
          actorName,
          actorRole,
          ipAddress,
        });
        if (disp.smsDispatched || disp.emailDispatched) alertsTriggered += 1;
      }
    }

    return alertsTriggered;
  };

  router.get("/marks/assessments", protect, (req, res) => {
    const modId = req.query.moduleId;
    if (!modId) {
      return res.status(400).json({ success: false, message: "moduleId is required." });
    }
    const db = readDb();
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, modId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const assessments = [...(db.assessments || [])]
      .filter((a) => a.moduleId === modId)
      .sort((a, b) => String(b.date || b.updatedAt || "").localeCompare(String(a.date || a.updatedAt || "")));
    return res.status(200).json({
      success: true,
      assessments: assessments.map((a) => {
        const term = termOf(db, a.date);
        return { ...a, termLabel: term ? termLabel(term) : null };
      }),
    });
  });

  router.get("/marks/support", protect, can("VIEW_EARLY_WARNINGS"), (req, res) => {
    const db = readDb();
    if (!canTeacherAccessModule(db, req.user, req.query.moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const term = currentTerm(db);
    return res.status(200).json({
      success: true,
      passMark: passMarkOf(db),
      termLabel: term ? termLabel(term) : null,
      students: supportList(db, req.query.moduleId),
    });
  });

  const saveAssessmentMarks = async (req, res) => {
    const db = readDb();
    const { id, moduleId, type = "quiz", title = "", maxMarks, date, scores = {}, disciplineMap = {} } = req.body || {};
    if (!moduleId) {
      return res.status(400).json({ success: false, message: "Class/Subject (moduleId) is required." });
    }
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const cleanType = ASSESSMENT_TYPES.has(String(type).toLowerCase())
      ? String(type).toLowerCase()
      : "quiz";
    const maxNum = Number(maxMarks);
    if (!Number.isFinite(maxNum) || maxNum <= 0 || maxNum > 1000) {
      return res.status(400).json({ success: false, message: "Maximum marks must be between 1 and 1000." });
    }

    if (!Array.isArray(db.assessments)) db.assessments = [];
    const defaultLabelMap = {
      quiz: "Quiz",
      test: "Test",
      midterm: "Mid-Term Exam",
      final_exam: "Final Exam",
    };
    const existingIdx = id ? db.assessments.findIndex((a) => a.id === id && a.moduleId === moduleId) : -1;
    const prevScores = existingIdx >= 0 ? db.assessments[existingIdx].scores || {} : {};
    const mergedScores = { ...prevScores };

    Object.entries(scores || {}).forEach(([stuId, rawVal]) => {
      if (rawVal === "" || rawVal === null || rawVal === undefined) {
        delete mergedScores[stuId];
        return;
      }
      const n = Number(rawVal);
      if (Number.isFinite(n)) {
        mergedScores[stuId] = Math.min(maxNum, Math.max(0, n));
      }
    });

    Object.entries(disciplineMap || {}).forEach(([stuId, disc]) => {
      const stu = db.students.find((s) => s.id === stuId);
      if (stu && disc) stu.discipline = String(disc);
    });

    const entry = {
      id: existingIdx >= 0 ? db.assessments[existingIdx].id : `ass-${Date.now()}`,
      moduleId,
      type: cleanType,
      title: String(title || "").trim() || defaultLabelMap[cleanType],
      maxMarks: maxNum,
      date: String(date || "").trim() || new Date().toISOString().slice(0, 10),
      scores: mergedScores,
      updatedBy: req.user?.name || "Teacher",
      updatedAt: new Date().toISOString(),
    };

    if (existingIdx >= 0) {
      db.assessments[existingIdx] = entry;
    } else {
      db.assessments.unshift(entry);
    }

    const alertsTriggered = await recomputeModuleAssessments(db, moduleId, {
      actorName: req.user?.name || "Class Teacher",
      actorRole: req.user?.role || "TEACHER",
      ipAddress: req.ip || "127.0.0.1",
    });

    appendAuditLog(db, {
      user: req.user?.name || "Teacher",
      role: req.user?.role || "TEACHER",
      action: `${existingIdx >= 0 ? "Updated" : "Saved"} ${entry.title} (/${entry.maxMarks}) for module ${moduleId}`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "student_change", { moduleId });
    emitChange(req, "module_change", { id: moduleId });
    if (alertsTriggered > 0) emitChange(req, "parent_change", { moduleId });

    const assessments = [...db.assessments]
      .filter((a) => a.moduleId === moduleId)
      .sort((a, b) => String(b.date || b.updatedAt || "").localeCompare(String(a.date || a.updatedAt || "")));
    const needSupport = supportList(db, moduleId).filter((s) => s.level === "support").length;

    return res.status(200).json({
      success: true,
      assessment: entry,
      assessments,
      alertsTriggered,
      message: `Saved ${entry.title} (max ${entry.maxMarks} marks) for ${Object.keys(mergedScores).length} learner(s).${needSupport > 0 ? ` ${needSupport} may need extra support.` : ""}${alertsTriggered > 0 ? ` Queued ${alertsTriggered} parent alert(s).` : ""}${outsideTermNote(db, [entry.date])}`,
    });
  };
  router.post("/marks/assessments", protect, can("ENTER_ACADEMIC_MARKS"), saveAssessmentMarks);
  router.put("/marks/assessments", protect, can("ENTER_ACADEMIC_MARKS"), saveAssessmentMarks);

  router.delete("/marks/assessments/:id", protect, can("ENTER_ACADEMIC_MARKS"), async (req, res) => {
    const db = readDb();
    const idx = (db.assessments || []).findIndex((a) => a.id === req.params.id);
    if (idx < 0) {
      return res.status(404).json({ success: false, message: "Assessment not found." });
    }
    const target = db.assessments[idx];
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, target.moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    db.assessments.splice(idx, 1);
    await recomputeModuleAssessments(db, target.moduleId, {
      resetEmptyToUnrecorded: true,
      actorName: req.user?.name || "Class Teacher",
      actorRole: req.user?.role || "TEACHER",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "student_change", { moduleId: target.moduleId });
    emitChange(req, "module_change", { id: target.moduleId });
    return res.status(200).json({ success: true, message: "Assessment deleted and class averages updated." });
  });

  // PUBLIC CONTACT INFO & VISITOR INQUIRY + HEAD TEACHER INBOX / SETTINGS
  router.get("/contact/info", (_req, res) => {
    const db = readDb();
    return res.status(200).json({
      success: true,
      contactInfo: { ...DEFAULT_CONTACT_INFO, ...(db.contactInfo || {}) },
    });
  });

  router.put("/contact/info", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const { address, phone, email, website, officeHours } = req.body || {};
    const db = readDb();
    db.contactInfo = {
      address: String(address ?? db.contactInfo?.address ?? DEFAULT_CONTACT_INFO.address).trim(),
      phone: String(phone ?? db.contactInfo?.phone ?? DEFAULT_CONTACT_INFO.phone).trim(),
      email: String(email ?? db.contactInfo?.email ?? DEFAULT_CONTACT_INFO.email).trim(),
      website: String(website ?? db.contactInfo?.website ?? DEFAULT_CONTACT_INFO.website).trim(),
      officeHours: String(officeHours ?? db.contactInfo?.officeHours ?? DEFAULT_CONTACT_INFO.officeHours).trim(),
    };
    appendAuditLog(db, {
      user: req.user?.name || "Head Teacher",
      role: req.user?.role || "CAMPUS_ADMIN",
      action: "Updated public school contact information",
      category: "SETTINGS",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "contact_info_change", db.contactInfo);
    return res.status(200).json({
      success: true,
      message: "School contact information updated successfully.",
      contactInfo: db.contactInfo,
    });
  });

  router.post("/contact", (req, res) => {
    const { fullName, phone, email, subject, message } = req.body || {};
    if (!fullName || !message) {
      return res.status(400).json({ success: false, message: "Full Name and Message are required." });
    }
    const db = readDb();
    if (!Array.isArray(db.contactMessages)) db.contactMessages = [];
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
    db.contactMessages.unshift(entry);
    appendAuditLog(db, {
      user: entry.fullName,
      role: "VISITOR",
      action: `Submitted Contact Us message: "${entry.subject}"`,
      category: "NOTIFICATIONS",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "contact_message_change", { id: entry.id });
    return res.status(201).json({
      success: true,
      message: "Message received! G.S NYAGATARE administration will respond shortly.",
      contact: entry,
    });
  });

  router.get("/contact/messages", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (_req, res) => {
    const db = readDb();
    const list = Array.isArray(db.contactMessages) ? db.contactMessages : [];
    const unreadCount = list.filter((m) => (m.status || "Unread") === "Unread").length;
    return res.status(200).json({
      success: true,
      count: list.length,
      unreadCount,
      messages: list,
    });
  });

  router.patch("/contact/messages/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const msg = (db.contactMessages || []).find((m) => m.id === req.params.id);
    if (!msg) {
      return res.status(404).json({ success: false, message: "Contact message not found." });
    }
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
    appendAuditLog(db, {
      user: req.user?.name || "Head Teacher",
      role: req.user?.role || "CAMPUS_ADMIN",
      action: `Updated contact message from ${msg.fullName} (${msg.status})`,
      category: "NOTIFICATIONS",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "contact_message_change", { id: msg.id });
    return res.status(200).json({ success: true, message: "Message updated.", contact: msg });
  });

  router.delete("/contact/messages/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const exists = (db.contactMessages || []).some((m) => m.id === req.params.id);
    if (!exists) {
      return res.status(404).json({ success: false, message: "Contact message not found." });
    }
    db.contactMessages = db.contactMessages.filter((m) => m.id !== req.params.id);
    writeDb(db);
    emitChange(req, "contact_message_change");
    return res.status(200).json({ success: true, message: "Message deleted." });
  });

  return router;
}
