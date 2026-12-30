import { useEffect, useState } from "react";
import { attendanceAPI } from "@/lib/api";

const LABELS = {
  queued: ["Sending…", "text-blue-700 dark:text-blue-300"],
  sending: ["Sending…", "text-blue-700 dark:text-blue-300"],
  sent: ["Sent", "text-emerald-700 dark:text-emerald-300"],
  failed: ["Failed", "text-red-700 dark:text-red-300"],
  not_configured: ["Not sent: the school has not set up this service", "text-red-700 dark:text-red-300"],
};

function Channel({ name, state, waitingUntil }) {
  let [text, color] = LABELS[state.status] || [state.reason, "text-amber-700 dark:text-amber-300"];
  if (state.status === "queued" && waitingUntil) text = `Waits until ${waitingUntil} (quiet hours)`;
  return (
    <div>
      <span className="text-muted-foreground">{name}:</span>{" "}
      <span className={`font-semibold ${color}`}>{text}</span>
      {state.error && <span className="text-muted-foreground"> ({state.error})</span>}
    </div>
  );
}

/** Live delivery status of the messages to parents of students absent on one day. */
export default function AbsenceMessages({ moduleId, date }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      attendanceAPI.getMessages(moduleId, date).then((res) => active && setData(res)).catch(() => {});
    if (moduleId && date) load();
    const onChange = (e) => {
      if (["attendance_change", "parent_change", "settings_change"].includes(e?.detail?.type)) load();
    };
    window.addEventListener("GSN_db_change", onChange);
    return () => {
      active = false;
      window.removeEventListener("GSN_db_change", onChange);
    };
  }, [moduleId, date]);

  if (!data?.messages?.length) return null;
  return (
    <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 space-y-2 text-xs" aria-live="polite">
      <h3 className="font-bold text-primary">Messages to parents of absent students ({date})</h3>
      <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {data.messages.map((m) => (
          <li key={m.studentId} className="rounded-md border border-border bg-background p-2 text-[11px] space-y-0.5">
            <div className="font-bold text-foreground">{m.name}</div>
            <div className={m.summons ? "font-semibold text-red-700 dark:text-red-300" : "text-muted-foreground"}>
              {m.summons ? `Request to come to school (absent ${m.absentDays} days this term)` : "First absence message"}
            </div>
            <Channel name="SMS" state={m.sms} waitingUntil={data.smsWaiting ? data.smsResumesAt : null} />
            <Channel name="Email" state={m.email} />
          </li>
        ))}
      </ul>
    </div>
  );
}
