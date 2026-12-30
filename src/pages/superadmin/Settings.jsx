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
import Switch from "@/components/shared/Switch";

export default function Settings() {
  const darkMode = useAuthStore((s) => s.darkMode);
  const toggleDarkMode = useAuthStore((s) => s.toggleDarkMode);

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [testingSms, setTestingSms] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);

  const [settings, setSettings] = useState(null);
  const [delivery, setDelivery] = useState({});
  const [testPhone, setTestPhone] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const set = (key) => (value) => setSettings((old) => ({ ...old, [key]: value }));

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await settingsAPI.get();
        if (res?.success && res.settings) {
          setSettings(res.settings);
          setDelivery(res.delivery || {});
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
        setSettings(res.settings);
        toast.success("Settings saved.");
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
      const res = await settingsAPI.testSms({ phone: testPhone });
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
      const res = await settingsAPI.testEmail({ email: testEmail });
      if (res?.success) toast.success(res.message);
    } catch (err) {
      toast.error("Email test failed: " + err.message);
    } finally {
      setTestingEmail(false);
    }
  };

  if (!loading && !settings) {
    return <p className="p-10 text-center text-sm text-muted-foreground">The settings could not be loaded. Please refresh the page.</p>;
  }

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
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Messages to parents, passwords, warning limits and maintenance.
        </p>
      </div>

      <form onSubmit={handleSave} className="grid gap-6 lg:grid-cols-2">
        {/* 1. SMS Notification Settings */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[color:var(--uk-blue)]" />
              <h2 className="text-base font-bold text-foreground">SMS to Parents</h2>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="tel"
                aria-label="Phone, e.g. 0788123456"
                placeholder="Phone, e.g. 0788123456"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                className="w-40 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
              />
              <button
                type="button"
                onClick={handleTestSms}
                disabled={testingSms || !testPhone}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {testingSms ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                Test SMS
              </button>
            </div>
          </div>

          <p className={`rounded-lg border p-3 text-xs text-foreground ${delivery.smsReady ? "border-emerald-500/30 bg-emerald-500/10" : "border-amber-500/30 bg-amber-500/10"}`}>
            {delivery.smsReady
              ? `SMS is ready.${delivery.smsSender ? ` Parents see it from ${delivery.smsSender}.` : ""}`
              : "The SMS service is not set up on the server yet, so no SMS can be sent."}
          </p>

          <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
            <div>
              <span className="text-xs font-bold text-foreground block">Send SMS to parents</span>
              <span className="text-[11px] text-muted-foreground">When off, no SMS is sent to anyone</span>
            </div>
            <Switch checked={settings.smsEnabled} onChange={set("smsEnabled")} label="Send SMS to parents" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Message language when a parent has not chosen one</label>
              <select
                value={settings.defaultSmsLanguage}
                onChange={(e) => set("defaultSmsLanguage")(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="EN_RW">Bilingual (Kinyarwanda + English)</option>
                <option value="RW">Kinyarwanda Only</option>
                <option value="EN">English Only</option>
              </select>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">No SMS at night, between</span>
                <Switch checked={settings.quietHoursEnabled} onChange={set("quietHoursEnabled")} label="No SMS at night" />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  aria-label="Night starts"
                  disabled={!settings.quietHoursEnabled}
                  value={settings.quietHoursStart}
                  onChange={(e) => set("quietHoursStart")(e.target.value)}
                  className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground"
                />
                <span className="text-xs text-muted-foreground">to</span>
                <input
                  type="time"
                  aria-label="Night ends"
                  disabled={!settings.quietHoursEnabled}
                  value={settings.quietHoursEnd}
                  onChange={(e) => set("quietHoursEnd")(e.target.value)}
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
              <h2 className="text-base font-bold text-foreground">Email to Parents</h2>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="email"
                aria-label="Your email address"
                placeholder="Your email address"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                className="w-40 rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground"
              />
              <button
                type="button"
                onClick={handleTestEmail}
                disabled={testingEmail || !testEmail}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                {testingEmail ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                Test Email
              </button>
            </div>
          </div>

          <p className={`rounded-lg border p-3 text-xs text-foreground ${delivery.emailReady ? "border-emerald-500/30 bg-emerald-500/10" : "border-amber-500/30 bg-amber-500/10"}`}>
            {delivery.emailReady
              ? "Email is ready."
              : "The email service is not set up on the server yet, so no email can be sent."}
          </p>

          <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
            <div>
              <span className="text-xs font-bold text-foreground block">Send emails to parents</span>
              <span className="text-[11px] text-muted-foreground">When off, no email is sent to anyone</span>
            </div>
            <Switch checked={settings.emailEnabled} onChange={set("emailEnabled")} label="Send emails to parents" />
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Parents reply to this email address</label>
              <input
                type="email"
                value={settings.emailReplyTo}
                onChange={(e) => set("emailReplyTo")(e.target.value)}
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
                onChange={(e) => set("minPasswordLength")(Number(e.target.value))}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">Sign out after no activity (minutes)</label>
              <input
                type="number"
                min={15}
                max={480}
                value={settings.sessionTimeoutMinutes}
                onChange={(e) => set("sessionTimeoutMinutes")(Number(e.target.value))}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
              <div>
                <span className="text-xs font-bold text-foreground block">Change temporary password at first login</span>
                <span className="text-[11px] text-muted-foreground">New users must choose their own password</span>
              </div>
              <Switch checked={settings.requireFirstLoginReset} onChange={set("requireFirstLoginReset")} label="Change temporary password at first login" />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
              <div>
                <span className="text-xs font-bold text-foreground block">Hide parent phone numbers in the activity log</span>
                <span className="text-[11px] text-muted-foreground">Shows only the last three digits, also in exports</span>
              </div>
              <Switch checked={settings.maskParentPhones} onChange={set("maskParentPhones")} label="Hide parent phone numbers in the activity log" />
            </div>
          </div>
        </div>

        {/* 4. System Thresholds & Platform Operations */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Sliders className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold text-foreground">School Rules & Maintenance</h2>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <label className="text-foreground">Warn when attendance is below</label>
                <span className="text-primary font-bold">{settings.attendanceLimit}%</span>
              </div>
              <input
                type="range"
                min="60"
                max="95"
                value={settings.attendanceLimit}
                onChange={(e) => set("attendanceLimit")(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <label className="text-foreground">Pass mark: warn when marks are below</label>
                <span className="text-primary font-bold">{settings.gpaWarningLimit}%</span>
              </div>
              <input
                type="range"
                min="40"
                max="80"
                value={settings.gpaWarningLimit}
                onChange={(e) => set("gpaWarningLimit")(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
              <div>
                <span className="text-xs font-bold text-foreground block">Maintenance mode</span>
                <span className="text-[11px] text-muted-foreground">Teachers, parents and students cannot use the system until you turn this off</span>
              </div>
              <Switch checked={settings.maintenanceMode} onChange={set("maintenanceMode")} label="Maintenance mode" />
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
            <span>Changes work immediately and are written in the activity log.</span>
          </div>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-5 text-xs font-semibold text-white shadow-sm hover:bg-[color:var(--uk-blue)]/90 disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {isSaving ? "Saving..." : "Save All Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
