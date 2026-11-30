import { useEffect, useState } from "react";
import {
  Shield,
  Sliders,
  Moon,
  Sun,
  Save,
  RefreshCw,
  MessageSquare,
  Mail,
  Lock,
  Send,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/authStore";
import { settingsAPI } from "@/lib/api";

export default function Settings() {
  const darkMode = useAuthStore((s) => s.darkMode);
  const toggleDarkMode = useAuthStore((s) => s.toggleDarkMode);

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [testingSms, setTestingSms] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);

  const [settings, setSettings] = useState({
    schoolName: "G.S NYAGATARE",
    district: "Nyagatare District",
    attendanceLimit: 80,
    gpaWarningLimit: 60,
    incidentWeight: 15,
    aiSyncFrequency: "daily",
    systemStatus: "operational",
    maintenanceMode: false,
    allowSelfService: true,
    smsEnabled: true,
    smsProvider: "Africa's Talking / MTN Rwanda Gateway",
    smsSenderId: "GS-NYAGATARE",
    defaultSmsLanguage: "EN_RW",
    quietHoursEnabled: true,
    quietHoursStart: "21:00",
    quietHoursEnd: "06:30",
    emailEnabled: true,
    emailProvider: "EmailJS / SMTP Relay",
    emailFromAddress: "alerts@gsnyagatare.rw",
    minPasswordLength: 8,
    requireFirstLoginReset: true,
    sessionTimeoutMinutes: 60,
    maskParentPhones: false,
    lockDeactivatedAccounts: true,
  });

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await settingsAPI.get();
        if (res?.success && res.settings) {
          setSettings((prev) => ({ ...prev, ...res.settings }));
        }
      } catch (err) {
        toast.error("Failed to load settings: " + err.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await settingsAPI.update({ settings });
      if (res?.success) {
        toast.success("System, SMS/Email notification, and Security policies saved.");
      } else {
        toast.error(res?.message || "Failed to save settings.");
      }
    } catch (err) {
      toast.error("Save error: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestSms = async () => {
    setTestingSms(true);
    try {
      const res = await settingsAPI.testSms({ senderId: settings.smsSenderId });
      if (res?.success) toast.success(res.message);
    } catch (err) {
      toast.error("SMS test failed: " + err.message);
    } finally {
      setTestingSms(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    try {
      const res = await settingsAPI.testEmail({ email: settings.emailFromAddress });
      if (res?.success) toast.success(res.message);
    } catch (err) {
      toast.error("Email test failed: " + err.message);
    } finally {
      setTestingEmail(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-primary" /> Loading system configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">System, Notification & Security Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage platform rules, SMS & Email parent alert gateways, and access-control security policies for G.S NYAGATARE.
        </p>
      </div>

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        {/* 1. SMS Notification Settings */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[color:var(--uk-blue)]" />
              <h2 className="text-base font-bold text-foreground">SMS Notification Gateway</h2>
            </div>
            <button
              type="button"
              onClick={handleTestSms}
              disabled={testingSms}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
            >
              {testingSms ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              Test SMS
            </button>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
            <div>
              <span className="text-xs font-bold text-foreground block">Enable Parent SMS Dispatch</span>
              <span className="text-[11px] text-muted-foreground">Allow School Admins & Teachers to trigger SMS warnings</span>
            </div>
            <button
              type="button"
              onClick={() => setSettings({ ...settings, smsEnabled: !settings.smsEnabled })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                settings.smsEnabled ? "bg-emerald-500" : "bg-muted-foreground/30"
              }`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${settings.smsEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">SMS Gateway Provider</label>
              <input
                type="text"
                value={settings.smsProvider}
                onChange={(e) => setSettings({ ...settings, smsProvider: e.target.value })}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Approved Sender ID</label>
              <input
                type="text"
                value={settings.smsSenderId}
                onChange={(e) => setSettings({ ...settings, smsSenderId: e.target.value })}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Default Message Language</label>
              <select
                value={settings.defaultSmsLanguage}
                onChange={(e) => setSettings({ ...settings, defaultSmsLanguage: e.target.value })}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="EN_RW">Bilingual (Kinyarwanda + English)</option>
                <option value="RW">Kinyarwanda Only</option>
                <option value="EN">English Only</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Quiet Hours Window</label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={settings.quietHoursStart}
                  onChange={(e) => setSettings({ ...settings, quietHoursStart: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <input
                  type="time"
                  value={settings.quietHoursEnd}
                  onChange={(e) => setSettings({ ...settings, quietHoursEnd: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 2. Email Notification Settings */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-primary" />
              <h2 className="text-base font-bold text-foreground">Email Notification Relay</h2>
            </div>
            <button
              type="button"
              onClick={handleTestEmail}
              disabled={testingEmail}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
            >
              {testingEmail ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              Test Email
            </button>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
            <div>
              <span className="text-xs font-bold text-foreground block">Enable Automated Email Alerts</span>
              <span className="text-[11px] text-muted-foreground">Send staff password resets, digest warnings, and system notices</span>
            </div>
            <button
              type="button"
              onClick={() => setSettings({ ...settings, emailEnabled: !settings.emailEnabled })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                settings.emailEnabled ? "bg-emerald-500" : "bg-muted-foreground/30"
              }`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${settings.emailEnabled ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Email Transport Provider</label>
              <input
                type="text"
                value={settings.emailProvider}
                onChange={(e) => setSettings({ ...settings, emailProvider: e.target.value })}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Official From Address</label>
              <input
                type="email"
                value={settings.emailFromAddress}
                onChange={(e) => setSettings({ ...settings, emailFromAddress: e.target.value })}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>
        </div>

        {/* 3. Security & Access Control */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Lock className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-bold text-foreground">Security & Access Control</h2>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Minimum Password Length</label>
              <input
                type="number"
                min={6}
                max={20}
                value={settings.minPasswordLength}
                onChange={(e) => setSettings({ ...settings, minPasswordLength: Number(e.target.value) })}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Session Timeout (Minutes)</label>
              <input
                type="number"
                min={15}
                max={480}
                value={settings.sessionTimeoutMinutes}
                onChange={(e) => setSettings({ ...settings, sessionTimeoutMinutes: Number(e.target.value) })}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
              <div>
                <span className="text-xs font-bold text-foreground block">Enforce First-Login Password Change</span>
                <span className="text-[11px] text-muted-foreground">Force new School Admins & Teachers to change temporary passwords</span>
              </div>
              <button
                type="button"
                onClick={() => setSettings({ ...settings, requireFirstLoginReset: !settings.requireFirstLoginReset })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  settings.requireFirstLoginReset ? "bg-emerald-500" : "bg-muted-foreground/30"
                }`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${settings.requireFirstLoginReset ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
              <div>
                <span className="text-xs font-bold text-foreground block">Mask Parent Phone Numbers in Logs</span>
                <span className="text-[11px] text-muted-foreground">Protect guardian phone privacy in audit exports</span>
              </div>
              <button
                type="button"
                onClick={() => setSettings({ ...settings, maskParentPhones: !settings.maskParentPhones })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  settings.maskParentPhones ? "bg-emerald-500" : "bg-muted-foreground/30"
                }`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${settings.maskParentPhones ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>
          </div>
        </div>

        {/* 4. System Thresholds & Platform Operations */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Sliders className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold text-foreground">Platform Rules & Environment</h2>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <label className="text-foreground">School Attendance Early-Warning Threshold (%)</label>
                <span className="text-primary font-bold">{settings.attendanceLimit}%</span>
              </div>
              <input
                type="range"
                min="60"
                max="95"
                value={settings.attendanceLimit}
                onChange={(e) => setSettings({ ...settings, attendanceLimit: Number(e.target.value) })}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <label className="text-foreground">Minimum Academic Pass Benchmark (%)</label>
                <span className="text-primary font-bold">{settings.gpaWarningLimit}%</span>
              </div>
              <input
                type="range"
                min="40"
                max="80"
                value={settings.gpaWarningLimit}
                onChange={(e) => setSettings({ ...settings, gpaWarningLimit: Number(e.target.value) })}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
              <div>
                <span className="text-xs font-bold text-foreground block">Platform Maintenance Mode</span>
                <span className="text-[11px] text-muted-foreground">Temporarily restrict non-admin logins during upgrades</span>
              </div>
              <button
                type="button"
                onClick={() => setSettings({ ...settings, maintenanceMode: !settings.maintenanceMode })}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  settings.maintenanceMode ? "bg-amber-500" : "bg-muted-foreground/30"
                }`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${settings.maintenanceMode ? "translate-x-6" : "translate-x-1"}`} />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
              <div className="flex items-center gap-2.5">
                {darkMode ? <Moon className="h-4 w-4 text-primary" /> : <Sun className="h-4 w-4 text-amber-500" />}
                <div>
                  <span className="text-xs font-bold text-foreground block">Interface Theme</span>
                  <span className="text-[11px] text-muted-foreground">Toggle dark or light workspace mode</span>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleDarkMode}
                className="rounded-md border border-border bg-card px-3 py-1 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                {darkMode ? "Light Mode" : "Dark Mode"}
              </button>
            </div>
          </div>
        </div>

        {/* Save Footer */}
        <div className="lg:col-span-2 flex items-center justify-between rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Shield className="h-4 w-4 text-emerald-500" />
            <span>Changes take effect immediately across G.S NYAGATARE and are recorded in the Audit Logs.</span>
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-5 text-xs font-semibold text-white shadow-sm hover:bg-[color:var(--uk-blue)]/90 disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? "Saving Configuration..." : "Save All Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
