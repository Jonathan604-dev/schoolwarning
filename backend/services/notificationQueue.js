import { sendParentIssueEmail } from "./emailService.js";
import { isSmsConfigured, sendSms } from "./smsService.js";

const BATCH_SIZE = 20;
const MAX_LOGS = 5000;

/** Kigali wall-clock time as HH:MM. */
const kigaliTime = (now = new Date()) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Kigali", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);

export const isQuietTime = (cfg, now = new Date()) => {
  if (cfg.quietHoursEnabled === false) return false;
  const { quietHoursStart: start, quietHoursEnd: end } = cfg;
  if (!start || !end || start === end) return false;
  const time = kigaliTime(now);
  return start < end ? time >= start && time < end : time >= start || time < end;
};

/** Keeps the newest log entries but never drops one that is still waiting to be sent. */
export const trimNotificationLogs = (logs) =>
  logs.length <= MAX_LOGS ? logs : logs.filter((log, i) => i < MAX_LOGS || log.status === "queued");

/**
 * Sends queued notifications in the background, outside of any request.
 * `store.update(fn)` must run fn(db) exclusively and persist the result.
 */
export const createNotificationWorker = ({ update, getConfig, onChange }) => {
  let running = false;
  let timer = null;

  const deliver = async (job) => {
    if (job.channel === "SMS") return sendSms(job.recipients, job.message);
    const result = await sendParentIssueEmail({
      toEmails: job.recipients,
      parentName: job.parentName,
      studentName: job.studentName,
      issueTitle: job.subject,
      issueDetails: job.message,
    });
    return { ok: result.sent.length > 0, accepted: result.sent.length, error: result.sent.length ? "" : "Email was not accepted." };
  };

  const run = async () => {
    if (running) return;
    running = true;
    try {
      let more = true;
      while (more) {
        const jobs = await update((db) => {
          const quiet = isQuietTime(getConfig(db));
          const due = (db.notificationLogs || [])
            .filter((l) => l.status === "queued" && !(quiet && l.channel === "SMS"))
            .slice(-BATCH_SIZE);
          due.forEach((l) => { l.status = "sending"; });
          return due.map((l) => ({ ...l }));
        });
        more = jobs.length === BATCH_SIZE;
        if (jobs.length === 0) break;

        const results = await Promise.all(jobs.map(deliver));
        await update((db) => {
          jobs.forEach((job, i) => {
            const log = db.notificationLogs.find((l) => l.id === job.id);
            if (!log) return;
            log.status = results[i].ok ? "sent" : "failed";
            log.error = results[i].error || undefined;
            log.sentAt = new Date().toISOString();
            const parent = (db.parents || []).find((p) => p.id === job.parentId);
            if (results[i].ok && parent) {
              if (job.channel === "SMS") parent.smsSentCount = Number(parent.smsSentCount || 0) + results[i].accepted;
              parent.lastContacted = log.sentAt.slice(0, 10);
              if (["Pending Reply", "Registered"].includes(parent.engagementStatus)) parent.engagementStatus = "Contacted";
            }
          });
          return true;
        });
        onChange();
      }
    } catch (err) {
      console.error("[NOTIFICATIONS] Queue run failed:", err.message);
    } finally {
      running = false;
    }
  };

  return {
    /** Send soon, after the current request has saved. */
    kick() {
      clearTimeout(timer);
      timer = setTimeout(run, 300);
    },
    async start() {
      // A crash mid-send leaves "sending"; do not resend, as the parent may have received it.
      await update((db) => {
        const stuck = (db.notificationLogs || []).filter((l) => l.status === "sending");
        stuck.forEach((l) => { l.status = "failed"; l.error = "Interrupted by a server restart."; });
        return stuck.length;
      });
      setInterval(run, 60_000).unref();
      this.kick();
    },
  };
};

export { isSmsConfigured };
