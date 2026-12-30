import { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import {
  ArrowRight,
  Sun,
  Moon,
  Mail,
  Phone,
  MapPin,
  Menu,
  X,
  GraduationCap,
  Brain,
  Shield,
  Users,
  BookOpen,
  HeartHandshake,
  ShieldCheck,
  Home,
  Info,
  MessageSquare,
  Award,
  Calendar,
  CheckCircle2,
  Globe,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import gsnLogo from "@/public/gsnLogo.png";
import { useAuthStore } from "@/stores/authStore";
import { ROLE_HOME } from "@/constants/roles";
import { contactAPI, analyticsAPI } from "@/lib/api";

function Navbar({ darkMode, toggleDark }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const isAuthenticated = Boolean(user && token);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navLinks = [
    { label: "Home", path: "/home", icon: Home },
    { label: "About Us", path: "/about", icon: Info },
    { label: "Contact Us", path: "/contact", icon: Mail },
  ];

  const handleNavClick = useCallback(
    (link) => {
      navigate(link.path);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setMobileOpen(false);
    },
    [navigate]
  );

  const isLinkActive = (link) => {
    if (link.path === "/home") {
      return location.pathname === "/" || location.pathname === "/home";
    }
    return location.pathname === link.path;
  };

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 border-b ${
        scrolled
          ? "bg-card/95 backdrop-blur-md border-border shadow-sm"
          : "bg-card/90 backdrop-blur-sm border-border/60"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3">
        <button
          onClick={() => handleNavClick(navLinks[0])}
          className="flex items-center gap-3 group cursor-pointer text-left"
        >
          <img
            src={gsnLogo}
            alt="G.S NYAGATARE"
            className="h-11 w-11 rounded-lg object-contain transition-transform group-hover:scale-105"
          />
          <div>
            <span className="text-base sm:text-lg font-extrabold tracking-tight text-primary block leading-none">
              G.S NYAGATARE
            </span>
            <span className="text-[11px] font-semibold italic text-secondary block mt-0.5">
              Together for a Better Future
            </span>
          </div>
        </button>

        <div className="hidden lg:flex items-center gap-2">
          {navLinks.map((l) => {
            const Icon = l.icon;
            const active = isLinkActive(l);
            return (
              <button
                key={l.path}
                onClick={() => handleNavClick(l)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-foreground/80 hover:bg-accent hover:text-primary"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {l.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={toggleDark}
            className="rounded-full p-2 border border-border bg-card hover:bg-accent text-foreground transition-colors cursor-pointer"
            aria-label="Toggle dark mode"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-primary" />}
          </button>
          {isAuthenticated ? (
            <button
              onClick={() => navigate(ROLE_HOME[user.role])}
              className="hidden sm:inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-bold text-primary-foreground shadow-md hover:bg-primary/90 transition-all cursor-pointer"
            >
              Dashboard <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <Link
              to="/login"
              className="hidden sm:inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-bold text-primary-foreground shadow-md hover:bg-primary/90 transition-all"
            >
              Sign In <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden rounded-lg p-2 border border-border hover:bg-accent transition-colors"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-card border-t border-border px-6 py-4 space-y-2 shadow-lg">
          {navLinks.map((l) => {
            const active = isLinkActive(l);
            return (
              <button
                key={l.path}
                onClick={() => handleNavClick(l)}
                className={`block w-full text-left text-sm font-semibold py-2 px-3 rounded-lg ${
                  active ? "bg-primary/10 text-primary" : "text-foreground hover:text-primary"
                }`}
              >
                {l.label}
              </button>
            );
          })}
          {isAuthenticated ? (
            <button
              onClick={() => navigate(ROLE_HOME[user.role])}
              className="w-full h-10 flex items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground"
            >
              Dashboard <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <Link
              to="/login"
              className="w-full h-10 flex items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground"
            >
              Sign In <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}
    </nav>
  );
}

export default function LandingPage() {
  const darkMode = useAuthStore((s) => s.darkMode);
  const toggleDarkMode = useAuthStore((s) => s.toggleDarkMode);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const isAuthenticated = Boolean(user && token);
  const navigate = useNavigate();
  const location = useLocation();

  const [contactForm, setContactForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    subject: "",
    message: "",
  });
  const [sendingMessage, setSendingMessage] = useState(false);
  const [schoolContact, setSchoolContact] = useState({
    address:
      "G.S NYAGATARE, Nyagatare II Village, Nyagatare Cell, Nyagatare Sector, Nyagatare District, Eastern Province, Rwanda",
    phone: "",
    email: "",
    website: "",
    officeHours: "School Office Hours: Mon – Fri • 07:30 – 17:00 CAT",
  });
  const [liveStats, setLiveStats] = useState(() => {
    try {
      const raw = sessionStorage.getItem("GSN_public_stats_cache");
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.ts && Date.now() - parsed.ts < 60000 && parsed.stats) {
        return parsed.stats;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [loadingStats, setLoadingStats] = useState(() => !liveStats);

  const loadContactInfo = useCallback(() => {
    contactAPI
      .getInfo()
      .then((res) => {
        if (res?.success && res.contactInfo) {
          setSchoolContact((prev) => ({ ...prev, ...res.contactInfo }));
        }
      })
      .catch(() => {});
  }, []);

  const loadPublicStats = useCallback(() => {
    analyticsAPI
      .getPublicStats()
      .then((res) => {
        if (res?.success && res.stats) {
          setLiveStats(res.stats);
          try {
            sessionStorage.setItem(
              "GSN_public_stats_cache",
              JSON.stringify({ ts: Date.now(), stats: res.stats })
            );
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoadingStats(false));
  }, []);

  useEffect(() => {
    loadContactInfo();
    loadPublicStats();
    const onDbChange = (e) => {
      if (e?.detail?.type === "contact_info_change") {
        loadContactInfo();
      } else {
        loadPublicStats();
      }
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => window.removeEventListener("GSN_db_change", onDbChange);
  }, [loadContactInfo, loadPublicStats]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [location.pathname]);

  const activePage =
    location.pathname === "/about"
      ? "about"
      : location.pathname === "/contact"
      ? "contact"
      : "home";

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    if (!contactForm.fullName.trim() || !contactForm.message.trim()) {
      toast.error("Please enter your full name and message.");
      return;
    }
    setSendingMessage(true);
    try {
      const res = await contactAPI.send(contactForm);
      if (res?.success) {
        toast.success(res.message);
        setContactForm({ fullName: "", phone: "", email: "", subject: "", message: "" });
      } else {
        toast.error(res?.message || "Failed to send message.");
      }
    } catch (err) {
      toast.error("Could not send message: " + err.message);
    } finally {
      setSendingMessage(false);
    }
  };

  const heroStats = [
    {
      icon: Users,
      value: liveStats ? String(liveStats.totalStudents ?? 0) : "—",
      label: "Total Students",
      sub: liveStats ? `${liveStats.totalClasses ?? 0} classes` : "Live DB",
      pct: liveStats?.totalStudents ? 100 : 0,
      accent: "blue",
    },
    {
      icon: GraduationCap,
      value: liveStats ? String(liveStats.totalTeachers ?? 0) : "—",
      label: "Total Teachers",
      sub: "Assigned staff",
      pct: liveStats?.totalTeachers ? 100 : 0,
      accent: "green",
    },
    {
      icon: HeartHandshake,
      value: liveStats ? String(liveStats.totalParents ?? 0) : "—",
      label: "Total Parents",
      sub: "Linked guardians",
      pct:
        liveStats?.totalStudents > 0
          ? Math.min(100, Math.round(((liveStats.totalParents ?? 0) / liveStats.totalStudents) * 100))
          : 0,
      accent: "blue",
    },
    {
      icon: ShieldCheck,
      value:
        liveStats?.attendanceRate !== null && liveStats?.attendanceRate !== undefined
          ? `${liveStats.attendanceRate}%`
          : "0%",
      label: "Attendance Rate",
      sub:
        liveStats?.recordedSessionsCount > 0
          ? `${liveStats.recordedSessionsCount} sessions`
          : "Awaiting roll call",
      pct:
        liveStats?.attendanceRate !== null && liveStats?.attendanceRate !== undefined
          ? Math.min(100, Math.round(Number(liveStats.attendanceRate)))
          : 0,
      accent: "green",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-hidden">
      <Navbar darkMode={darkMode} toggleDark={toggleDarkMode} />

      <main className="flex-1">
        {/* HOME PAGE */}
        {activePage === "home" && (
          <section
            id="hero"
            className="relative pt-24 pb-0 overflow-hidden"
            style={{
              background: darkMode
                ? "radial-gradient(circle at 80% 30%, oklch(0.24 0.08 152 / 0.35), transparent 55%), radial-gradient(circle at 15% 20%, oklch(0.25 0.09 258 / 0.4), var(--background))"
                : "radial-gradient(circle at 85% 35%, oklch(0.92 0.06 152 / 0.45), transparent 50%), radial-gradient(circle at 12% 25%, oklch(0.92 0.05 252 / 0.55), #ffffff)",
            }}
          >
            <div className="relative z-10 mx-auto max-w-7xl px-6 pt-8 pb-12">
              <div className="grid lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6">
                  <div className="inline-flex items-center gap-2 rounded-full border border-secondary/30 bg-secondary/10 px-4 py-1.5 text-xs font-bold text-secondary mb-6">
                    <GraduationCap className="h-4 w-4" />
                    G.S NYAGATARE — Smart School Management
                  </div>

                  <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
                    <span className="text-primary block">Predict. Prevent.</span>
                    <span className="text-secondary block mt-1">Retain.</span>
                  </h1>

                  <p className="mt-5 max-w-xl text-base sm:text-lg text-muted-foreground leading-relaxed">
                    Enhancing Parental Involvement through a Web and SMS-Based Early Warning System for Student Absenteeism and Poor Academic Performance at{" "}
                    <strong className="text-foreground">G.S NYAGATARE</strong>.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    {isAuthenticated ? (
                      <button
                        onClick={() => navigate(ROLE_HOME[user.role])}
                        className="group inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary/90 hover:scale-[1.02] cursor-pointer"
                      >
                        Go to Dashboard <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </button>
                    ) : (
                      <Link
                        to="/login"
                        className="group inline-flex h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:bg-primary/90 hover:scale-[1.02]"
                      >
                        Get Started <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                      </Link>
                    )}

                    <button
                      onClick={() => navigate("/about")}
                      className="group inline-flex h-12 items-center gap-2 rounded-full border-2 border-secondary/50 bg-card px-7 text-sm font-bold text-secondary shadow-sm transition-all hover:bg-secondary/10 hover:scale-[1.02] cursor-pointer"
                    >
                      <BookOpen className="h-4 w-4" />
                      Learn More <ArrowRight className="h-4 w-4" />
                    </button>

                    <Link
                      to="/student-enrollment"
                      className="inline-flex h-12 items-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground shadow-sm transition-all hover:border-primary/40 hover:text-primary"
                    >
                      <GraduationCap className="h-4 w-4 text-primary" />
                      Student Enrollment
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-6 flex justify-center lg:justify-end">
                  <div className="relative w-full max-w-lg">
                    <div className="absolute -inset-3 rounded-[2.5rem] bg-gradient-to-br from-secondary via-primary to-secondary opacity-90 blur-[1px]" />
                    <div className="relative rounded-[2.2rem] bg-card p-6 sm:p-8 shadow-2xl border border-border overflow-hidden">
                      <div className="rounded-2xl bg-gradient-to-r from-primary to-primary/85 px-5 py-4 text-primary-foreground flex items-center justify-between shadow-md">
                        <div>
                          <div className="text-lg sm:text-xl font-extrabold tracking-wide">G.S NYAGATARE</div>
                          <div className="text-[11px] opacity-90">Nyagatare District • Eastern Province, Rwanda</div>
                        </div>
                        <div className="flex flex-col gap-1 w-10 rounded overflow-hidden shadow">
                          <span className="h-2 w-full bg-sky-400" />
                          <span className="h-1.5 w-full bg-yellow-400" />
                          <span className="h-1.5 w-full bg-emerald-600" />
                        </div>
                      </div>

                      <div className="py-6 flex flex-col items-center text-center">
                        <img
                          src={gsnLogo}
                          alt="G.S NYAGATARE Emblem"
                          className="h-44 w-44 sm:h-52 sm:w-52 object-contain drop-shadow-xl"
                        />
                      </div>

                      <div className="mx-auto max-w-sm rounded-2xl border border-secondary/25 bg-secondary/10 px-4 py-3 flex items-center gap-3 shadow-sm">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground shadow">
                          <Users className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-sm font-extrabold italic text-primary">
                            Together for a Better Future
                          </div>
                          <div className="text-[11px] font-medium text-secondary">
                            Web Portal &amp; Bilingual SMS Early Warning
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 relative z-20">
                {heroStats.map((st) => {
                  const Icon = st.icon;
                  const isBlue = st.accent === "blue";
                  return (
                    <div
                      key={st.label}
                      className="rounded-2xl border border-border bg-card p-5 shadow-md hover:-translate-y-0.5 transition-all"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div
                            className={`flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-sm ${
                              isBlue ? "bg-primary" : "bg-secondary"
                            }`}
                          >
                            <Icon className="h-6 w-6" />
                          </div>
                          <div>
                            {loadingStats && !liveStats ? (
                              <div className="h-6 w-14 rounded bg-muted animate-pulse" />
                            ) : (
                              <div className="text-2xl font-extrabold tracking-tight text-foreground leading-none">
                                {st.value}
                              </div>
                            )}
                            <div className="text-xs font-semibold text-muted-foreground mt-1">{st.label}</div>
                          </div>
                        </div>
                        <span className={`text-[11px] font-bold ${isBlue ? "text-primary" : "text-secondary"}`}>
                          {st.sub}
                        </span>
                      </div>
                      <div className="mt-3 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${isBlue ? "bg-primary" : "bg-secondary"}`}
                          style={{ width: `${st.pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="relative mt-4">
              <div className="h-3 w-full bg-secondary/90" />
            </div>
          </section>
        )}

        {/* HOME PAGE WORKFLOW SECTION */}
        {activePage === "home" && (
          <section className="py-16 px-6 bg-card/60">
            <div className="mx-auto max-w-7xl">
              <div className="rounded-3xl border border-border bg-background p-6 sm:p-8 shadow-sm space-y-6">
                <div className="text-center max-w-2xl mx-auto">
                  <span className="text-xs font-bold uppercase tracking-wider text-primary">How G.S NYAGATARE Supports Learners</span>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-foreground mt-1">
                    From Classroom Monitoring to Family Collaboration
                  </h2>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { step: "01", icon: Calendar, title: "Daily Roll Call", desc: "Teachers record Present, Absent, Late, or Excused status every school day." },
                    { step: "02", icon: Award, title: "CAT & Exam Tracking", desc: "Continuous assessment and exam totals highlight academic dips before term end." },
                    { step: "03", icon: Shield, title: "Teacher Warning Review", desc: "Low, Medium, and High alerts are reviewed by teachers & Head Teacher first." },
                    { step: "04", icon: HeartHandshake, title: "Parent SMS & Follow-Up", desc: "Guardians receive bilingual SMS updates and collaborate on tutoring or meetings." },
                  ].map((w) => {
                    const Icon = w.icon;
                    return (
                      <div key={w.step} className="rounded-2xl border border-border bg-card p-4 space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Icon className="h-4.5 w-4.5" />
                          </div>
                          <span className="font-mono text-xs font-extrabold text-secondary">STEP {w.step}</span>
                        </div>
                        <h3 className="text-sm font-bold text-foreground">{w.title}</h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">{w.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ABOUT US PAGE ONLY (/about) */}
        {activePage === "about" && (
          <section id="about" className="relative pt-28 pb-20 px-6 bg-card/60">
            <div className="mx-auto max-w-7xl space-y-14">
              {/* Historical Overview & Vision/Mission/Values */}
              <div className="grid lg:grid-cols-12 gap-10 items-start">
                <div className="lg:col-span-7 space-y-5">
                  <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-1.5 text-xs font-bold text-primary">
                    <GraduationCap className="h-3.5 w-3.5" /> Historical Overview of the School
                  </div>
                  <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                    Groupe Scolaire <span className="text-secondary">Nyagatare (G.S NYAGATARE)</span>
                  </h2>

                  <div className="space-y-3 text-sm sm:text-base text-muted-foreground leading-relaxed">
                    <p>
                      <strong className="text-foreground">Establishment:</strong> G.S Nyagatare was established in{" "}
                      <strong className="text-foreground">1952</strong> as a primary school. It is a{" "}
                      <strong className="text-foreground">public school</strong> that began with{" "}
                      <strong className="text-foreground">87 learners and 4 teachers</strong>.
                    </p>
                    <p>
                      The school was founded to serve children in surrounding communities where no other schools existed.
                    </p>
                  </div>

                  {/* Key Milestones */}
                  <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-primary flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-secondary" /> Key Milestones
                    </h3>
                    <div className="space-y-2.5">
                      {[
                        {
                          year: "1952",
                          detail:
                            "Established as a public primary school with 87 learners and 4 teachers to serve surrounding communities.",
                        },
                        {
                          year: "2009",
                          detail:
                            "Introduction of Nine-Year Basic Education and establishment of O’Level to reduce long-distance travel for secondary education.",
                        },
                        {
                          year: "2012",
                          detail:
                            "Introduction of A’Level, expanding the school to full secondary education.",
                        },
                      ].map((m) => (
                        <div key={m.year} className="flex items-start gap-3">
                          <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-extrabold text-primary">
                            {m.year}
                          </span>
                          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{m.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 pt-1">
                    {[
                      { icon: MapPin, label: "Location & Status", value: `Public School • ${schoolContact.address}` },
                      { icon: BookOpen, label: "Education Levels", value: "Primary (1952) • O’Level (2009) • A’Level (2012)" },
                      { icon: Phone, label: "School Office & SMS", value: `${schoolContact.phone} • Sender ID: GS-NYAGATARE` },
                      { icon: Mail, label: "Official Email", value: schoolContact.email },
                    ].map((fact) => {
                      const Icon = fact.icon;
                      return (
                        <div key={fact.label} className="flex items-start gap-3 rounded-xl border border-border bg-card p-3.5 shadow-xs">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="text-xs">
                            <span className="font-bold uppercase tracking-wider text-muted-foreground block text-[10px]">
                              {fact.label}
                            </span>
                            <span className="font-semibold text-foreground">{fact.value}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-2xl border border-border border-l-4 border-l-primary bg-card p-5 shadow-sm space-y-1.5">
                    <div className="flex items-center gap-2 text-primary font-extrabold text-sm">
                      <Brain className="h-4.5 w-4.5" /> School Vision
                    </div>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      Be a source of knowledge, values and productive citizens who participate actively in national development.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border border-l-4 border-l-secondary bg-card p-5 shadow-sm space-y-1.5">
                    <div className="flex items-center gap-2 text-secondary font-extrabold text-sm">
                      <MessageSquare className="h-4.5 w-4.5" /> School Mission
                    </div>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      To empower students acquiring skills, information and technology, science, geography, history, languages, literature and values that help them to grow their thinking capacity and social welfare in community.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border border-l-4 border-l-primary bg-card p-5 shadow-sm space-y-3">
                    <div className="flex items-center gap-2 text-primary font-extrabold text-sm">
                      <Award className="h-4.5 w-4.5" /> Core Values of G.S NYAGATARE School
                    </div>
                    <ol className="space-y-2 pt-0.5">
                      {[
                        "Health and Sanitation",
                        "Discipline",
                        "Brotherhood",
                        "Self-esteem",
                        "Punctuality",
                      ].map((val, idx) => (
                        <li
                          key={val}
                          className="flex items-center gap-2.5 rounded-xl bg-secondary/10 px-3.5 py-2 text-xs font-bold text-secondary"
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-extrabold text-secondary-foreground">
                            {idx + 1}
                          </span>
                          <span>{val}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>

              {/* Academic Programs: Pathways & Old Combinations */}
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-secondary">Programs</span>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-foreground">
                      Academic Pathways &amp; A&apos;Level Combinations
                    </h2>
                  </div>
                  <span className="text-xs text-muted-foreground">Primary, Nine-Year Basic Education (O&apos;Level) &amp; A&apos;Level</span>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  {/* Pathways */}
                  <div className="rounded-2xl border border-border border-t-4 border-t-primary bg-card p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-extrabold text-foreground">Pathways</h3>
                      <span className="rounded-full bg-primary/10 px-3 py-0.5 text-[11px] font-bold text-primary">
                        3 Academic Pathways
                      </span>
                    </div>
                    <ol className="space-y-3">
                      {[
                        { num: "1", title: "Arts and Humanities", desc: "Social sciences, civic leadership, history, geography, and community development." },
                        { num: "2", title: "Languages", desc: "Multilingual communication and literary mastery across English, French, Kinyarwanda, and Kiswahili." },
                        { num: "3", title: "Sciences Stream II", desc: "Applied sciences, mathematics, and analytical inquiry preparing learners for STEM progression." },
                      ].map((p) => (
                        <li key={p.num} className="flex items-start gap-3 rounded-xl border border-border/70 bg-background/60 p-3.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-extrabold text-primary-foreground">
                            {p.num}
                          </span>
                          <div>
                            <div className="text-sm font-bold text-foreground">{p.title}</div>
                            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{p.desc}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Old Combinations */}
                  <div className="rounded-2xl border border-border border-t-4 border-t-secondary bg-card p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-extrabold text-foreground">Old Combinations</h3>
                      <span className="rounded-full bg-secondary/10 px-3 py-0.5 text-[11px] font-bold text-secondary">
                        4 Classic Combinations
                      </span>
                    </div>
                    <ol className="space-y-3">
                      {[
                        { num: "1", code: "MPC", title: "Mathematics, Physics, Computer Sciences" },
                        { num: "2", code: "HGL", title: "History, Geography, Literature" },
                        { num: "3", code: "MEG", title: "Mathematics, Economics, Geography" },
                        { num: "4", code: "LFKK", title: "Literature, French, Kiswahili, Kinyarwanda" },
                      ].map((c) => (
                        <li key={c.code} className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 p-3.5">
                          <div className="flex items-center gap-3">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-extrabold text-secondary-foreground">
                              {c.num}
                            </span>
                            <span className="text-sm font-semibold text-foreground">{c.title}</span>
                          </div>
                          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-extrabold text-primary shrink-0">
                            {c.code}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>

            </div>
          </section>
        )}

        {/* CONTACT US PAGE ONLY (/contact) */}
        {activePage === "contact" && (
          <section id="contact" className="pb-20">
            {/* Top Royal Blue Header Band matching G.S NYAGATARE palette */}
            <div className="bg-primary text-primary-foreground pt-32 pb-36 px-6 text-center">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-wide uppercase">
                GET IN TOUCH
              </h1>
              <p className="text-xs sm:text-sm opacity-90 mt-2 max-w-xl mx-auto">
                Groupe Scolaire Nyagatare (G.S NYAGATARE) • Reach the Head Teacher&apos;s office or technical support team.
              </p>
            </div>

            {/* Overlapping Split Form + Green Contact Info Card */}
            <div className="px-4 sm:px-6 -mt-24">
              <div className="mx-auto max-w-4xl rounded-xl border border-border bg-card shadow-2xl overflow-hidden grid md:grid-cols-12">
                {/* Left: Drop a Message Form */}
                <div className="md:col-span-7 p-7 sm:p-10 bg-card">
                  <h2 className="text-lg font-bold text-primary mb-7">Drop a Message</h2>

                  <form onSubmit={handleContactSubmit} className="space-y-6">
                    <div className="grid sm:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-xs font-medium text-muted-foreground mb-1">Full Name</label>
                        <input
                          type="text"
                          required
                          value={contactForm.fullName}
                          onChange={(e) => setContactForm({ ...contactForm, fullName: e.target.value })}
                          className="w-full border-b border-border bg-transparent py-1.5 text-sm text-foreground focus:border-primary focus:outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-muted-foreground mb-1">Phone</label>
                        <input
                          type="tel"
                          value={contactForm.phone}
                          onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                          className="w-full border-b border-border bg-transparent py-1.5 text-sm text-foreground focus:border-primary focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-xs font-medium text-muted-foreground mb-1">Email</label>
                        <input
                          type="email"
                          value={contactForm.email}
                          onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                          className="w-full border-b border-border bg-transparent py-1.5 text-sm text-foreground focus:border-primary focus:outline-none transition-colors"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-muted-foreground mb-1">Subject</label>
                        <input
                          type="text"
                          value={contactForm.subject}
                          onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                          className="w-full border-b border-border bg-transparent py-1.5 text-sm text-foreground focus:border-primary focus:outline-none transition-colors"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-12 gap-5 items-end pt-1">
                      <div className="sm:col-span-7">
                        <label className="block text-xs font-medium text-muted-foreground mb-1">Message</label>
                        <textarea
                          rows={2}
                          required
                          value={contactForm.message}
                          onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                          className="w-full border-b border-border bg-transparent py-1.5 text-sm text-foreground focus:border-primary focus:outline-none transition-colors resize-y"
                        />
                      </div>
                      <div className="sm:col-span-5 flex sm:justify-end">
                        <button
                          type="submit"
                          disabled={sendingMessage}
                          className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-2.5 text-xs sm:text-sm font-semibold text-primary-foreground shadow-md hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
                        >
                          {sendingMessage && <Loader2 className="h-4 w-4 animate-spin" />}
                          Send message
                        </button>
                      </div>
                    </div>
                  </form>
                </div>

                {/* Right: Contact Information in School Emerald Green */}
                <div className="md:col-span-5 bg-secondary text-secondary-foreground p-7 sm:p-10 flex flex-col justify-between space-y-8">
                  <div className="space-y-6">
                    <h2 className="text-lg font-bold">Contact Information</h2>

                    <div className="space-y-5 text-xs sm:text-sm">
                      <div className="flex items-start gap-3">
                        <MapPin className="h-4 w-4 shrink-0 mt-1 opacity-95" />
                        <span className="leading-relaxed">
                          {schoolContact.address}
                        </span>
                      </div>

                      {schoolContact.phone && (
                        <div className="flex items-center gap-3">
                          <Phone className="h-4 w-4 shrink-0 opacity-95" />
                          <a href={`tel:${schoolContact.phone.replace(/\s+/g, "")}`} className="hover:underline">
                            {schoolContact.phone}
                          </a>
                        </div>
                      )}

                      {schoolContact.email && (
                        <div className="flex items-center gap-3">
                          <Mail className="h-4 w-4 shrink-0 opacity-95" />
                          <a href={`mailto:${schoolContact.email}`} className="hover:underline">
                            {schoolContact.email}
                          </a>
                        </div>
                      )}

                      {schoolContact.website && (
                        <div className="flex items-center gap-3">
                          <Globe className="h-4 w-4 shrink-0 opacity-95" />
                          <a href={schoolContact.website} target="_blank" rel="noreferrer" className="hover:underline">
                            {schoolContact.website}
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-white/20 text-[11px] opacity-90">
                    {schoolContact.officeHours}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* FOOTER */}
      <footer className="bg-primary text-primary-foreground border-t-4 border-secondary">
        <div className="mx-auto max-w-7xl px-6 py-12">
          <div className="grid gap-10 md:grid-cols-12">
            {/* Brand, Logo, Slogan & Short Project Description */}
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={gsnLogo}
                  alt="G.S NYAGATARE Logo"
                  className="h-12 w-12 rounded-xl bg-white p-1 object-contain shadow-md shrink-0"
                />
                <div>
                  <div className="text-base sm:text-lg font-extrabold tracking-tight leading-none">
                    G.S NYAGATARE
                  </div>
                  <div className="text-xs font-semibold italic text-emerald-200 mt-1">
                    Together for a Better Future
                  </div>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-primary-foreground/85 leading-relaxed max-w-md">
                Enhancing Parental Involvement through a Web and SMS-Based Early Warning System for Student Absenteeism and Poor Academic Performance at Groupe Scolaire Nyagatare.
              </p>

              {/* Official Digital Channels */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {schoolContact.website && (
                  <a
                    href={schoolContact.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-secondary hover:text-secondary-foreground px-3.5 py-1.5 text-xs font-semibold transition-colors"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Official Website
                  </a>
                )}
                <a
                  href="https://maps.google.com/?q=GS+Nyagatare,+Nyagatare,+Rwanda"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-secondary hover:text-secondary-foreground px-3.5 py-1.5 text-xs font-semibold transition-colors"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Campus Map
                </a>
              </div>
            </div>

            {/* Quick Links */}
            <div className="md:col-span-3 space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                Quick Links
              </h3>
              <ul className="space-y-2.5 text-xs sm:text-sm font-medium">
                {[
                  { label: "Home", path: "/home", icon: Home },
                  { label: "About Us", path: "/about", icon: Info },
                  { label: "Contact Us", path: "/contact", icon: Mail },
                ].map((q) => {
                  const Icon = q.icon;
                  return (
                    <li key={q.path}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(q.path);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="inline-flex items-center gap-2 text-primary-foreground/90 hover:text-emerald-200 transition-colors cursor-pointer"
                      >
                        <Icon className="h-3.5 w-3.5 opacity-85" />
                        <span>{q.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Location & Official Contact Details */}
            <div className="md:col-span-4 space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                School Location &amp; Contact
              </h3>
              <div className="space-y-3 text-xs sm:text-sm text-primary-foreground/90">
                <div className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-emerald-200" />
                  <span className="leading-relaxed">
                    {schoolContact.address}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 shrink-0 text-emerald-200" />
                  <a href={`tel:${schoolContact.phone.replace(/\s+/g, "")}`} className="hover:text-emerald-200 hover:underline transition-colors">
                    {schoolContact.phone}
                  </a>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-emerald-200" />
                  <a href={`mailto:${schoolContact.email}`} className="hover:text-emerald-200 hover:underline transition-colors">
                    {schoolContact.email}
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-primary-foreground/85">
            <p className="text-center sm:text-left">
              &copy; {new Date().getFullYear()} Groupe Scolaire Nyagatare (G.S NYAGATARE). All rights reserved.
            </p>
            <p className="text-center sm:text-right text-primary-foreground/75">
              Public School • Est. 1952 • Nyagatare District, Rwanda
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
