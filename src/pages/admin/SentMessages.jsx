import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, MessageSquare } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { notificationAPI } from "@/lib/api";

const STATUS = {
  sent: ["Sent", "bg-emerald-500/15 text-emerald-600"],
  queued: ["Waiting", "bg-primary/15 text-primary"],
  sending: ["Sending", "bg-primary/15 text-primary"],
  failed: ["Failed", "bg-red-500/15 text-red-600"],
  not_configured: ["Not sent: service not set up", "bg-amber-500/15 text-amber-700"],
};
const CHANNEL = { SMS: "SMS", EMAIL: "Email" };

/** Every SMS and email to parents, with what happened to it. */
export default function SentMessages() {
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("all");

  const load = useCallback(async () => {
    try {
      setData(await notificationAPI.getAll(status));
    } catch (err) {
      toast.error("Could not load the messages: " + err.message);
    }
  }, [status]);

  useEffect(() => {
    load();
    window.addEventListener("GSN_db_change", load);
    return () => window.removeEventListener("GSN_db_change", load);
  }, [load]);

  const missing = data ? [!data.delivery.smsReady && "SMS", !data.delivery.emailReady && "email"].filter(Boolean) : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Messages to Parents</h1>
        <p className="text-sm text-muted-foreground">
          See which messages reached the provider. To write to a parent, open <Link to="/admin/parents" className="font-semibold text-primary hover:underline">Parents</Link>.
        </p>
      </div>

      {missing.length > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>The {missing.join(" and ")} service is not set up on the server, so those messages are not sent.</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[["all", "All"], ["sent", "Sent"], ["queued", "Waiting"], ["failed", "Failed"], ["not_configured", "Not sent"]].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={status === key}
            onClick={() => setStatus(key)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${status === key ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted"}`}
          >
            {label} ({data?.counts[key] ?? 0})
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
        <table className="min-w-full divide-y divide-border text-left text-xs">
          <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground">
            <tr>
              {["Date", "Student", "Sent to", "Message", "Result"].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(data?.messages || []).map((m) => {
              const [label, colour] = STATUS[m.status] || [m.status, "bg-muted text-foreground"];
              return (
                <tr key={m.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{new Date(m.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="px-4 py-3 font-semibold text-foreground">{m.studentName}</td>
                  <td className="px-4 py-3 text-muted-foreground">{CHANNEL[m.channel]}: {m.recipients.join(", ")}</td>
                  <td className="max-w-md whitespace-pre-line px-4 py-3 text-muted-foreground">{m.message}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2 py-0.5 font-semibold ${colour}`}>{label}</span>
                    {m.error && <div className="mt-1 max-w-48 text-red-600">{m.error}</div>}
                  </td>
                </tr>
              );
            })}
            {!data?.messages.length && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                  <MessageSquare className="mx-auto mb-2 h-6 w-6" />
                  {data ? "No messages here yet." : "Loading..."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {data?.messages.length < data?.counts[status] && (
        <p className="text-xs text-muted-foreground">Showing the newest {data.messages.length}.</p>
      )}
    </div>
  );
}
