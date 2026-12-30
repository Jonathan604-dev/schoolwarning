import { useState, useEffect } from "react";
import { Eye, EyeOff, Loader2, ArrowLeft } from "lucide-react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { toast } from "sonner";
import gsnLogo from "@/public/gsnLogo.png";
import { useAuthStore } from "@/stores/authStore";
import { ROLE_HOME } from "@/constants/roles";
import DarkModeToggle from "@/components/shared/DarkModeToggle";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const login = useAuthStore((s) => s.login);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const navigate = useNavigate();
  const location = useLocation();
  const loggedOutNotice = Boolean(location.state?.loggedOut);

  useEffect(() => {
    if (user && token) {
      if (user.isFirstLogin) navigate("/change-password", { replace: true });
      else navigate(ROLE_HOME[user.role] || "/", { replace: true });
    } else {
      setEmail("");
      setPassword("");
    }
  }, [user, token, navigate]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    if (!email || !password) {
      setErr("Please enter your email (or phone number) and password.");
      return;
    }
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      setLoading(false);
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      toast.success(`Welcome back, ${res.user.name.split(" ")[0]}!`);
      if (res.user.isFirstLogin) navigate("/change-password", { replace: true });
      else navigate(ROLE_HOME[res.user.role], { replace: true });
    } catch (error) {
      setLoading(false);
      setErr("An unexpected error occurred. Please try again.");
    }
  };

  return (
    <div
      className="relative flex min-h-screen items-center justify-center px-4 py-10"
      style={{ background: "var(--gradient-auth)" }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute -bottom-40 -right-32 h-[28rem] w-[28rem] rounded-full bg-secondary/20 blur-3xl" />
      </div>
      <Link
        to="/"
        className="absolute top-4 left-4 z-10 inline-flex items-center gap-2 rounded-lg border border-border bg-card/80 px-4 py-2 text-sm font-medium text-muted-foreground shadow-sm backdrop-blur-sm transition-all hover:bg-card hover:text-foreground hover:shadow-md"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </Link>
      <div className="absolute top-4 right-4 z-10">
        <DarkModeToggle />
      </div>

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-card overflow-hidden shadow-2xl">
        <div className="h-1.5 w-full bg-gradient-to-r from-primary via-secondary to-primary" />
        <div className="p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <img
            src={gsnLogo}
            alt="G.S NYAGATARE Logo"
            className="h-20 w-20 object-contain rounded-xl mb-2"
          />
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-primary">G.S NYAGATARE</h1>
          <span className="text-xs font-semibold italic text-secondary">Together for a Better Future</span>
          <p className="text-xs text-muted-foreground mt-1.5">Enhancing Parental Involvement through a Web and SMS-Based Early Warning System for Student Absenteeism and Poor Performance in NYAGATARE District</p>
        </div>

        {loggedOutNotice && !err && (
          <div className="mb-4 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
            You have signed out. Please enter your email and password to log in again.
          </div>
        )}

        <form onSubmit={onSubmit} autoComplete="off" className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Email or parent phone number
            </label>
            <input
              type="text"
              name="gsn-email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
              placeholder="you@gsnyagatare.rw or 078..."
              className="h-11 w-full rounded-md border border-border bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Password
            </label>
            <div className="relative">
              <input
                type={show ? "text" : "password"}
                name="gsn-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="••••••••"
                className="h-11 w-full rounded-md border border-border bg-background px-3 pr-10 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label={show ? "Hide password" : "Show password"}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {err && (
            <div className="rounded-md border border-[color:var(--risk-high)]/40 bg-[color:var(--risk-high)]/10 px-3 py-2 text-xs text-[color:var(--risk-high)]">
              {err}
            </div>
          )}

          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Credentials required on sign-in
            </span>
            <button
              type="button"
              onClick={() => setForgotOpen(true)}
              className="font-medium text-primary hover:underline"
            >
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:bg-primary/90 disabled:opacity-60 cursor-pointer"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign in
          </button>
        </form>
        </div>
      </div>

      {forgotOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setForgotOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
            <h2 className="text-lg font-semibold">Forgot your password?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Ask your Head Teacher or the school office for a new one. You can also write to the school: give your name and phone number so they can call you.
            </p>
            <Link
              to="/contact"
              className="mr-2 mt-4 inline-flex h-9 items-center justify-center rounded-md border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted"
            >
              Write to the school
            </Link>
            <button
              onClick={() => setForgotOpen(false)}
              className="mt-4 inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}