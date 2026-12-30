import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// Runs the real server against a fresh JSON store in a temporary folder,
// with a fake SMS provider, so school data and real phones are never touched.
const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "server.js");
const PORT = 5071;
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "gsn-test-"));
const smsSent = [];
let server;
let provider;
let admin;
let superAdmin;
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
const login = async (email, password) => (await call("POST", "/auth/login", { body: { email, password } })).token;
const until = async (check, what) => {
  for (let i = 0; i < 80; i += 1) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(`Timed out waiting for ${what}`);
};
const addStudent = async (name, extra = {}) => {
  const res = await call("POST", "/students", {
    token: admin,
    body: { name, email: `${name.replace(/\s/g, "")}@x.rw`, moduleId: modules[0].id, ...extra },
  });
  assert.equal(res.status, 201, JSON.stringify(res));
  return res.student;
};
const parentLogin = async (parentId) => {
  const res = await call("POST", `/parents/${parentId}/account`, { token: admin });
  assert.ok([200, 201].includes(res.status), JSON.stringify(res));
  return { ...res, token: await login(res.login, res.temporaryPassword) };
};

before(async () => {
  provider = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      const form = new URLSearchParams(raw);
      const to = form.get("to").split(",");
      smsSent.push({ to, message: form.get("message") });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ SMSMessageData: { Recipients: to.map((number) => ({ number, statusCode: 101, status: "Success" })) } }));
    });
  });
  await new Promise((r) => { provider.listen(0, r); });

  server = spawn(process.execPath, [SERVER], {
    cwd,
    env: {
      ...process.env, PORT, NODE_ENV: "test", JWT_SECRET: "test-secret", DATABASE_URL: process.env.TEST_DATABASE_URL || "", STORAGE_MODE: "", GROQ_API_KEY: "",
      RENDER_EXTERNAL_URL: "", EMAILJS_SERVICE_ID: "", AT_USERNAME: "sandbox", AT_API_KEY: "k", AT_SENDER_ID: "",
      AT_API_URL: `http://localhost:${provider.address().port}/`,
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  await until(() => fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false), "server start");
  superAdmin = await login("superadmin@gsnyagatare.rw", "Admin@123");
  admin = await login("admin.nyagatare@gsnyagatare.rw", "Admin@123");
  teacher = await login("teacher@gsnyagatare.rw", "Teach@123");
  modules = (await call("GET", "/modules", { token: admin })).modules;
  assert.ok(superAdmin && admin && teacher && modules.length >= 2);
  const res = await call("PUT", "/settings", { token: superAdmin, body: { quietHoursEnabled: false } });
  assert.equal(res.status, 200);
});

after(async () => {
  server?.kill();
  provider?.close();
  await new Promise((r) => { server.once("exit", r); if (server.exitCode !== null || server.signalCode) r(); });
  fs.rmSync(cwd, { recursive: true, force: true });
});

test("teachers cannot use admin endpoints", async () => {
  for (const [method, url] of [
    ["POST", "/teachers"], ["POST", "/departments"], ["GET", "/users"],
    ["POST", "/students/enrollment-pins"], ["POST", "/parents/x/account"], ["POST", "/settings/test-sms"],
  ]) {
    assert.equal((await call(method, url, { token: teacher })).status, 403, `${method} ${url}`);
  }
});

test("deactivated users lose access immediately", async () => {
  const created = await call("POST", "/teachers", { token: admin, body: { name: "Temp", email: "temp@x.rw", phone: "1", password: "Chosen#1" } });
  assert.equal(created.status, 201);
  const token = await login("temp@x.rw", "Chosen#1");
  assert.equal((await call("GET", "/auth/me", { token })).status, 200);
  const res = await call("PATCH", `/users/${created.teacher.id}/status`, { token: superAdmin, body: { status: "inactive" } });
  assert.equal(res.status, 200, JSON.stringify(res));
  assert.equal((await call("GET", "/auth/me", { token })).status, 401);
});

test("enrollment needs the student's own PIN", async () => {
  const a = await addStudent("Enroll One");
  const b = await addStudent("Enroll Two");
  const { pins } = await call("POST", "/students/enrollment-pins", { token: admin });
  const pinOf = (s) => pins.find((p) => p.studentId === s.id).pin;
  const verify = (regNo, pin) => call("POST", "/students/verify-enrollment", { body: { regNo, pin } });

  assert.equal((await verify(a.regNo)).status, 403);
  assert.equal((await verify(a.regNo, pinOf(a) === pinOf(b) ? "x" : pinOf(b))).status, 403);
  const ok = await verify(a.regNo, pinOf(a));
  assert.equal(ok.status, 200);
  assert.doesNotMatch(JSON.stringify(ok), /phone|email|attendance|grade|risk|father|"pin/i);

  const enroll = (pin) => call("POST", "/students/enroll", { body: { studentId: a.id, pin, moduleIds: [modules[0].id, modules[1].id] } });
  assert.equal((await enroll("")).status, 403);
  assert.equal((await enroll(pinOf(a))).status, 200);

  assert.equal((await call("POST", "/students/enrollment-pins", { token: admin })).count, 0, "existing PINs are kept");
  assert.doesNotMatch(JSON.stringify(await call("GET", `/students/${a.id}`, { token: admin })), /enrollmentPin/);

  let last;
  for (let i = 0; i < 11; i += 1) last = await verify(b.regNo, "x");
  assert.equal(last.status, 429, "PIN guessing is limited");
});

test("results are kept per subject and combined for the student", async () => {
  const [m1, m2] = modules;
  const s = await addStudent("Two Subjects");
  const { pins } = await call("POST", "/students/enrollment-pins", { token: admin });
  const enrolled = await call("POST", "/students/enroll", { body: { studentId: s.id, pin: pins[0].pin, moduleIds: [m1.id, m2.id] } });
  assert.equal(enrolled.status, 200);

  for (const [m, score] of [[m1, 80], [m2, 40]]) {
    const saved = await call("POST", "/marks/assessments", { token: admin, body: { moduleId: m.id, type: "test", maxMarks: 100, scores: { [s.id]: score } } });
    assert.equal(saved.status, 200);
  }
  for (const [m, status] of [[m1, "present"], [m2, "absent"]]) {
    const saved = await call("POST", "/attendance/monthly-register", {
      token: admin, body: { moduleId: m.id, records: [{ date: "2026-03-02", attendanceMap: { [s.id]: status } }] },
    });
    assert.equal(saved.status, 200);
  }
  const { student } = await call("GET", `/students/${s.id}`, { token: admin });
  assert.equal(student.avgGrade, 60);
  assert.equal(student.attendance, 50);
  const subject = (m) => student.enrolledModules.find((x) => x.id === m.id);
  assert.deepEqual([subject(m1).avgGrade, subject(m1).attendance], [80, 100]);
  assert.deepEqual([subject(m2).avgGrade, subject(m2).attendance], [40, 0]);
});

test("SMS: language, no repeats, and consent", async () => {
  const s = await addStudent("Sms Child", { fatherName: "Papa", fatherPhone: "0788000111" });
  const mine = () => smsSent.filter((m) => m.to.includes("+250788000111"));
  const saveMarks = (title) =>
    call("POST", "/marks/assessments", { token: admin, body: { moduleId: modules[0].id, type: "test", title, maxMarks: 100, scores: { [s.id]: 20 } } });

  await saveMarks("T1");
  await until(() => mine().length === 1, "first SMS");
  assert.match(mine()[0].message, /Amanota/, "Kinyarwanda by default");
  await saveMarks("T2");
  await new Promise((r) => setTimeout(r, 800));
  assert.equal(mine().length, 1, "same alert is not repeated");

  const send = () => call("POST", `/parents/${s.parentId}/sms`, { token: admin, body: { message: "Hello" } });
  assert.equal((await send()).notifiedPhones.length, 1);
  await until(() => mine().length === 2, "manual SMS");
  await call("PUT", `/parents/${s.parentId}`, { token: admin, body: { phone: "0788000999" } });
  assert.deepEqual((await send()).notifiedPhones, ["+250788000999"], "the old number is no longer used");
  await call("PUT", `/parents/${s.parentId}`, { token: admin, body: { smsConsent: false } });
  assert.equal((await send()).notifiedPhones.length, 0);
});

test("parents see only their own children, siblings included", async () => {
  const one = await addStudent("Child One", { motherName: "Mama", motherPhone: "0788000222" });
  await new Promise((r) => setTimeout(r, 5));
  const two = await addStudent("Child Two", { motherName: "Mama", motherPhone: "+250788000222" });
  const other = await addStudent("Other Child", { motherName: "Else", motherPhone: "0788000333" });
  const parent = await parentLogin(one.parentId);
  assert.ok(parent.token);

  const overview = await call("GET", "/parent-portal/overview", { token: parent.token });
  assert.deepEqual(overview.children.map((c) => c.id).sort(), [one.id, two.id].sort());
  assert.equal((await call("GET", `/parent-portal/children/${two.id}`, { token: parent.token })).status, 200);
  assert.equal((await call("GET", `/parent-portal/children/${other.id}`, { token: parent.token })).status, 403);
  for (const url of ["/students", `/students/${one.id}`, "/parents", "/teachers", "/analytics/dashboard"]) {
    assert.equal((await call("GET", url, { token: parent.token })).status, 403, url);
  }

  const send = (body) => call("POST", "/parent-portal/messages", { token: parent.token, body });
  assert.equal((await send({ studentId: other.id, type: "general", message: "x" })).status, 403);
  assert.equal((await send({ studentId: two.id, type: "absence", message: "Sick" })).status, 400, "date is required");
  assert.equal((await send({ studentId: two.id, type: "absence", message: "Sick", absenceDate: "2026-03-02" })).status, 201);
  const staffView = (await call("GET", "/parents", { token: admin })).parents.find((p) => p.id === two.parentId);
  assert.match(staffView.feedback[0].message, /Sick/);

  const again = await parentLogin(two.parentId);
  assert.equal(again.login, parent.login, "siblings share one login");
  assert.equal(await login(parent.login, parent.temporaryPassword), undefined, "reset replaces the password");
});

test("simultaneous saves do not lose data", async () => {
  const results = await Promise.all(
    Array.from({ length: 15 }, (_, i) => call("POST", "/students", {
      token: admin, body: { name: `Bulk ${i}`, email: `b${i}@x.rw`, regNo: `BULK-${i}`, moduleId: modules[0].id },
    }))
  );
  assert.ok(results.every((r) => r.status === 201));
  const { students } = await call("GET", "/students", { token: admin });
  assert.equal(students.filter((s) => s.regNo.startsWith("BULK-")).length, 15);
});
