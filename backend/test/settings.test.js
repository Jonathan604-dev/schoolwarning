import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { seedExampleSchool } from "../test-support/exampleSchool.js";
import { upgradeSavedData } from "../utils/permissions.js";

// The real server on a fresh JSON store: settings and permissions must really do something.
const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "server.js");
const PORT = 5077;
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "gsn-settings-"));
let server;
let superAdmin;
let admin;
let teacher;
let modules;

const call = async (method, url, { token, body } = {}) => {
  const res = await fetch(`http://localhost:${PORT}/api${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, ...(await res.json()) };
};
const signIn = (email, password) => call("POST", "/auth/login", { body: { email, password } });
const save = (body) => call("PUT", "/settings", { token: superAdmin, body });
const payloadOf = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url"));

before(async () => {
  seedExampleSchool(cwd);
  server = spawn(process.execPath, [SERVER], {
    cwd,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...process.env, PORT, NODE_ENV: "test", DATABASE_URL: process.env.TEST_DATABASE_URL || "", STORAGE_MODE: "", JWT_SECRET: "test-secret", GROQ_API_KEY: "", AT_API_KEY: "", AT_USERNAME: "", EMAILJS_SERVICE_ID: "" },
  });
  for (let i = 0; ; i += 1) {
    const up = await fetch(`http://localhost:${PORT}/api/health`).then((r) => r.ok, () => false);
    if (up) break;
    assert.ok(i < 80, "the server starts");
    await new Promise((r) => setTimeout(r, 100));
  }
  superAdmin = (await signIn("superadmin@gsnyagatare.rw", "Admin@123")).token;
  admin = (await signIn("admin.nyagatare@gsnyagatare.rw", "Admin@123")).token;
  teacher = (await signIn("teacher@gsnyagatare.rw", "Teach@123")).token;
  modules = (await call("GET", "/modules", { token: teacher })).modules;
  assert.ok(superAdmin && admin && teacher && modules.length);
});
after(() => {
  server.kill();
  setTimeout(() => fs.rmSync(cwd, { recursive: true, force: true }), 300).unref();
});

test("a permission turned off for a role stops the action, and works again when turned on", async () => {
  const session = { moduleId: modules[0].id, name: "Roll call", date: "2026-10-01" };
  assert.equal((await call("POST", "/attendance/sessions", { token: teacher, body: session })).status, 201);

  const { rolesMatrix } = await call("GET", "/settings", { token: superAdmin });
  const without = rolesMatrix.map((r) =>
    r.role === "TEACHER" ? { ...r, permissions: [...r.permissions.filter((p) => p !== "RECORD_DAILY_ATTENDANCE"), "MANAGE_TEACHERS"] } : r);
  const saved = await save({ rolesMatrix: without });
  assert.ok(!saved.rolesMatrix.find((r) => r.role === "TEACHER").permissions.includes("MANAGE_TEACHERS"), "a teacher can never get an administrator permission");

  const refused = await call("POST", "/attendance/sessions", { token: teacher, body: session });
  assert.equal(refused.status, 403);
  assert.match(refused.message, /Record attendance/);
  assert.ok(!(await call("GET", "/auth/me", { token: teacher })).user.permissions.includes("RECORD_DAILY_ATTENDANCE"));

  await save({ rolesMatrix });
  assert.equal((await call("POST", "/attendance/sessions", { token: teacher, body: session })).status, 201);
});

test("a permission can be removed from one person only", async () => {
  const me = (await call("GET", "/auth/me", { token: teacher })).user;
  const update = (permissions) => call("PUT", `/users/${me.id}`, { token: superAdmin, body: { permissions } });
  await update(me.permissions.filter((p) => p !== "PUBLISH_ANNOUNCEMENTS"));
  const notice = { title: "Trip", message: "Friday" };
  assert.equal((await call("POST", "/announcements", { token: teacher, body: notice })).status, 403);
  assert.equal((await call("POST", "/announcements", { token: admin, body: notice })).status, 201);
  await update(me.permissions);
  assert.equal((await call("POST", "/announcements", { token: teacher, body: notice })).status, 201);
});

test("maintenance closes the system for teachers and students, not for administrators", async () => {
  await save({ settings: { maintenanceMode: true } });
  const blocked = await call("GET", "/students", { token: teacher });
  assert.equal(blocked.status, 503);
  assert.equal(blocked.code, "MAINTENANCE");
  assert.equal((await signIn("teacher@gsnyagatare.rw", "Teach@123")).status, 503);
  assert.equal((await call("POST", "/students/verify-enrollment", { body: {} })).status, 503);
  assert.equal((await call("GET", "/students", { token: admin })).status, 200);
  await save({ settings: { maintenanceMode: false } });
  assert.equal((await call("GET", "/students", { token: teacher })).status, 200);
});

test("password length, first login and sign-out time follow the settings", async () => {
  await save({ settings: { minPasswordLength: 12, requireFirstLoginReset: true, sessionTimeoutMinutes: 30 } });
  const person = { name: "New Teacher", email: "new@x.rw", phone: "0788000001" };
  const short = await call("POST", "/teachers", { token: admin, body: { ...person, password: "Short#123" } });
  assert.equal(short.status, 400);
  assert.match(short.message, /12 characters/);
  assert.equal((await call("POST", "/teachers", { token: admin, body: { ...person, password: "LongEnough#123" } })).status, 201);

  const first = await signIn("new@x.rw", "LongEnough#123");
  assert.equal(first.user.isFirstLogin, true);
  const { iat, exp } = payloadOf(first.token);
  assert.equal(exp - iat, 35 * 60, "30 minutes and a little extra");
  const renewed = await call("POST", "/auth/refresh", { token: first.token });
  assert.equal(renewed.user.id, first.user.id);
  assert.equal((await call("GET", "/auth/me", { token: renewed.token })).status, 200);

  await save({ settings: { requireFirstLoginReset: false } });
  assert.equal((await signIn("new@x.rw", "LongEnough#123")).user.isFirstLogin, false);
  await save({ settings: { minPasswordLength: 8, requireFirstLoginReset: true, sessionTimeoutMinutes: 60 } });
});

test("unknown or impossible settings are not stored", async () => {
  const res = await save({ settings: { minPasswordLength: 2, sessionTimeoutMinutes: "x", quietHoursStart: "99:00", nonsense: 1, maintenanceMode: "false" } });
  assert.equal(res.settings.minPasswordLength, 6);
  assert.equal(res.settings.sessionTimeoutMinutes, 60);
  assert.equal(res.settings.quietHoursStart, "21:00");
  assert.equal(res.settings.maintenanceMode, false);
  assert.ok(!("nonsense" in res.settings));
  await save({ settings: { minPasswordLength: 8 } });
});

test("nothing recorded is never shown as 0%", async () => {
  const created = await call("POST", "/modules", { token: admin, body: { code: "NEW1", name: "New class", level: "Senior 1" } });
  const student = await call("POST", "/students", { token: admin, body: { name: "No Records", email: "none@x.rw", moduleId: created.module.id } });
  assert.equal(student.status, 201);
  const mod = (await call("GET", "/modules", { token: admin })).modules.find((m) => m.id === created.module.id);
  assert.equal(mod.enrolled, 1);
  assert.equal(mod.avgAttendance, null);
  assert.equal(mod.avgGrade, null);
  const { data } = await call("GET", "/analytics/dashboard", { token: admin });
  assert.equal(data.performanceByModule.find((m) => m.label === "NEW1").avgGrade, null);

  const review = await call("POST", `/students/${student.student.id}/review-warning`, { token: admin, body: { notifyParent: false } });
  assert.doesNotMatch(review.intervention.note, /\b0%/);

  const refused = await call("DELETE", `/modules/${mod.id}`, { token: admin });
  assert.equal(refused.status, 409, "a class with students is not deleted");
  await call("DELETE", `/students/${student.student.id}`, { token: admin });
  assert.equal((await call("DELETE", `/modules/${mod.id}`, { token: admin })).status, 200);
});

test("conduct and fees stay empty until someone records them", async () => {
  const { student } = await call("POST", "/students", { token: admin, body: { name: "Conduct Case", email: "c@x.rw", moduleId: modules[0].id } });
  const run = (body) => call("POST", `/students/${student.id}/re-run-analyzer`, { token: admin, body });
  assert.equal((await run({})).student.disciplineScore ?? null, null);
  assert.equal((await run({ disciplineScore: 60, feesPaidPercent: null })).student.disciplineScore, 60);
  assert.equal((await run({ disciplineScore: 160 })).status, 400);
  assert.equal((await run({ disciplineScore: null })).student.disciplineScore, null);
});

test("removing a teacher leaves the class without a teacher", async () => {
  const t = await call("POST", "/teachers", { token: admin, body: { name: "Leaving", email: "leaving@x.rw", password: "Leaving#123" } });
  const m = await call("POST", "/modules", { token: admin, body: { code: "LV1", name: "Leaving class", level: "Senior 1", teacherId: t.teacher.id } });
  const detail = await call("GET", `/teachers/${t.teacher.id}`, { token: admin });
  assert.deepEqual([detail.teacher.studentsCount, detail.teacher.avgAttendance, detail.teacher.modules.length], [0, null, 1]);
  assert.equal((await call("DELETE", `/teachers/${t.teacher.id}`, { token: admin })).status, 200);
  const after = (await call("GET", "/modules", { token: admin })).modules.find((x) => x.id === m.module.id);
  assert.equal(after.teacherName, "Unassigned");
});

test("phone numbers are hidden in the log only when the setting is on", async () => {
  await call("POST", "/contact", { body: { fullName: "Visitor", message: "Hi", subject: "Call 0788123456" } });
  const found = async () => (await call("GET", "/logs", { token: superAdmin })).logs.find((l) => /Call/.test(l.action)).action;
  assert.match(await found(), /0788123456/);
  await save({ settings: { maskParentPhones: true } });
  assert.match(await found(), /\*\*\* \*\*\* 456/);
  assert.doesNotMatch(await found(), /0788123456/);
  await save({ settings: { maskParentPhones: false } });
});

test("messages that could not be sent are listed with the reason", async () => {
  const { student } = await call("POST", "/students", {
    token: admin, body: { name: "Message Case", email: "m@x.rw", moduleId: modules[0].id, fatherName: "Dad", fatherPhone: "0788123457" } });
  await call("POST", `/students/${student.id}/intervene`, { token: admin, body: { type: "Call", note: "Please call us" } });
  const list = await call("GET", "/notifications?status=not_configured", { token: admin });
  assert.ok(list.messages.some((m) => m.studentName === "Message Case" && m.channel === "SMS"));
  assert.equal(list.delivery.smsReady, false);
  await call("POST", `/students/${student.id}/review-warning`, { token: admin, body: { notifyParent: true } });
  const review = (await call("GET", "/notifications?status=not_configured", { token: admin })).messages.find((m) => /attendance not recorded yet/.test(m.message));
  assert.match(review.message, /ubwitabire ntiburandikwa, amanota ntarandikwa/, "missing results are explained in both languages");
  assert.equal((await call("GET", "/notifications", { token: teacher })).status, 403);
});

test("old saved permissions are upgraded once and keep the extra class access", () => {
  const db = { users: [{ role: "TEACHER", permissions: ["ACCESS_ALL_CLASSES"] }, { role: "PARENT", permissions: ["VIEW_OWN_CHILDREN"] }], campuses: [] };
  assert.equal(upgradeSavedData(db), true);
  assert.ok(db.users[0].permissions.includes("REGISTER_STUDENTS") && db.users[0].permissions.includes("ACCESS_ALL_CLASSES"));
  assert.deepEqual(db.users[1].permissions, ["VIEW_OWN_CHILDREN"]);
  assert.equal(upgradeSavedData(db), false);
});

test("example notices, logs and addresses are removed once; the school's own data stays", () => {
  const db = {
    permissionsVersion: 2,
    users: [{ role: "TEACHER", permissions: ["REGISTER_STUDENTS"] }],
    announcements: [
      { id: "ann-1", title: "Term 2 Parent-Teacher Support Meetings" }, { id: "ann-2", title: "Our own title" }, { id: "ann-9", title: "Real" },
    ],
    auditLogs: [{ id: "log-init-1" }, { id: "log-5" }],
    contactInfo: { email: "info@gsnyagatare.rw", website: "https://real.rw", phone: "+250788100100" },
    campuses: [{ email: "nyagatare@gsnyagatare.rw", website: "https://gsnyagatare.rw" }],
    students: [{ id: "stu-1" }],
  };
  assert.equal(upgradeSavedData(db), true);
  assert.deepEqual(db.announcements.map((a) => a.title), ["Our own title", "Real"]);
  assert.deepEqual(db.auditLogs.map((l) => l.id), ["log-5"]);
  assert.deepEqual(db.contactInfo, { email: "", website: "https://real.rw", phone: "+250788100100" });
  assert.deepEqual(db.campuses, [{ email: "", website: "" }]);
  assert.equal(db.students.length, 1);
  assert.deepEqual(db.users[0].permissions, ["REGISTER_STUDENTS"], "permissions chosen since the last version are kept");
  assert.equal(upgradeSavedData(db), false);
});

test("a new school starts empty and its first password must be changed", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gsn-new-"));
  const port = 5078;
  let output = "";
  const fresh = spawn(process.execPath, [SERVER], {
    cwd: dir, env: { ...process.env, PORT: port, NODE_ENV: "test", DATABASE_URL: "", STORAGE_MODE: "", JWT_SECRET: "test-secret" },
  });
  fresh.stdout.on("data", (d) => { output += d; });
  const api = async (method, url, body, token) => {
    const res = await fetch(`http://localhost:${port}/api${url}`, {
      method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body),
    });
    return { status: res.status, ...(await res.json()) };
  };
  try {
    for (let i = 0; i < 80; i += 1) {
      if (await fetch(`http://localhost:${port}/api/health`).then((r) => r.ok, () => false)) break;
      await new Promise((r) => { setTimeout(r, 100); });
    }
    const email = "superadmin@gsnyagatare.rw";
    assert.equal((await api("POST", "/auth/login", { email, password: "Admin@123" })).status, 401, "no public password");
    const password = output.match(/password (Gsn-\S+)/)[1];
    const session = await api("POST", "/auth/login", { email, password });
    assert.equal(session.user.isFirstLogin, true);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, ".local-db.json"), "utf8"));
    for (const list of ["students", "parents", "modules", "departments", "announcements", "interventions", "sessions", "assessments"]) {
      assert.deepEqual(saved[list], [], list);
    }
    assert.equal(saved.users.length, 1);
    assert.equal((await api("GET", "/analytics/superadmin-dashboard", null, session.token)).status, 200);
    assert.equal((await api("GET", "/analytics/dashboard", null, session.token)).status, 200);
  } finally {
    fresh.kill();
    await new Promise((r) => { setTimeout(r, 300); });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
