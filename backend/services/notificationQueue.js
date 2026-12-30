import { sendParentIssueEmail } from "./emailService.js";
import { isSmsConfigured, sendSms } from "./smsService.js";

// Emails leave one per second, so a small batch keeps their status up to date.
const BATCH_SIZE = { SMS: 20, EMAIL: 5 };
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
  let timer = null;

  const deliver = async (job, cfg) => {
    if (job.channel === "SMS") return sendSms(job.recipients, job.message);
    const result = await sendParentIssueEmail({
      toEmails: job.recipients,
      parentName: job.parentName,
      studentName: job.studentName,
      issueTitle: job.subject,
      issueTitleRw: job.subjectRw,
      issueDetails: job.message,
      replyTo: cfg.emailReplyTo,
      schoolPhone: cfg.schoolPhone,
    });
    return { ok: result.sent.length > 0, accepted: result.sent.length, error: result.error || (result.sent.length ? "" : "Email was not accepted.") };
  };

  const sendAll = async (channel) => {
    let more = true;
    while (more) {
      let cfg = {};
      const jobs = await update((db) => {
        cfg = getConfig(db);
        if (channel === "SMS" && isQuietTime(cfg)) return [];
        const due = (db.notificationLogs || [])
          .filter((l) => l.status === "queued" && l.channel === channel)
          .slice(-BATCH_SIZE[channel]);
        due.forEach((l) => { l.status = "sending"; });
        return due.map((l) => ({ ...l }));
      });
      more = jobs.length === BATCH_SIZE[channel];
      if (jobs.length === 0) break;

      const results = await Promise.all(jobs.map((job) => deliver(job, cfg)));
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
  };

  // Each channel has its own run, so slow emails never delay an SMS.
  const state = Object.fromEntries(Object.keys(BATCH_SIZE).map((channel) => [channel, { running: false, again: false }]));
  const runChannel = async (channel) => {
    const own = state[channel];
    // Messages queued during a run must not wait for the next minute.
    if (own.running) { own.again = true; return; }
    own.running = true;
    try {
      await sendAll(channel);
    } catch (err) {
      console.error(`[NOTIFICATIONS] ${channel} run failed:`, err.message);
    } finally {
      own.running = false;
      if (own.again) { own.again = false; runChannel(channel); }
    }
  };
  const run = () => Object.keys(BATCH_SIZE).forEach(runChannel);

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
