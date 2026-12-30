import { useState } from "react";
import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/authStore";
import { ROLE_HOME } from "@/constants/roles";
import DarkModeToggle from "@/components/shared/DarkModeToggle";
import gsnLogo from "@/public/gsnLogo.png";

function strengthOf(pw) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return score;
}
const labels = ["", "Weak", "Fair", "Strong", "Very Strong"];
const colors = ["bg-muted", "bg-[color:var(--risk-high)]", "bg-[color:var(--risk-medium)]", "bg-secondary", "bg-[color:var(--risk-low)]"];

export default function ChangePassword() {
  const user = useAuthStore((s) => s.user);
  const changePassword = useAuthStore((s) => s.changePassword);
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const minLength = user?.minPasswordLength || 8;
  const score = strengthOf(pw);
  const checks = [
    { label: `At least ${minLength} characters`, ok: pw.length >= minLength },
    { label: "Includes uppercase letter", ok: /[A-Z]/.test(pw) },
    { label: "Includes a number", ok: /[0-9]/.test(pw) },
    { label: "Includes a symbol", ok: /[^A-Za-z0-9]/.test(pw) },
  ];

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (!current) return setErr("Enter your current password.");
    if (pw.length < minLength) return setErr(`Use at least ${minLength} characters.`);
    if (score < 3) return setErr("Password is too weak.");
    if (pw !== confirm) return setErr("Passwords do not match.");
    setLoading(true);
    try {
      const res = await changePassword(current, pw);
      if (res.ok) {
        toast.success("Password changed successfully.");
        navigate(ROLE_HOME[user.role], { replace: true });
      } else {
        setErr(res.error || "Failed to update password.");
      }
    } catch (err) {
      setErr("Password change service is currently offline.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10" style={{ background: "var(--gradient-auth)" }}>
      <div className="absolute top-4 right-4 z-10"><DarkModeToggle /></div>
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-2xl">
        {!user?.isFirstLogin && (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="absolute top-4 right-4 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent p-1 transition-colors cursor-pointer"
            title="Go Back"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        )}
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src={gsnLogo}
            alt="G.S NYAGATARE Logo"
            className="h-20 w-20 object-contain rounded-xl mb-2"
          />
          <h1 className="mt-2 text-xl font-bold">Set a new password</h1>
          <p className="text-sm text-muted-foreground">First-time login — please change your password to continue.</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {[
            { label: "Current password", value: current, set: setCurrent },
            { label: "New password", value: pw, set: setPw },
            { label: "Confirm new password", value: confirm, set: setConfirm },
          ].map((f, i) => (
            <div key={i}>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">{f.label}</label>
              <div className="relative">
                <input
                  type={show ? "text" : "password"}
                  value={f.value}
                  onChange={(e) => f.set(e.target.value)}
                  className="h-11 w-full rounded-md border border-border bg-background px-3 pr-10 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                {i === 0 && (
                  <button type="button" aria-label={show ? "Hide passwords" : "Show passwords"} onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                )}
              </div>
            </div>
          ))}

          {pw && (
            <div>
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className={`h-1.5 flex-1 rounded-full ${n <= score ? colors[score] : "bg-muted"}`} />
                ))}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">Strength: <span className="font-semibold text-foreground">{labels[score]}</span></div>
            </div>
          )}

          <ul className="space-y-1 text-xs">
            {checks.map((c, i) => (
              <li key={i} className={`flex items-center gap-2 ${c.ok ? "text-[color:var(--risk-low)]" : "text-muted-foreground"}`}>
                {c.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />} {c.label}
              </li>
            ))}
          </ul>

          {err && (
            <div className="rounded-md border border-[color:var(--risk-high)]/40 bg-[color:var(--risk-high)]/10 px-3 py-2 text-xs text-[color:var(--risk-high)]">{err}</div>
          )}

          <div className="flex gap-2.5">
            {!user?.isFirstLogin && (
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-md border border-border bg-card text-sm font-semibold text-muted-foreground transition-all hover:bg-accent hover:text-foreground cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className={`inline-flex h-11 ${!user?.isFirstLogin ? "flex-1" : "w-full"} items-center justify-center gap-2 rounded-md bg-primary text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90 disabled:opacity-60 cursor-pointer`}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Update password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}