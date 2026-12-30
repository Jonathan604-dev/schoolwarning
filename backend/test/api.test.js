import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { seedExampleSchool } from "../test-support/exampleSchool.js";

// Runs the real server against a fresh JSON store in a temporary folder,
// with a fake SMS provider, so school data and real phones are never touched.
const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "server.js");
const PORT = 5071;
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "gsn-test-"));
const smsSent = [];
const emailsSent = [];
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
      if (req.url === "/email") {
        const { template_params: mail } = JSON.parse(raw);
        emailsSent.push({ at: Date.now(), to: mail.to_email, subject: mail.subject, message: mail.message });
        if (mail.to_email === "bad@x.rw") { res.statusCode = 400; return res.end("Bad address"); }
        return res.end("OK");
      }
      const form = new URLSearchParams(raw);
      const to = form.get("to").split(",");
      smsSent.push({ to, message: form.get("message") });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ SMSMessageData: { Recipients: to.map((number) => ({ number, statusCode: 101, status: "Success" })) } }));
    });
  });
  await new Promise((r) => { provider.listen(0, r); });

  seedExampleSchool(cwd);
  server = spawn(process.execPath, [SERVER], {
    cwd,
    env: {
      ...process.env, PORT, NODE_ENV: "test", JWT_SECRET: "test-secret", DATABASE_URL: process.env.TEST_DATABASE_URL || "", STORAGE_MODE: "", GROQ_API_KEY: "",
      RENDER_EXTERNAL_URL: "", EMAILJS_SERVICE_ID: "s", EMAILJS_TEMPLATE_ID: "t", EMAILJS_PUBLIC_KEY: "k", EMAILJS_API_URL: `http://localhost:${provider.address().port}/email`, AT_USERNAME: "sandbox", AT_API_KEY: "k", AT_SENDER_ID: "",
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
  const res = await call("PUT", "/settings", { token: superAdmin, body: { settings: { quietHoursEnabled: false } } });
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
  for (const password of [undefined, "Admin@123"]) {
    const reset = await call("POST", `/users/${created.teacher.id}/reset-password`, { token: superAdmin, body: { password } });
    assert.equal(reset.success, false, "a reset never falls back to a public password");
  }
  assert.ok(await login("temp@x.rw", "Chosen#1"), "a refused reset keeps the old password");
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
  const both = (text) => /Umwana wanyu Sms Child|umwana wanyu Sms Child/.test(text);
  assert.match(mine()[0].message, /amanota 20%[^]*\n[^]*has 20% in/, "Kinyarwanda and English");
  await saveMarks("T2");
  await new Promise((r) => setTimeout(r, 800));
  assert.equal(mine().length, 1, "same alert is not repeated");

  const send = () => call("POST", `/parents/${s.parentId}/sms`, { token: admin, body: { message: "Hello" } });
  assert.equal((await send()).notifiedPhones.length, 1);
  await until(() => mine().length === 2, "manual SMS");
  assert.ok(both(mine()[1].message) && /\nHello$/.test(mine()[1].message), "typed English still gets a Kinyarwanda line");
  await call("PUT", `/parents/${s.parentId}`, { token: admin, body: { preferredLanguage: "EN" } });
  await call("POST", `/parents/${s.parentId}/sms`, { token: admin, body: { message: "Good work", messageRw: "Yakoze neza" } });
  await until(() => mine().length === 3, "SMS typed in both languages");
  assert.equal(mine()[2].message, "Yakoze neza\nGood work", "the portal language does not remove one");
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

// Near the end on purpose: starting a term changes what every other result shows.
test("terms separate results, keep history and can be reopened", async () => {
  const [m1] = modules;
  const s = await addStudent("Term Child");
  const marks = async (date, score) =>
    call("POST", "/marks/assessments", { token: admin, body: { moduleId: m1.id, type: "test", maxMarks: 100, date, scores: { [s.id]: score } } });
  const register = (date, status) =>
    call("POST", "/attendance/monthly-register", { token: admin, body: { moduleId: m1.id, records: [{ date, attendanceMap: { [s.id]: status } }] } });
  const get = async () => (await call("GET", `/students/${s.id}`, { token: admin })).student;
  const addTerm = (name, startDate, endDate) =>
    call("POST", "/terms", { token: admin, body: { name, academicYear: "2030-2031", startDate, endDate } });

  assert.equal((await call("POST", "/terms", { token: teacher, body: {} })).status, 403);
  assert.equal((await addTerm("Term 1", "2030-09-01", "2030-12-20")).status, 201);
  assert.equal((await addTerm("Term 2", "2030-12-20", "2031-03-31")).status, 400, "overlap");
  assert.equal((await addTerm("Term 2", "2031-02-30", "2031-03-31")).status, 400, "impossible date");
  const { terms } = await addTerm("Term 2", "2031-01-05", "2031-03-31");
  const [t1, t2] = terms;
  const start = async (t) => assert.equal((await call("POST", `/terms/${t.id}/activate`, { token: admin })).status, 200);

  await start(t1);
  await marks("2030-10-01", 90);
  await register("2030-10-01", "present");
  assert.deepEqual([(await get()).avgGrade, (await get()).attendance], [90, 100]);

  await start(t2);
  let now = await get();
  assert.deepEqual([now.marksRecorded, now.attendanceRecorded, now.riskLevel], [false, false, "Low"], "a new term starts empty");
  assert.match((await marks("2030-10-08", 70)).message, /outside Term 2/);
  assert.equal((await get()).marksRecorded, false, "old-term marks do not leak into this term");
  await marks("2031-01-10", 30);
  await register("2031-01-10", "absent");
  now = await get();
  assert.deepEqual([now.avgGrade, now.attendance], [30, 0]);
  assert.deepEqual(now.termHistory.map((r) => [r.avgGrade, r.attendance, r.current]), [[80, 100, false], [30, 0, true]]);

  const old = (await call("GET", `/terms/${t1.id}/results`, { token: admin })).results.find((r) => r.id === s.id);
  assert.deepEqual([old.avgGrade, old.attendance, old.riskLevel], [80, 100, null]);
  assert.equal((await call("DELETE", `/terms/${t2.id}`, { token: admin })).status, 400, "current term is protected");

  await start(t1);
  assert.equal((await get()).avgGrade, 80, "an old term can be reopened");
});

// Uses the terms created by the previous test.
test("classes move up once per year, with repeat, leave and undo", async () => {
  const addClass = async (code, level) =>
    (await call("POST", "/modules", { token: admin, body: { code, name: code, level } })).module;
  const [s4, s5a, s5b, s6] = [
    await addClass("UP-S4", "Senior 4"), await addClass("UP-S5A", "Senior 5"),
    await addClass("UP-S5B", "Senior 5"), await addClass("UP-S6", "Senior 6"),
  ];
  const add = (name) => addStudent(name, { moduleId: s4.id, level: "Senior 4" });
  const [a, b, rep, gone] = [await add("Up A"), await add("Up B"), await add("Up Repeat"), await add("Up Gone")];
  const ids = async (m) => (await call("GET", `/students?moduleId=${m.id}`, { token: admin })).students.map((s) => s.id).sort();
  const move = (from, decisions, token = admin) =>
    call("POST", "/promotions", { token, body: { fromModuleId: from.id, decisions } });

  const saved = await call("POST", "/marks/assessments", {
    token: admin, body: { moduleId: s4.id, type: "test", maxMarks: 100, date: "2030-10-01", scores: { [a.id]: 66, [gone.id]: 50 } },
  });
  assert.equal(saved.status, 200);
  const { terms } = await call("POST", "/terms", {
    token: admin, body: { name: "Term 1", academicYear: "2031-2032", startDate: "2031-09-01", endDate: "2031-12-20" },
  });
  const newTerm = terms.find((t) => t.academicYear === "2031-2032");
  await call("POST", `/terms/${newTerm.id}/activate`, { token: admin });

  assert.equal((await move(s4, { [a.id]: s5a.id }, teacher)).status, 403);
  assert.equal((await move(s4, { [a.id]: s6.id })).status, 400, "cannot skip a level");
  assert.equal((await move(s4, { [a.id]: s5a.id, [b.id]: "nonsense" })).status, 400);
  assert.equal((await ids(s5a)).length, 0, "a refused move changes nothing");

  const preview = await call("GET", `/promotions/preview/${s4.id}`, { token: admin });
  assert.deepEqual(preview.targets.map((t) => t.id).sort(), [s5a.id, s5b.id].sort());
  assert.equal(preview.students.find((s) => s.id === a.id).pastResults[0].avgGrade, 66);

  const done = await move(s4, { [a.id]: s5a.id, [b.id]: s5b.id, [rep.id]: "repeat", [gone.id]: "leave" });
  assert.equal(done.status, 200, JSON.stringify(done));
  assert.deepEqual([await ids(s4), await ids(s5a), await ids(s5b)], [[rep.id], [a.id], [b.id]]);
  assert.equal((await call("GET", `/students/${gone.id}`, { token: admin })).status, 404);
  assert.equal((await move(s5a, { [a.id]: s6.id })).status, 400, "not twice in one year");
  assert.equal((await move(s4, { [rep.id]: s5a.id })).status, 400, "already decided");

  await call("POST", `/terms/${terms[0].id}/activate`, { token: admin });
  assert.equal((await move(s5a, { [a.id]: s6.id })).status, 400, "not after reopening an old term either");
  await call("POST", `/terms/${newTerm.id}/activate`, { token: admin });

  const { student } = await call("GET", `/students/${a.id}`, { token: admin });
  assert.equal(student.level, "Senior 5");
  assert.deepEqual(student.termHistory.map((r) => [r.level, r.avgGrade]), [["Senior 4", 66], ["Senior 5", null]]);
  const old = (await call("GET", `/terms/${terms[0].id}/results`, { token: admin })).results;
  assert.deepEqual([a, gone].map((s) => old.find((r) => r.id === s.id).level), ["Senior 4", "Senior 4"]);
  const reused = await call("POST", "/students", { token: admin, body: { name: "X", email: "x@x.rw", regNo: gone.regNo, moduleId: s4.id } });
  assert.equal(reused.status, 400, "a former student's number is not reused");

  assert.equal((await call("POST", `/promotions/${done.moveId}/undo`, { token: admin })).status, 200);
  assert.deepEqual(await ids(s4), [a, b, rep, gone].map((s) => s.id).sort());
  assert.deepEqual([await ids(s5a), await ids(s5b)], [[], []]);
  assert.equal((await call("POST", `/promotions/${done.moveId}/undo`, { token: admin })).status, 400);
  assert.equal((await move(s4, { [a.id]: s5b.id })).status, 200, "can be decided again after undo");
});
