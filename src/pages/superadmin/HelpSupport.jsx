import { useEffect, useState, useCallback } from "react";
import {
  HelpCircle,
  Server,
  MessageSquare,
  Mail,
  ShieldCheck,
  RefreshCw,
  Wifi,
  WifiOff,
  CheckCircle2,
  Phone,
  MapPin,
  Clock,
  ExternalLink,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { analyticsAPI, settingsAPI, contactAPI } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";
import { socket } from "@/lib/socket";

function HelpSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-border bg-card p-4 space-y-2">
            <div className="h-3 w-28 rounded bg-muted" />
            <div className="h-6 w-20 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-64 rounded-xl border border-border bg-card" />
        <div className="h-64 rounded-xl border border-border bg-card" />
      </div>
    </div>
  );
}

export default function HelpSupport() {
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";
  const cacheKey = `GSN_super_help_${uid}`;

  const [diag, setDiag] = useState(() => {
    try {
      const raw = sessionStorage.getItem(cacheKey);
      return raw ? JSON.parse(raw)?.value : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => !diag);
  const [refreshing, setRefreshing] = useState(false);
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  const loadDiagnostics = useCallback(
    async ({ silent = false, bustCache = false } = {}) => {
      if (bustCache) {
        try {
          sessionStorage.removeItem(cacheKey);
        } catch {
          // ignore
        }
      }
      if (silent || diag) setRefreshing(true);
      else setLoading(true);

      try {
        const [dashRes, cfgRes, infoRes, msgsRes] = await Promise.all([
          analyticsAPI.getSuperAdminDashboard(),
          settingsAPI.get().catch(() => null),
          contactAPI.getInfo().catch(() => null),
          contactAPI.getMessages().catch(() => null),
        ]);
        const value = {
          stats: dashRes?.stats || {},
          settings: cfgRes?.settings || {},
          contactInfo: infoRes?.contactInfo || infoRes?.info || {},
          messages: msgsRes?.messages || [],
        };
        setDiag(value);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), value }));
        } catch {
          // ignore
        }
      } catch (err) {
        if (!diag) {
          toast.error(err?.message || "Failed to load system diagnostics.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [cacheKey, diag]
  );

  useEffect(() => {
    loadDiagnostics();
  }, [loadDiagnostics]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const onDbChange = () => loadDiagnostics({ silent: true, bustCache: true });
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [loadDiagnostics]);

  const handleMarkReviewed = async (id) => {
    try {
      const res = await contactAPI.updateMessage(id, { status: "reviewed" });
      if (res?.success) {
        toast.success("Support inquiry marked as reviewed.");
        loadDiagnostics({ silent: true, bustCache: true });
      }
    } catch (err) {
      toast.error(err?.message || "Failed to update support ticket.");
    }
  };

  const stats = diag?.stats || {};
  const settings = diag?.settings || {};
  const contactInfo = diag?.contactInfo || {};
  const messages = diag?.messages || [];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Help, Support &amp; Platform Diagnostics
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                socketConnected
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
              }`}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Live backend service status, gateway health, school contact desk, and recent parent/visitor inquiries.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDiagnostics({ silent: true, bustCache: true })}
          disabled={refreshing}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh Diagnostics
        </button>
      </div>

      {loading && !diag ? (
        <HelpSkeleton />
      ) : (
        <>
          {/* Live Health Status Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#08439E] text-white">
                <Server className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">Database Engine</div>
                <div className="text-sm font-bold text-foreground">{stats.databaseMode || "Operational"}</div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#059669] text-white">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">SMS Alert Gateway</div>
                <div className="text-sm font-bold text-foreground">
                  {stats.smsGatewayStatus || "Connected"} ({settings.smsSenderId || "GS-NYAGATARE"})
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#08439E] text-white">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">Email Relay</div>
                <div className="text-sm font-bold text-foreground">
                  {stats.emailGatewayStatus || "Connected"} ({settings.emailFromAddress || "alerts@gsnyagatare.rw"})
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#059669] text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">RBAC &amp; Security</div>
                <div className="text-sm font-bold text-foreground">{stats.securityStatus || "Protected"}</div>
              </div>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* School Contact Desk */}
            <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2 font-bold text-sm text-foreground">
                  <HelpCircle className="h-4.5 w-4.5 text-primary" /> School Technical Desk
                </div>
                <Link
                  to="/superadmin/sms-email-settings"
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  Configure Gateways <ExternalLink className="h-3 w-3" />
                </Link>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-foreground">School Location</div>
                    <div className="text-muted-foreground">{contactInfo.address || "Nyagatare District, Eastern Province"}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Phone className="h-4 w-4 text-secondary shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-foreground">Official Helpdesk Line</div>
                    <div className="text-muted-foreground">{contactInfo.phone || "+250 788 100 100"}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Mail className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-foreground">Support Email</div>
                    <div className="text-muted-foreground">{contactInfo.email || "info@gsnyagatare.rw"}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="h-4 w-4 text-secondary shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-foreground">Support Hours</div>
                    <div className="text-muted-foreground">{contactInfo.officeHours || "Mon - Fri • 07:30 - 17:00 CAT"}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Support / Contact Messages */}
            <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h2 className="text-sm font-bold text-foreground">
                  Incoming Support &amp; Public Contact Inquiries ({messages.length})
                </h2>
                <Link
                  to="/superadmin/system-logs"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  View System Logs &rarr;
                </Link>
              </div>

              {messages.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  No support inquiries submitted yet.
                </div>
              ) : (
                <div className="divide-y divide-border text-xs">
                  {messages.slice(0, 6).map((m) => (
                    <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-foreground">
                          {m.name} &mdash; <span className="text-primary">{m.subject}</span>
                        </div>
                        <p className="text-muted-foreground line-clamp-1 mt-0.5">{m.message}</p>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {m.email} &bull; {m.createdAt ? new Date(m.createdAt).toLocaleDateString() : ""}
                        </div>
                      </div>
                      {m.status === "reviewed" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                          <CheckCircle2 className="h-3 w-3" /> Reviewed
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleMarkReviewed(m.id)}
                          className="rounded-md bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                        >
                          Mark Reviewed
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
