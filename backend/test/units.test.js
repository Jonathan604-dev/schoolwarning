import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone } from "../services/smsService.js";
import { isQuietTime, trimNotificationLogs } from "../services/notificationQueue.js";
import { calculateStudentRisk } from "../services/riskAnalysisService.js";
import { generatePin, hashPin, pinMatches } from "../utils/secret.js";

test("Rwandan mobile numbers are normalised, others rejected", () => {
  for (const raw of ["0788123456", "+250 788 123 456", "250788123456", "788123456"]) {
    assert.equal(normalizePhone(raw), "+250788123456");
  }
  for (const raw of ["", null, "+250 788 ", "0755123456", "+14155550100", "07881234567"]) {
    assert.equal(normalizePhone(raw), null);
  }
});

test("quiet hours use Kigali time (UTC+2) and may cross midnight", () => {
  const cfg = { quietHoursEnabled: true, quietHoursStart: "20:00", quietHoursEnd: "06:30" };
  assert.equal(isQuietTime(cfg, new Date("2026-03-10T17:59:00Z")), false); // 19:59
  assert.equal(isQuietTime(cfg, new Date("2026-03-10T18:00:00Z")), true); // 20:00
  assert.equal(isQuietTime(cfg, new Date("2026-03-10T22:30:00Z")), true); // 00:30
  assert.equal(isQuietTime(cfg, new Date("2026-03-10T04:30:00Z")), false); // 06:30
  assert.equal(isQuietTime({ ...cfg, quietHoursEnabled: false }, new Date("2026-03-10T22:30:00Z")), false);
});

test("PINs match only the right student", () => {
  const pin = generatePin();
  assert.match(pin, /^\d{6}$/);
  const hash = hashPin("stu-1", pin);
  assert.equal(pinMatches("stu-1", pin, hash), true);
  assert.equal(pinMatches("stu-2", pin, hash), false);
  assert.equal(pinMatches("stu-1", "", hash), false);
  assert.equal(pinMatches("stu-1", pin, undefined), false);
});

test("trimming logs keeps messages that are still queued", () => {
  const logs = Array.from({ length: 5002 }, (_, i) => ({ id: i, status: i === 5001 ? "queued" : "sent" }));
  const kept = trimNotificationLogs(logs);
  assert.equal(kept.length, 5001);
  assert.equal(kept.at(-1).id, 5001);
});

test("risk ignores what is not recorded", async () => {
  const risk = async (...args) => (await calculateStudentRisk(...args, { skipAi: true })).riskLevel;
  assert.equal(await risk(null, null), "Low");
  assert.equal(await risk(null, 100), "Low", "missing attendance is not 0%");
  assert.equal(await risk(null, 10), "High");
  assert.equal(await risk(95, null), "Low");
  assert.equal(await risk(0, 100), "Medium", "a real 0% attendance still counts");
});
