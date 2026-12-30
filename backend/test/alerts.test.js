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
const PORT = 5072;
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

const mark = async (moduleId, date, statuses, token = admin) => {
  const res = await call("POST", "/attendance/monthly-register", { token, body: { moduleId, records: [{ date, attendanceMap: statuses }] } });
  assert.equal(res.status, 200, JSON.stringify(res));
  return res;
};
const messagesOn = async (moduleId, date) => (await call("GET", `/attendance/messages?moduleId=${moduleId}&date=${date}`, { token: admin })).messages;

test("absence: first day informs the parent, more days ask them to come", async () => {
  const [m1, m2] = modules;
  const s = await addStudent("Absent Child", { fatherName: "Papa A", fatherPhone: "0788000333", fatherEmail: "papa@x.rw" });
  const lonely = await addStudent("No Contact");
  const { pins } = await call("POST", "/students/enrollment-pins", { token: admin });
  const pin = JSON.stringify(pins.find((p) => p.regNo === s.regNo)).match(/"pin":"(\d{6})"/)[1];
  assert.equal((await call("POST", "/students/enroll", { body: { studentId: s.id, pin, moduleIds: [m1.id, m2.id] } })).status, 200);
  const sms = () => smsSent.filter((m) => m.to.includes("+250788000333"));
  const mails = () => emailsSent.filter((m) => m.to === "papa@x.rw");

  // Friday, then Monday of the next week.
  await mark(m1.id, "2031-03-07", { [s.id]: "absent", [lonely.id]: "absent" });
  await until(() => sms().length === 1 && mails().length === 1, "first absence SMS and email");
  assert.match(sms()[0].message, /atageze ku ishuri ku wa 2031-03-07[^]*\n[^]*was absent from school on 2031-03-07/);
  assert.match(mails()[0].message, /atageze ku ishuri/);
  assert.match(mails()[0].subject, /ntiyageze ku ishuri.* \/ .*was absent/);
  assert.match(mails()[0].message, /was absent from school on 2031-03-07/);
  assert.doesNotMatch(mails()[0].message, /come to school/);

  await until(async () => (await messagesOn(m1.id, "2031-03-07")).find((m) => m.studentId === s.id).sms.status === "sent", "sent status");
  const none = (await messagesOn(m1.id, "2031-03-07")).find((m) => m.studentId === lonely.id);
  assert.equal(none.sms.reason, "No parent phone saved", "the teacher sees why nothing was sent");

  await mark(m1.id, "2031-03-07", { [s.id]: "absent", [lonely.id]: "absent" });
  const again = await mark(m1.id, "2031-03-10", { [s.id]: "absent" });
  assert.equal(again.summonsTriggered, 1);
  await until(() => sms().length === 2 && mails().length === 2, "come to school messages");
  assert.match(sms()[1].message, /iminsi 2 muri iki gihembwe.*kuza ku ishuri[^]*Please come to school/);
  assert.match(mails()[1].message, /Please come to school to explain why/);
  // 459 plain characters are three SMS parts; one accent or curly quote would make it cost more.
  assert.ok(sms().every((m) => m.message.length <= 459 && /^[\x20-\x7e\n]*$/.test(m.message)), "two languages fit in three SMS parts");

  await mark(m2.id, "2031-03-10", { [s.id]: "absent" });
  await mark(m1.id, "2031-03-11", { [s.id]: "present" });
  await new Promise((r) => setTimeout(r, 900));
  assert.equal(sms().filter((m) => /2031-03-10/.test(m.message)).length, 1, "one message per day, not per subject");
});

test("emails leave one per second and failures are reported", async () => {
  const kids = [];
  for (const [i, email] of ["a1@x.rw", "a2@x.rw", "bad@x.rw"].entries()) {
    kids.push(await addStudent(`Mail Kid ${i}`, { motherName: "M", motherEmail: email }));
  }
  await mark(modules[0].id, "2031-04-01", Object.fromEntries(kids.map((k) => [k.id, "absent"])));
  const own = () => emailsSent.filter((m) => /Mail Kid/.test(m.subject));
  await until(() => own().length === 3, "three emails");
  assert.ok(own()[2].at - own()[0].at >= 2000, "provider limit is respected");
  await until(async () => (await messagesOn(modules[0].id, "2031-04-01")).find((m) => m.studentId === kids[2].id).email.status === "failed", "failed status");
  const bad = (await messagesOn(modules[0].id, "2031-04-01")).find((m) => m.studentId === kids[2].id);
  assert.match(bad.email.error, /Bad address/);
});

test("a corrected absence withdraws a message that is still waiting", async () => {
  const now = new Date(Date.now() + 2 * 3600e3).toISOString().slice(11, 13); // Kigali hour
  const night = { quietHoursEnabled: true, quietHoursStart: `${now}:00`, quietHoursEnd: `${String((Number(now) + 2) % 24).padStart(2, "0")}:00` };
  await call("PUT", "/settings", { token: superAdmin, body: { settings: night } });
  const s = await addStudent("Corrected Child", { fatherName: "P", fatherPhone: "0788000444" });
  await mark(modules[0].id, "2031-05-05", { [s.id]: "absent" });
  const waiting = (await messagesOn(modules[0].id, "2031-05-05")).find((m) => m.studentId === s.id);
  assert.equal(waiting.sms.status, "queued");
  await mark(modules[0].id, "2031-05-05", { [s.id]: "present" });
  await call("PUT", "/settings", { token: superAdmin, body: { settings: { quietHoursEnabled: false } } });
  const other = await addStudent("Trigger", { fatherName: "P", fatherPhone: "0788000445" });
  await mark(modules[0].id, "2031-05-06", { [other.id]: "absent" });
  await until(() => smsSent.some((m) => m.to.includes("+250788000445")), "next SMS");
  assert.equal(smsSent.filter((m) => m.to.includes("+250788000444")).length, 0);
});

test("low marks show who needs extra support, even with good attendance", async () => {
  const m = modules[0];
  const [low, falling, good] = [await addStudent("Low Marks"), await addStudent("Falling Marks"), await addStudent("Good Marks")];
  await mark(m.id, "2031-06-02", { [low.id]: "present", [falling.id]: "present", [good.id]: "present" });
  const save = (title, date, scores) =>
    call("POST", "/marks/assessments", { token: admin, body: { moduleId: m.id, type: "test", title, maxMarks: 100, date, scores } });
  await save("Test A", "2031-06-03", { [low.id]: 45, [falling.id]: 90, [good.id]: 80 });
  const res = await save("Test B", "2031-06-10", { [low.id]: 45, [falling.id]: 50, [good.id]: 82 });
  assert.match(res.message, /may need extra support/);

  const list = async () => (await call("GET", `/marks/support?moduleId=${m.id}`, { token: admin })).students;
  const find = async (s) => (await list()).find((x) => x.studentId === s.id);
  const weak = await find(low);
  assert.equal(weak.level, "support");
  assert.equal(weak.neededInExam, 70, "(60 - 18) / 60");
  assert.equal((await find(falling)).level, "watch");
  assert.equal(await find(good), undefined);
  assert.equal((await call("GET", `/students/${low.id}`, { token: admin })).student.riskLevel, "Medium", "good attendance does not hide failing");

  await call("POST", `/students/${low.id}/intervene`, { token: admin, body: { type: "Extra Support", note: "Saturday class", moduleId: m.id, date: "2031-06-11", notifyParent: false } });
  assert.equal((await find(low)).supportPlanned.date, "2031-06-11");
});

test("parent contacts can be imported for a whole class", async () => {
  const [a, b] = [await addStudent("Import A"), await addStudent("Import B")];
  const rows = [
    { line: 2, regNo: a.regNo, parentName: "Mama A", phone: "788000555", email: "MamaA@x.rw" },
    { line: 3, regNo: b.regNo, parentName: "Papa B", phone: "12345", email: "" },
    { line: 4, regNo: "NOPE", parentName: "X", phone: "0788000556", email: "" },
    { line: 5, regNo: b.regNo, parentName: "", phone: "", email: "" },
  ];
  const outsider = await call("POST", "/teachers", { token: admin, body: { name: "Other", email: "other@x.rw", phone: "1", password: "Chosen#2" } });
  assert.equal(outsider.status, 201);
  const denied = await call("POST", "/parents/import", { token: await login("other@x.rw", "Chosen#2"), body: { rows } });
  assert.deepEqual([denied.saved, denied.errors.length], [0, 3], "teachers can only fill in their own classes");
  const res = await call("POST", "/parents/import", { token: admin, body: { rows } });
  assert.deepEqual([res.saved, res.empty, res.errors.map((e) => e.line)], [1, 1, [3, 4]]);
  await call("POST", "/parents/import", { token: admin, body: { rows: [{ regNo: a.regNo, parentName: "Mama A", phone: "0788000557" }] } });
  await mark(modules[0].id, "2031-07-01", { [a.id]: "absent" });
  await until(() => smsSent.some((m) => m.to.includes("+250788000557")) && emailsSent.some((m) => m.to === "mamaa@x.rw"), "message to the imported contact");
  assert.ok(!smsSent.some((m) => m.to.includes("+250788000555")), "the old number is replaced");
});

test("a contact added on the student page is kept, listed and checked", async () => {
  const s = await addStudent("Contact Kid");
  const edit = (body) => call("PUT", `/students/${s.id}`, { token: admin, body });
  const phones = async () => (await call("GET", `/students/${s.id}`, { token: admin })).student.parentPhone;
  assert.equal((await edit({ fatherPhone: "123" })).status, 400);
  assert.equal((await call("POST", "/parents", { token: admin, body: { name: "X", phone: "+250 788 ", studentId: s.id } })).status, 400);

  await call("POST", "/parents/import", { token: admin, body: { rows: [{ regNo: s.regNo, parentName: "Aunt", phone: "0788000661" }] } });
  assert.equal((await edit({ fatherName: "Papa", fatherPhone: "0788000662", motherPhone: "" })).status, 200);
  assert.match(await phones(), /0788000662.*788000661/, "the imported contact is kept");
  await edit({ fatherPhone: "", parentPhone: "" });
  assert.ok(!(await phones()), "a removed number is really removed");

  const other = await addStudent("Direct Kid");
  await call("PUT", `/students/${other.id}`, { token: admin, body: { motherName: "Mama D", motherPhone: "0788000663" } });
  const { parents } = await call("GET", "/parents", { token: admin });
  assert.equal(parents.filter((p) => p.studentId === other.id && p.phone === "0788000663").length, 1, "listed in the directory");
});
