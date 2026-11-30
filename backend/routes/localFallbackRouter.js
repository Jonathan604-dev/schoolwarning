import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import fs from "fs";
import path from "path";
import { protect, authorize } from "../middleware/auth.js";
import { calculateStudentRisk } from "../services/riskAnalysisService.js";
import { DEFAULT_SYSTEM_SETTINGS, DEFAULT_ROLES_MATRIX } from "./settingsRoutes.js";

const DB_FILE = path.join(process.cwd(), ".local-db.json");
const JWT_SECRET = process.env.JWT_SECRET || "uk_retention_intelligence_secret_key_2026";
const SERVER_BOOT_TIME = Date.now();

function defaultPermsForRole(role) {
  const found = DEFAULT_ROLES_MATRIX.find((r) => r.role === String(role || "").toUpperCase());
  return found ? [...found.permissions] : [];
}

function hasExtraAccess(db, reqUser) {
  if (!reqUser) return false;
  if (reqUser.role !== "TEACHER") return true;
  const fullUser = db.users.find((u) => u.id === reqUser.id);
  const perms = fullUser?.permissions || [];
  return perms.includes("ACCESS_ALL_CLASSES");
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

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "30d" });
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
        permissions: defaultPermsForRole("SUPER_ADMIN"),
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
        permissions: defaultPermsForRole("CAMPUS_ADMIN"),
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
        permissions: defaultPermsForRole("CAMPUS_ADMIN"),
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
        permissions: defaultPermsForRole("TEACHER"),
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
        permissions: defaultPermsForRole("TEACHER"),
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
    retentionMonthlyTrend: [
      { month: "Jan", retentionRate: 98.2, highRiskFlags: 2 },
      { month: "Feb", retentionRate: 97.5, highRiskFlags: 3 },
      { month: "Mar", retentionRate: 96.1, highRiskFlags: 4 },
      { month: "Apr", retentionRate: 95.8, highRiskFlags: 3 },
      { month: "May", retentionRate: 96.4, highRiskFlags: 1 },
    ],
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

function readDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
      let changed = false;
      if (!parsed.systemSettings) {
        parsed.systemSettings = { ...DEFAULT_SYSTEM_SETTINGS };
        changed = true;
      }
      if (!Array.isArray(parsed.rolesMatrix)) {
        parsed.rolesMatrix = DEFAULT_ROLES_MATRIX;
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
          if (!Array.isArray(u.permissions) || u.permissions.length === 0) {
            u.permissions = defaultPermsForRole(u.role);
            changed = true;
          }
        });
        if (!parsed.users.some((u) => u.id === "user-teacher-2")) {
          const seedT2 = createInitialDb().users.find((u) => u.id === "user-teacher-2");
          if (seedT2) {
            parsed.users.push(seedT2);
            changed = true;
          }
        }
      }
      if (Array.isArray(parsed.modules)) {
        const m2 = parsed.modules.find((m) => m.id === "m2");
        if (m2 && m2.createdBy === "user-teacher") {
          m2.createdBy = "user-teacher-2";
          m2.teacherId = "user-teacher-2";
          m2.teacherName = "Sandrine Ingabire";
          changed = true;
        }
      }
      if (changed) writeDb(parsed);
      return parsed;
    }
  } catch {
    // Re-seed if corrupted
  }
  const initial = createInitialDb();
  writeDb(initial);
  return initial;
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function emitChange(req, type, payload = {}) {
  const io = req.app?.get("io");
  if (io) io.emit("db_change", { type, ...payload });
}

export function createLocalFallbackRouter() {
  const router = express.Router();

  // AUTH
  router.post("/auth/login", async (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Please provide both email and password." });
    }
    const db = readDb();
    const user = db.users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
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
    appendAuditLog(db, {
      user: user.name,
      role: user.role,
      action: `Signed in to G.S NYAGATARE portal`,
      category: "AUTH",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    const payload = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      campus: user.campus,
      department: user.department,
    };
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: signToken(payload),
      user: {
        ...payload,
        phone: user.phone,
        avatar: user.avatar_url,
        status: user.status || "active",
        permissions: user.permissions || defaultPermsForRole(user.role),
        isFirstLogin: user.is_first_login,
      },
    });
  });

  router.get("/auth/me", protect, (req, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User profile not found." });
    return res.status(200).json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        campus: user.campus,
        department: user.department,
        phone: user.phone,
        avatar: user.avatar_url,
        isFirstLogin: user.is_first_login,
      },
    });
  });

  router.put("/auth/profile", protect, (req, res) => {
    const db = readDb();
    const user = db.users.find((u) => u.id === req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (req.body.name) user.name = req.body.name;
    if (req.body.phone) user.phone = req.body.phone;
    if (req.body.avatar) user.avatar_url = req.body.avatar;
    writeDb(db);
    return res.status(200).json({
      success: true,
      message: "Profile updated.",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        campus: user.campus,
        department: user.department,
        phone: user.phone,
        avatar: user.avatar_url,
      },
    });
  });

  router.put("/auth/change-password", protect, async (req, res) => {
    const { newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters." });
    }
    const db = readDb();
    const user = db.users.find((u) => u.id === req.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    user.password_hash = await bcrypt.hash(newPassword, 10);
    user.is_first_login = false;
    writeDb(db);
    return res.status(200).json({ success: true, message: "Password updated." });
  });

  // ANALYTICS
  router.get("/analytics/superadmin-dashboard", protect, (_req, res) => {
    const db = readDb();
    const high = db.students.filter((s) => s.riskLevel === "High").length;
    const med = db.students.filter((s) => s.riskLevel === "Medium").length;
    const low = db.students.filter((s) => s.riskLevel === "Low").length;
    const avgGrade = db.students.length
      ? Number((db.students.reduce((a, s) => a + Number(s.avgGrade || 0), 0) / db.students.length).toFixed(1))
      : 0;
    const activeUsers = db.users.filter((u) => (u.status || "active") === "active").length;
    const deactivatedUsers = db.users.filter((u) => (u.status || "active") !== "active").length;
    const schoolAdminsCount = db.users.filter((u) => u.role === "CAMPUS_ADMIN").length;
    const teachersCount = db.users.filter((u) => u.role === "TEACHER").length;
    const sysAdminsCount = db.users.filter((u) => u.role === "SUPER_ADMIN").length;
    const cfg = db.systemSettings || DEFAULT_SYSTEM_SETTINGS;

    return res.status(200).json({
      success: true,
      stats: {
        totalCampuses: db.campuses.length,
        totalAdmins: schoolAdminsCount,
        schoolAdminsCount,
        teachersCount,
        sysAdminsCount,
        totalTeachers: teachersCount,
        totalUsers: db.users.length,
        activeUsers,
        deactivatedUsers,
        totalStudents: db.students.length,
        atRiskStudents: high + med,
        totalModules: db.modules.length,
        totalAuditEvents: (db.auditLogs || []).length,
        securityWarnings: (db.auditLogs || []).filter((l) => l.severity === "warning").length,
        systemUptimeSeconds: Math.floor((Date.now() - SERVER_BOOT_TIME) / 1000),
        databaseMode: "Local Persistent Store",
        smsGatewayStatus: cfg.smsEnabled ? "Connected" : "Disabled",
        emailGatewayStatus: cfg.emailEnabled ? "Connected" : "Disabled",
        securityStatus: cfg.maintenanceMode ? "Maintenance" : "Protected",
      },
      riskByCampus: db.campuses.map((c) => ({
        campus: c.name,
        code: c.code,
        total: db.students.length,
        atRisk: high + med,
      })),
      riskDistribution: [
        { name: "High Risk", value: high },
        { name: "Medium Risk", value: med },
        { name: "Low Risk", value: low },
      ],
      campusAvgMarks: db.campuses.map((c) => ({ campus: c.name, code: c.code, avg: avgGrade })),
      recentActivity: (db.auditLogs || []).slice(0, 15),
      enrollmentTrend: db.retentionMonthlyTrend.map((m, i) => ({
        month: m.month,
        students: Math.max(1, db.students.length - (4 - i)),
      })),
    });
  });

  router.get("/analytics/dashboard", protect, (_req, res) => {
    const db = readDb();
    const total = db.students.length;
    const avgAtt = total ? Number((db.students.reduce((a, s) => a + Number(s.attendance), 0) / total).toFixed(1)) : 0;
    const avgGrd = total ? Number((db.students.reduce((a, s) => a + Number(s.avgGrade), 0) / total).toFixed(1)) : 0;
    const cfg = { ...DEFAULT_SYSTEM_SETTINGS, ...(db.systemSettings || {}) };
    const parents = db.parents || [];
    const responsiveParents = parents.filter((p) => p.engagementStatus === "Responsive" || (p.feedback || []).length > 0).length;
    const smsSentTotal = parents.reduce((sum, p) => sum + Number(p.smsSentCount || 0), 0);
    const repeatedAbsencesCount = db.students.filter((s) => Number(s.attendance) < Number(cfg.attendanceLimit || 80)).length;

    return res.status(200).json({
      success: true,
      data: {
        summary: {
          totalStudents: total,
          averageAttendance: avgAtt,
          averageGrade: avgGrd,
          activeInterventions: db.interventions.length,
          repeatedAbsencesCount,
          thresholds: {
            attendanceLimit: Number(cfg.attendanceLimit || 80),
            gpaWarningLimit: Number(cfg.gpaWarningLimit || 60),
            repeatedAbsenceDays: Number(cfg.repeatedAbsenceDays || 3),
          },
          parentEngagement: {
            totalParents: parents.length,
            smsSentTotal,
            responsiveParents,
            engagementRate: parents.length ? Math.round((responsiveParents / parents.length) * 100) : 0,
          },
        },
        riskDistribution: [
          { name: "High Risk", value: db.students.filter((s) => s.riskLevel === "High").length, color: "#EF4444" },
          { name: "Medium Risk", value: db.students.filter((s) => s.riskLevel === "Medium").length, color: "#F59E0B" },
          { name: "Low Risk", value: db.students.filter((s) => s.riskLevel === "Low").length, color: "#10B981" },
        ],
        departmentBreakdown: db.departments.map((d) => {
          const ds = db.students.filter((s) => s.department === d.name);
          return {
            department: d.name,
            total: ds.length,
            highRisk: ds.filter((s) => s.riskLevel === "High").length,
            avgAttendance: ds.length ? Number((ds.reduce((a, s) => a + s.attendance, 0) / ds.length).toFixed(1)) : 0,
            avgGrade: ds.length ? Number((ds.reduce((a, s) => a + s.avgGrade, 0) / ds.length).toFixed(1)) : 0,
          };
        }),
        retentionMonthlyTrend: db.retentionMonthlyTrend,
        recentRiskIncidents: db.students
          .filter((s) => s.riskLevel !== "Low")
          .map((s) => ({
            id: s.id,
            studentName: s.name,
            reason: s.attendance < 80 ? `Attendance at ${s.attendance}%` : `Average grade at ${s.avgGrade}%`,
            risk: s.riskLevel,
            date: s.createdAt.slice(0, 10),
          })),
      },
    });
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
  router.get("/users", protect, (req, res) => {
    const db = readDb();
    const role = req.query.role ? String(req.query.role).toUpperCase() : null;
    const users = db.users
      .filter((u) => !role || role === "ALL" || u.role === role)
      .map(({ password_hash: _ph, ...u }) => ({
        ...u,
        status: u.status || "active",
        permissions: u.permissions || defaultPermsForRole(u.role),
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
    if (db.users.some((u) => u.email.toLowerCase() === String(email).trim().toLowerCase())) {
      return res.status(400).json({ success: false, message: "An account with this email already exists." });
    }
    const normalizedRole = String(role || "CAMPUS_ADMIN").toUpperCase();
    const hash = await bcrypt.hash(password || "Admin@123", 10);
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
      permissions: Array.isArray(permissions) ? permissions : defaultPermsForRole(normalizedRole),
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
    if (name !== undefined) user.name = name;
    if (email !== undefined) user.email = String(email).trim().toLowerCase();
    if (phone !== undefined) user.phone = phone;
    if (campus !== undefined) user.campus = campus;
    if (department !== undefined) user.department = department;
    if (role !== undefined) user.role = String(role).toUpperCase();
    if (status !== undefined) user.status = status;
    if (Array.isArray(permissions)) user.permissions = permissions;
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
    user.password_hash = await bcrypt.hash(req.body.password || "Admin@123", 10);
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
      settings: { ...DEFAULT_SYSTEM_SETTINGS, ...(db.systemSettings || {}) },
      rolesMatrix: Array.isArray(db.rolesMatrix) ? db.rolesMatrix : DEFAULT_ROLES_MATRIX,
    });
  });
  router.put("/settings", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const { settings, rolesMatrix } = req.body || {};
    if (settings) {
      db.systemSettings = { ...DEFAULT_SYSTEM_SETTINGS, ...(db.systemSettings || {}), ...settings };
    }
    if (Array.isArray(rolesMatrix)) {
      db.rolesMatrix = rolesMatrix;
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
  router.post("/settings/test-sms", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const { phone = "+250 788 000 001", senderId = db.systemSettings?.smsSenderId || "GS-NYAGATARE" } = req.body || {};
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: `Tested SMS Gateway (${senderId}) -> ${phone}`,
      category: "NOTIFICATIONS",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    return res.status(200).json({
      success: true,
      message: `SMS Gateway check passed (${senderId} -> ${phone}).`,
    });
  });
  router.post("/settings/test-email", protect, authorize("SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const { email = db.systemSettings?.emailFromAddress || "alerts@gsnyagatare.rw" } = req.body || {};
    appendAuditLog(db, {
      user: req.user?.name || "Super Administrator",
      role: req.user?.role || "SUPER_ADMIN",
      action: `Tested Email Relay configuration (${email})`,
      category: "NOTIFICATIONS",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    return res.status(200).json({
      success: true,
      message: `Email relay check passed for ${email}.`,
    });
  });
  router.patch("/settings/thresholds", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const { attendanceLimit, gpaWarningLimit, repeatedAbsenceDays, autoWarningSms } = req.body || {};
    db.systemSettings = {
      ...DEFAULT_SYSTEM_SETTINGS,
      ...(db.systemSettings || {}),
      ...(attendanceLimit !== undefined ? { attendanceLimit: Number(attendanceLimit) } : {}),
      ...(gpaWarningLimit !== undefined ? { gpaWarningLimit: Number(gpaWarningLimit) } : {}),
      ...(repeatedAbsenceDays !== undefined ? { repeatedAbsenceDays: Number(repeatedAbsenceDays) } : {}),
      ...(autoWarningSms !== undefined ? { autoWarningSms: Boolean(autoWarningSms) } : {}),
    };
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
          String(p.studentName || "").toLowerCase().includes(q)
      );
    }
    return res.status(200).json({ success: true, count: parents.length, parents });
  });
  router.post("/parents", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const { name, phone, email, relationship, residence, preferredLanguage, studentId } = req.body || {};
    if (!name || !phone) {
      return res.status(400).json({ success: false, message: "Parent/Guardian name and phone are required." });
    }
    const student = db.students.find((s) => s.id === studentId);
    const parent = {
      id: `par-${Date.now()}`,
      name,
      phone,
      email: email || "",
      relationship: relationship || "Parent",
      residence: residence || "Nyagatare Sector",
      preferredLanguage: preferredLanguage || "RW",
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
  router.put("/parents/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const parent = (db.parents || []).find((p) => p.id === req.params.id);
    if (!parent) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
    Object.assign(parent, req.body);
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
  router.delete("/parents/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    db.parents = (db.parents || []).filter((p) => p.id !== req.params.id);
    writeDb(db);
    emitChange(req, "parent_change");
    return res.status(200).json({ success: true, message: "Parent/Guardian deleted." });
  });
  router.post("/parents/:id/sms", protect, (req, res) => {
    const db = readDb();
    const parent = (db.parents || []).find((p) => p.id === req.params.id);
    if (!parent) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
    if (req.user?.role === "TEACHER" && (!parent.studentId || !canTeacherAccessStudent(db, req.user, parent.studentId))) {
      return res.status(403).json({ success: false, message: "Access denied: Parent belongs to an unassigned student." });
    }
    parent.smsSentCount = Number(parent.smsSentCount || 0) + 1;
    parent.lastContacted = new Date().toISOString().slice(0, 10);
    if (parent.engagementStatus === "Pending Reply") parent.engagementStatus = "Contacted";
    appendAuditLog(db, {
      user: req.user?.name || "School Staff",
      role: req.user?.role || "TEACHER",
      action: `Dispatched SMS to ${parent.name} (${parent.phone}) regarding ${parent.studentName}`,
      category: "NOTIFICATIONS",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "parent_change", { id: parent.id });
    return res.status(200).json({
      success: true,
      message: `SMS sent to ${parent.name} (${parent.phone}).`,
      parent,
    });
  });
  router.post("/parents/:id/feedback", protect, (req, res) => {
    const db = readDb();
    const parent = (db.parents || []).find((p) => p.id === req.params.id);
    if (!parent) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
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
  router.post("/parents/:id/reply", protect, (req, res) => {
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
    let logs = [...(db.auditLogs || [])];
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
  router.post("/departments", protect, (req, res) => {
    const db = readDb();
    const dept = { id: `dept-${Date.now()}`, ...req.body, campus: req.body.campus || "Nyagatare" };
    db.departments.push(dept);
    writeDb(db);
    emitChange(req, "department_change", { id: dept.id });
    return res.status(201).json({ success: true, department: dept });
  });
  router.put("/departments/:id", protect, (req, res) => {
    const db = readDb();
    const dept = db.departments.find((d) => d.id === req.params.id);
    if (!dept) return res.status(404).json({ success: false, message: "Department not found." });
    Object.assign(dept, req.body);
    writeDb(db);
    return res.status(200).json({ success: true, department: dept });
  });
  router.delete("/departments/:id", protect, (req, res) => {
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
    return res.status(200).json({ success: true, teacher: t, modules: db.modules.filter((m) => m.createdBy === t.id) });
  });
  router.post("/teachers", protect, async (req, res) => {
    const db = readDb();
    const teacher = {
      id: `user-t-${Date.now()}`,
      name: req.body.name,
      email: req.body.email,
      password_hash: await bcrypt.hash("Teach@123", 10),
      role: "TEACHER",
      campus: "Nyagatare",
      department: req.body.department || "Mathematics & Sciences",
      phone: req.body.phone || "+250 788 000 000",
      is_first_login: true,
      created_at: new Date().toISOString(),
    };
    db.users.push(teacher);
    writeDb(db);
    emitChange(req, "teacher_change", { id: teacher.id });
    return res.status(201).json({ success: true, teacher });
  });
  router.put("/teachers/:id", protect, (req, res) => {
    const db = readDb();
    const t = db.users.find((u) => u.id === req.params.id);
    if (!t) return res.status(404).json({ success: false, message: "Teacher not found." });
    Object.assign(t, req.body);
    writeDb(db);
    return res.status(200).json({ success: true, teacher: t });
  });
  router.delete("/teachers/:id", protect, (req, res) => {
    const db = readDb();
    db.users = db.users.filter((u) => u.id !== req.params.id);
    writeDb(db);
    return res.status(200).json({ success: true, message: "Teacher removed." });
  });

  router.get("/modules", protect, (req, res) => {
    const db = readDb();
    let list = [...db.modules];
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      list = list.filter((m) => m.teacherId === req.user.id || m.createdBy === req.user.id);
    }
    const modules = list.map((m) => {
      const enrolledIds = db.enrollments.filter((e) => e.moduleId === m.id).map((e) => e.studentId);
      const enrolledStudents = db.students.filter((s) => enrolledIds.includes(s.id) || s.moduleId === m.id);
      const assignedTeacher = db.users.find((u) => u.id === (m.teacherId || m.createdBy));
      return {
        ...m,
        teacherId: assignedTeacher?.id || m.teacherId || m.createdBy || null,
        teacherName: assignedTeacher?.name || m.teacherName || "Unassigned",
        enrolled: enrolledStudents.length,
        avgAttendance: enrolledStudents.length
          ? Number((enrolledStudents.reduce((a, s) => a + s.attendance, 0) / enrolledStudents.length).toFixed(1))
          : 100,
        avgGrade: enrolledStudents.length
          ? Number((enrolledStudents.reduce((a, s) => a + s.avgGrade, 0) / enrolledStudents.length).toFixed(1))
          : 0,
        atRisk: enrolledStudents.filter((s) => s.riskLevel === "High").length,
      };
    });
    return res.status(200).json({ success: true, modules });
  });
  router.post("/modules", protect, (req, res) => {
    const db = readDb();
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Only School Administrators can create classes/subjects unless extra permission is granted.",
      });
    }
    const assignedTeacher = db.users.find((u) => u.id === (req.body.teacherId || req.user.id));
    const mod = {
      id: `m-${Date.now()}`,
      ...req.body,
      teacherId: assignedTeacher?.id || req.body.teacherId || req.user.id,
      teacherName: assignedTeacher?.name || req.body.teacherName || "Class Teacher",
      createdBy: req.body.teacherId || req.user.id,
    };
    db.modules.push(mod);
    writeDb(db);
    emitChange(req, "module_change", { id: mod.id });
    return res.status(201).json({ success: true, module: mod });
  });
  router.put("/modules/:id", protect, (req, res) => {
    const db = readDb();
    const mod = db.modules.find((m) => m.id === req.params.id);
    if (!mod) return res.status(404).json({ success: false, message: "Module not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, mod.id)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: This subject/class is outside your assigned responsibilities.",
      });
    }
    Object.assign(mod, req.body);
    if (req.body.teacherId) {
      const assignedTeacher = db.users.find((u) => u.id === req.body.teacherId);
      mod.teacherId = req.body.teacherId;
      mod.teacherName = assignedTeacher?.name || mod.teacherName;
      mod.createdBy = req.body.teacherId;
    }
    writeDb(db);
    emitChange(req, "module_change", { id: mod.id });
    return res.status(200).json({ success: true, module: mod });
  });
  router.delete("/modules/:id", protect, (req, res) => {
    const db = readDb();
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Only School Administrators can remove classes/subjects.",
      });
    }
    db.modules = db.modules.filter((m) => m.id !== req.params.id);
    writeDb(db);
    return res.status(200).json({ success: true, message: "Module removed." });
  });

  // STUDENTS & ENROLLMENT & INTERVENTIONS
  router.post("/students/verify-enrollment", (req, res) => {
    const { regNo } = req.body || {};
    const db = readDb();
    const clean = String(regNo || "").trim().toLowerCase();
    const student = db.students.find(
      (s) => (s.regNo || "").toLowerCase() === clean || s.id.toLowerCase() === clean,
    );
    if (!student) return res.status(404).json({ success: false, message: "Student registration number not found." });
    const modules = db.modules.map((m) => {
      const t = db.users.find((u) => u.id === m.createdBy);
      return { ...m, teacherName: t?.name || "Class Teacher" };
    });
    const enrolledModuleIds = db.enrollments.filter((e) => e.studentId === student.id).map((e) => e.moduleId);
    return res.status(200).json({ success: true, student, modules, enrolledModuleIds });
  });
  router.post("/students/enroll", (req, res) => {
    const { studentId, moduleIds = [] } = req.body || {};
    const db = readDb();
    db.enrollments = db.enrollments.filter((e) => e.studentId !== studentId);
    for (const mId of moduleIds) db.enrollments.push({ studentId, moduleId: mId });
    writeDb(db);
    return res.status(200).json({ success: true, message: "Self-enrollment updated." });
  });
  router.get("/students/interventions/recent", protect, (req, res) => {
    const db = readDb();
    let list = [...db.interventions];
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      list = list.filter((i) => canTeacherAccessStudent(db, req.user, i.studentId));
    }
    return res.status(200).json({ success: true, interventions: list });
  });
  router.post("/students/re-analyze-all", protect, async (req, res) => {
    const db = readDb();
    for (const s of db.students) {
      const r = await calculateStudentRisk(s.attendance, s.avgGrade, {
        disciplineScore: s.disciplineScore,
        feesPaidPercent: s.feesPaidPercent,
        level: s.level,
      });
      s.riskLevel = r.riskLevel;
      s.confidenceScore = r.confidenceScore;
      s.aiDescription = r.analysis.description;
      s.aiRecommendations = r.analysis.recommendations;
    }
    writeDb(db);
    emitChange(req, "student_change");
    return res.status(200).json({ success: true, message: "All student risk profiles recalculated." });
  });
  router.get("/students", protect, (req, res) => {
    const db = readDb();
    let list = [...db.students];
    if (req.user?.role === "TEACHER" && !hasExtraAccess(db, req.user)) {
      list = list.filter((s) => canTeacherAccessStudent(db, req.user, s.id));
    }
    if (req.query.search) {
      const q = String(req.query.search).toLowerCase();
      list = list.filter((s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q) || (s.regNo || "").toLowerCase().includes(q));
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
      list = list.filter((s) => s.moduleId === req.query.moduleId || enrolledIds.includes(s.id));
    }
    list = list.map((s) => {
      const mod = db.modules.find((m) => m.id === s.moduleId);
      return { ...s, courseCode: mod?.code, courseName: mod?.name };
    });
    return res.status(200).json({ success: true, count: list.length, students: list });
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
    const mod = db.modules.find((m) => m.id === s.moduleId);
    return res.status(200).json({
      success: true,
      student: {
        ...s,
        courseCode: mod?.code,
        courseName: mod?.name,
        interventions: db.interventions.filter((i) => i.studentId === s.id),
      },
    });
  });
  router.post("/students", protect, async (req, res) => {
    const db = readDb();
    const r = await calculateStudentRisk(Number(req.body.attendance || 90), Number(req.body.avgGrade || 75), {});
    const linkedParent = (db.parents || []).find((p) => p.id === req.body.parentId);
    const stu = {
      id: `stu-${Date.now()}`,
      name: req.body.name,
      email: req.body.email,
      department: req.body.department || "Mathematics & Sciences",
      attendance: Number(req.body.attendance || 90),
      avgGrade: Number(req.body.avgGrade || 75),
      riskLevel: r.riskLevel,
      confidenceScore: r.confidenceScore,
      moduleId: req.body.moduleId || "m1",
      cat: Number(req.body.cat || 30),
      exam: Number(req.body.exam || 45),
      discipline: req.body.discipline || "Good",
      level: req.body.level || "Senior 1",
      regNo: req.body.regNo || `GSN-2026-${db.students.length + 1}`,
      campus: "Nyagatare",
      disciplineScore: 82,
      feesPaidPercent: 75,
      parentId: linkedParent?.id || req.body.parentId || null,
      parentName: linkedParent?.name || req.body.parentName || null,
      parentPhone: linkedParent?.phone || req.body.parentPhone || null,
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
    writeDb(db);
    emitChange(req, "student_change", { id: stu.id });
    return res.status(201).json({ success: true, student: stu });
  });
  router.put("/students/:id", protect, async (req, res) => {
    const db = readDb();
    const s = db.students.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ success: false, message: "Student not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessStudent(db, req.user, s.id)) {
      return res.status(403).json({
        success: false,
        message: "Access denied: Cannot modify marks or records for unassigned students.",
      });
    }
    Object.assign(s, req.body);
    const r = await calculateStudentRisk(s.attendance, s.avgGrade, { disciplineScore: s.disciplineScore, feesPaidPercent: s.feesPaidPercent });
    s.riskLevel = r.riskLevel;
    s.confidenceScore = r.confidenceScore;
    s.aiDescription = r.analysis.description;
    s.aiRecommendations = r.analysis.recommendations;
    writeDb(db);
    emitChange(req, "student_change", { id: s.id });
    return res.status(200).json({ success: true, student: s });
  });
  router.delete("/students/:id", protect, (req, res) => {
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
    s.disciplineScore = Number(req.body.disciplineScore ?? s.disciplineScore);
    s.feesPaidPercent = Number(req.body.feesPaidPercent ?? s.feesPaidPercent);
    const r = await calculateStudentRisk(s.attendance, s.avgGrade, {
      disciplineScore: s.disciplineScore,
      feesPaidPercent: s.feesPaidPercent,
      level: s.level,
    });
    s.riskLevel = r.riskLevel;
    s.confidenceScore = r.confidenceScore;
    s.aiDescription = r.analysis.description;
    s.aiRecommendations = r.analysis.recommendations;
    writeDb(db);
    emitChange(req, "student_change", { id: s.id });
    return res.status(200).json({ success: true, message: "Early-warning indicators recalculated.", student: s });
  });
  router.post("/students/:id/review-warning", protect, (req, res) => {
    const db = readDb();
    const s = db.students.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ success: false, message: "Student not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessStudent(db, req.user, s.id)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned student." });
    }
    const { notifyParent = false, note = "" } = req.body || {};
    s.warningReviewed = true;
    s.warningReviewedBy = req.user?.name || "Class Teacher";
    s.warningReviewedAt = new Date().toISOString().slice(0, 10);

    let parentNotified = false;
    if (notifyParent && s.parentId) {
      const parent = (db.parents || []).find((p) => p.id === s.parentId);
      if (parent) {
        parent.smsSentCount = Number(parent.smsSentCount || 0) + 1;
        parent.lastContacted = new Date().toISOString().slice(0, 10);
        if (parent.engagementStatus === "Pending Reply") parent.engagementStatus = "Contacted";
        parentNotified = true;
      }
    }

    const inv = {
      id: `int-${Date.now()}`,
      studentId: s.id,
      studentName: s.name,
      teacherName: req.user?.name || "Class Teacher",
      type: notifyParent ? "Teacher Warning Review & Parent SMS" : "Teacher Warning Review",
      note: note || `Reviewed ${s.riskLevel} risk alert (${s.attendance}% att, ${s.avgGrade}% marks).${parentNotified ? " Parent notified via SMS." : ""}`,
      status: notifyParent ? "Parent Notified" : "Reviewed",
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
    return res.status(200).json({
      success: true,
      message: parentNotified
        ? `Warning reviewed and SMS notification dispatched to ${s.parentName || "parent"}.`
        : `Warning marked as reviewed by ${s.warningReviewedBy}.`,
      student: s,
      intervention: inv,
    });
  });
  router.post("/students/:id/intervene", protect, (req, res) => {
    const db = readDb();
    const s = db.students.find((x) => x.id === req.params.id);
    if (!s) return res.status(404).json({ success: false, message: "Student not found." });
    if (req.user?.role === "TEACHER" && !canTeacherAccessStudent(db, req.user, s.id)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned student." });
    }
    const inv = {
      id: `int-${Date.now()}`,
      studentId: s.id,
      studentName: s.name,
      teacherName: req.user?.name || "Class Teacher",
      type: req.body.type || "Academic Support & Guidance",
      note: req.body.note || "Scheduled parent outreach and academic support.",
      status: req.body.status || "Logged",
      date: req.body.date || new Date().toISOString().slice(0, 10),
    };
    db.interventions.unshift(inv);
    writeDb(db);
    emitChange(req, "student_change", { id: s.id });
    return res.status(201).json({ success: true, intervention: inv });
  });

  // ANNOUNCEMENTS
  router.get("/announcements", protect, (_req, res) => {
    const db = readDb();
    return res.status(200).json({ success: true, count: db.announcements.length, announcements: db.announcements });
  });
  router.post("/announcements", protect, (req, res) => {
    const db = readDb();
    const ann = {
      id: `ann-${Date.now()}`,
      title: req.body.title,
      message: req.body.message,
      sender: req.user.name,
      campus: req.body.campus || "All",
      status: req.body.status || "approved",
      date: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
    };
    db.announcements.unshift(ann);
    writeDb(db);
    return res.status(201).json({ success: true, announcement: ann });
  });
  router.put("/announcements/:id", protect, (req, res) => {
    const db = readDb();
    const ann = db.announcements.find((a) => a.id === req.params.id);
    if (!ann) return res.status(404).json({ success: false, message: "Announcement not found." });
    Object.assign(ann, req.body);
    writeDb(db);
    return res.status(200).json({ success: true, announcement: ann });
  });
  router.patch("/announcements/:id/approve", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), (req, res) => {
    const db = readDb();
    const ann = db.announcements.find((a) => a.id === req.params.id);
    if (!ann) return res.status(404).json({ success: false, message: "Announcement not found." });
    ann.status = "approved";
    ann.approvedBy = req.user?.name || "School Administrator (Head Teacher)";
    writeDb(db);
    return res.status(200).json({ success: true, message: "Announcement approved.", announcement: ann });
  });
  router.delete("/announcements/:id", protect, (req, res) => {
    const db = readDb();
    db.announcements = db.announcements.filter((a) => a.id !== req.params.id);
    writeDb(db);
    return res.status(200).json({ success: true, message: "Deleted." });
  });

  // ATTENDANCE (supports Present, Absent, Late, Excused + history + authorized updates)
  router.get("/attendance/sessions", protect, (req, res) => {
    const db = readDb();
    const modId = req.query.moduleId;
    if (modId && req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, modId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const assignedIds = getAssignedModuleIds(db, req.user);
    const sessions = modId
      ? db.sessions.filter((s) => s.moduleId === modId)
      : db.sessions.filter((s) => assignedIds.includes(s.moduleId));
    return res.status(200).json({ success: true, sessions });
  });
  router.post("/attendance/sessions", protect, (req, res) => {
    const db = readDb();
    if (req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, req.body?.moduleId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const session = { id: `sess-${Date.now()}`, ...req.body, createdBy: req.user?.name || "Teacher" };
    db.sessions.push(session);
    writeDb(db);
    return res.status(201).json({ success: true, session });
  });
  router.get("/attendance/register", protect, (req, res) => {
    const db = readDb();
    const modId = req.query.moduleId;
    if (modId && req.user?.role === "TEACHER" && !canTeacherAccessModule(db, req.user, modId)) {
      return res.status(403).json({ success: false, message: "Access denied: Unassigned class/subject." });
    }
    const records = (db.attendanceRecords || []).filter((r) => !modId || r.moduleId === modId);
    const registerMap = {};
    records.forEach((rec) => {
      const map = rec.attendanceMap || {};
      Object.entries(map).forEach(([studentId, status]) => {
        if (!registerMap[studentId]) registerMap[studentId] = {};
        registerMap[studentId][rec.sessionId] = status;
      });
    });
    return res.status(200).json({ success: true, register: registerMap, history: records });
  });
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
    const existingIdx = db.attendanceRecords.findIndex(
      (r) => r.moduleId === moduleId && r.sessionId === sessionId
    );
    const isUpdate = existingIdx >= 0;
    const entry = {
      id: isUpdate ? db.attendanceRecords[existingIdx].id : `att-${Date.now()}`,
      moduleId,
      sessionId,
      attendanceMap,
      note,
      updatedBy: req.user?.name || "Teacher",
      updatedAt: new Date().toISOString(),
    };
    if (isUpdate) {
      db.attendanceRecords[existingIdx] = entry;
    } else {
      db.attendanceRecords.unshift(entry);
    }

    // Recompute student attendance % and repeated absences across saved registers
    const modSessions = db.sessions.filter((s) => s.moduleId === moduleId).map((s) => s.id);
    for (const stu of db.students) {
      if (stu.moduleId !== moduleId && !db.enrollments.some((e) => e.studentId === stu.id && e.moduleId === moduleId)) {
        continue;
      }
      if (!attendanceMap[stu.id]) continue;
      let weighted = 0;
      let count = 0;
      let absentCount = 0;
      db.attendanceRecords
        .filter((r) => r.moduleId === moduleId && modSessions.includes(r.sessionId))
        .forEach((r) => {
          const st = r.attendanceMap?.[stu.id];
          if (!st) return;
          count++;
          if (st === "present" || st === "excused") weighted += 1;
          else if (st === "late") weighted += 0.75;
          else if (st === "absent") absentCount++;
        });
      if (count > 0) {
        stu.attendance = Math.round((weighted / count) * 100);
        stu.missedDays = absentCount;
        const risk = await calculateStudentRisk(stu.attendance, stu.avgGrade, {
          disciplineScore: stu.disciplineScore,
          feesPaidPercent: stu.feesPaidPercent,
          level: stu.level,
        });
        stu.riskLevel = risk.riskLevel;
        stu.confidenceScore = risk.confidenceScore;
        stu.aiDescription = risk.analysis.description;
      }
    }

    appendAuditLog(db, {
      user: req.user?.name || "Teacher",
      role: req.user?.role || "TEACHER",
      action: `${isUpdate ? "Updated" : "Recorded"} daily attendance register for module ${moduleId}`,
      category: "USER_MANAGEMENT",
      severity: "info",
      ipAddress: req.ip || "127.0.0.1",
    });
    writeDb(db);
    emitChange(req, "student_change");
    return res.status(200).json({
      success: true,
      message: isUpdate ? "Attendance record updated." : "Daily attendance register saved.",
      record: entry,
    });
  };
  router.post("/attendance/register", protect, saveOrUpdateAttendance);
  router.put("/attendance/register", protect, saveOrUpdateAttendance);

  // PUBLIC CONTACT MESSAGE INQUIRY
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
    return res.status(201).json({
      success: true,
      message: "Message received! G.S NYAGATARE administration will respond shortly.",
      contact: entry,
    });
  });

  return router;
}
