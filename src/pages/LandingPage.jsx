import { useState, useEffect, useRef, useCallback } from "react";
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
} from "lucide-react";
import gsnLogo from "@/public/gsnLogo.png";
import { useAuthStore } from "@/stores/authStore";
import { ROLE_HOME } from "@/constants/roles";

function useScrollReveal(options = {}) {
  const ref = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.unobserve(el);
        }
      },
      { threshold: 0.12, ...options }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, isVisible];
}

function Navbar({ darkMode, toggleDark }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navLinks = [
    { label: "Home", id: "hero", path: "/home", icon: Home },
    { label: "About Us", id: "about", path: "/about", icon: Info },
    { label: "Contact Us", id: "contact", path: "/contact", icon: Mail },
  ];

  const handleNavClick = useCallback(
    (link) => {
      navigate(link.path);
      const el = document.getElementById(link.id);
      if (el) el.scrollIntoView({ behavior: "smooth" });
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
          : "bg-card/85 backdrop-blur-sm border-border/60"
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
                key={l.id}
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
          {user ? (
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
          {navLinks.map((l) => (
            <button
              key={l.id}
              onClick={() => handleNavClick(l)}
              className="block w-full text-left text-sm font-semibold text-foreground hover:text-primary py-2"
            >
              {l.label}
            </button>
          ))}
          {user ? (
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
  const navigate = useNavigate();
  const location = useLocation();
  const [heroRef, heroVisible] = useScrollReveal({ threshold: 0.1 });
  const [aboutRef, aboutVisible] = useScrollReveal();
  const [contactRef, contactVisible] = useScrollReveal();

  useEffect(() => {
    document.documentElement.classList.add("landing-smooth-scroll");
    return () => document.documentElement.classList.remove("landing-smooth-scroll");
  }, []);

  useEffect(() => {
    const pathToSection = {
      "/home": "hero",
      "/about": "about",
      "/contact": "contact",
    };
    const targetId = pathToSection[location.pathname];
    if (targetId) {
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) el.scrollIntoView({ behavior: "smooth" });
      }, 60);
    }
  }, [location.pathname]);

  const heroStats = [
    {
      icon: Users,
      value: "842",
      label: "Total Students",
      trend: "+5%",
      accent: "blue",
    },
    {
      icon: GraduationCap,
      value: "48",
      label: "Total Teachers",
      trend: "+0%",
      accent: "green",
    },
    {
      icon: HeartHandshake,
      value: "760",
      label: "Total Parents",
      trend: "+3%",
      accent: "blue",
    },
    {
      icon: ShieldCheck,
      value: "95.2%",
      label: "Attendance Rate",
      trend: "+1.1%",
      accent: "green",
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <Navbar darkMode={darkMode} toggleDark={toggleDarkMode} />

      {/* HERO SECTION (Matching G.S NYAGATARE Royal Blue + Emerald Green Design) */}
      <section
        id="hero"
        ref={heroRef}
        className="relative pt-24 pb-0 overflow-hidden"
        style={{
          background: darkMode
            ? "radial-gradient(circle at 80% 30%, oklch(0.24 0.08 152 / 0.35), transparent 55%), radial-gradient(circle at 15% 20%, oklch(0.25 0.09 258 / 0.4), var(--background))"
            : "radial-gradient(circle at 85% 35%, oklch(0.92 0.06 152 / 0.45), transparent 50%), radial-gradient(circle at 12% 25%, oklch(0.92 0.05 252 / 0.55), #ffffff)",
        }}
      >
        <div className="relative z-10 mx-auto max-w-7xl px-6 pt-8 pb-12">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            {/* Left Content */}
            <div className="lg:col-span-6">
              <div
                className={`inline-flex items-center gap-2 rounded-full border border-secondary/30 bg-secondary/10 px-4 py-1.5 text-xs font-bold text-secondary mb-6 ${
                  heroVisible ? "landing-animate-fade-up" : "opacity-0"
                }`}
              >
                <GraduationCap className="h-4 w-4" />
                G.S NYAGATARE — Smart School Management
              </div>

              <h1
                className={`text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] ${
                  heroVisible ? "landing-animate-fade-up" : "opacity-0"
                }`}
                style={{ animationDelay: "0.1s" }}
              >
                <span className="text-primary block">Predict. Prevent.</span>
                <span className="text-secondary block mt-1">Retain.</span>
              </h1>

              <p
                className={`mt-5 max-w-xl text-base sm:text-lg text-muted-foreground leading-relaxed ${
                  heroVisible ? "landing-animate-fade-up" : "opacity-0"
                }`}
                style={{ animationDelay: "0.2s" }}
              >
                Enhancing Parental Involvement through a Web and SMS-Based Early Warning System for Student Absenteeism and Poor Academic Performance at{" "}
                <strong className="text-foreground">G.S NYAGATARE</strong>.
              </p>

              <div
                className={`mt-8 flex flex-wrap items-center gap-4 ${
                  heroVisible ? "landing-animate-fade-up" : "opacity-0"
                }`}
                style={{ animationDelay: "0.3s" }}
              >
                {user ? (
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
                  onClick={() => {
                    navigate("/about");
                    document.getElementById("about")?.scrollIntoView({ behavior: "smooth" });
                  }}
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

            {/* Right Visual Card framed in School Royal Blue & Emerald Green Curves */}
            <div
              className={`lg:col-span-6 flex justify-center lg:justify-end ${
                heroVisible ? "landing-animate-fade-up" : "opacity-0"
              }`}
              style={{ animationDelay: "0.25s" }}
            >
              <div className="relative w-full max-w-lg">
                {/* Decorative Outer Emerald & Blue Arcs */}
                <div className="absolute -inset-3 rounded-[2.5rem] bg-gradient-to-br from-secondary via-primary to-secondary opacity-90 blur-[1px]" />
                <div className="relative rounded-[2.2rem] bg-card p-6 sm:p-8 shadow-2xl border border-border overflow-hidden">
                  {/* Top Blue Banner Strip like School Entrance */}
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

                  {/* Center Emblem Showcase */}
                  <div className="py-6 flex flex-col items-center text-center">
                    <img
                      src={gsnLogo}
                      alt="G.S NYAGATARE Emblem"
                      className="h-44 w-44 sm:h-52 sm:w-52 object-contain drop-shadow-xl"
                    />
                  </div>

                  {/* Bottom Motto Pill matching Image */}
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

          {/* 4 Hero Stat Cards Row matching Reference */}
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
                        <div className="text-2xl font-extrabold tracking-tight text-foreground leading-none">
                          {st.value}
                        </div>
                        <div className="text-xs font-semibold text-muted-foreground mt-1">{st.label}</div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        isBlue ? "text-primary" : "text-secondary"
                      }`}
                    >
                      ↑ {st.trend}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isBlue ? "bg-primary" : "bg-secondary"}`}
                      style={{ width: st.label === "Attendance Rate" ? "95%" : "72%" }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Blue & Green Curved Wave Divider */}
        <div className="relative mt-4">
          <div className="h-3 w-full bg-secondary/90" />
          <div className="bg-primary text-primary-foreground py-4 px-6 text-center text-xs sm:text-sm font-semibold flex items-center justify-center gap-2">
            <GraduationCap className="h-4 w-4" />
            <span>G.S NYAGATARE &nbsp;|&nbsp; Nyagatare District, Rwanda</span>
          </div>
        </div>
      </section>

      {/* ABOUT US — Comprehensive G.S NYAGATARE School Profile */}
      <section id="about" className="relative py-24 px-6 bg-card/60 border-t border-border/60">
        <div className="mx-auto max-w-7xl space-y-14" ref={aboutRef}>
          {/* Top School Identity & Quick Facts */}
          <div className="grid lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div
                className={`inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-1.5 text-xs font-bold text-primary ${
                  aboutVisible ? "landing-animate-fade-up" : "opacity-0"
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5" /> About Our School
              </div>
              <h2
                className={`text-3xl font-extrabold tracking-tight sm:text-4xl ${
                  aboutVisible ? "landing-animate-fade-up" : "opacity-0"
                }`}
              >
                Groupe Scolaire <span className="text-secondary">Nyagatare (G.S NYAGATARE)</span>
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Located in <strong className="text-foreground">Nyagatare Sector, Nyagatare District, Eastern Province, Rwanda</strong>,{" "}
                <strong className="text-foreground">G.S NYAGATARE</strong> is dedicated to delivering inclusive, high-quality primary and secondary education guided by our motto{" "}
                <span className="font-semibold italic text-secondary">&ldquo;Together for a Better Future&rdquo;</span>{" "}
                and core crest pillars of <strong className="text-foreground">Discipline, Hard Work, and Success</strong>.
              </p>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Through our integrated <strong className="text-foreground">Web and SMS-Based Early Warning System</strong>, teachers, Head Teachers, parents, and guardians collaborate continuously—tracking daily attendance and academic marks so learners receive timely encouragement and support well before end-of-term examinations.
              </p>

              {/* School Key Facts Grid */}
              <div className="grid sm:grid-cols-2 gap-3 pt-2">
                {[
                  { icon: MapPin, label: "Location", value: "Nyagatare Sector, Nyagatare District, Eastern Province" },
                  { icon: BookOpen, label: "Academic Levels", value: "Primary (P1–P6) & Secondary (S1–S6)" },
                  { icon: Phone, label: "School Office & SMS", value: "+250 788 100 100 • Sender ID: GS-NYAGATARE" },
                  { icon: Mail, label: "Official Email", value: "info@gsnyagatare.rw • Code: GSN-NYA" },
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

            {/* Right: Vision, Mission & Values Cards */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-border border-l-4 border-l-primary bg-card p-5 shadow-sm space-y-1.5">
                <div className="flex items-center gap-2 text-primary font-extrabold text-sm">
                  <Brain className="h-4.5 w-4.5" /> Our Vision
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  A supportive school community in Nyagatare District where every child stays enrolled, attends regularly, and achieves their full academic potential through strong school-home partnership.
                </p>
              </div>

              <div className="rounded-2xl border border-border border-l-4 border-l-secondary bg-card p-5 shadow-sm space-y-1.5">
                <div className="flex items-center gap-2 text-secondary font-extrabold text-sm">
                  <MessageSquare className="h-4.5 w-4.5" /> Our Mission
                </div>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  Detect repeated absenteeism and academic decline early via daily digital attendance logs and CAT/Exam tracking, and engage every parent promptly via bilingual Web &amp; SMS alerts.
                </p>
              </div>

              <div className="rounded-2xl border border-border border-l-4 border-l-primary bg-card p-5 shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-primary font-extrabold text-sm">
                  <Award className="h-4.5 w-4.5" /> Core Values &amp; School Culture
                </div>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {["Discipline", "Hard Work", "Academic Excellence", "Parental Partnership", "Early Intervention", "Inclusivity"].map((val) => (
                    <span key={val} className="inline-flex items-center gap-1 rounded-full bg-secondary/10 px-3 py-1 text-[11px] font-bold text-secondary">
                      <CheckCircle2 className="h-3 w-3" /> {val}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Academic Sections & Programs */}
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 border-b border-border pb-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-secondary">Academic Programs</span>
                <h3 className="text-xl sm:text-2xl font-extrabold text-foreground">
                  Academic Sections &amp; Class Structure
                </h3>
              </div>
              <span className="text-xs text-muted-foreground">Supervised by Subject Teachers &amp; Head Teacher</span>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {[
                {
                  badge: "Code: PRI • Primary 1 – Primary 6",
                  title: "Primary Section",
                  desc: "Foundational numeracy, literacy, science discovery, and daily morning roll call to build consistent school attendance habits early.",
                  subjects: ["Mathematics Foundations", "English & Kinyarwanda", "Social & Science Studies"],
                  border: "border-t-4 border-t-secondary",
                },
                {
                  badge: "Code: SCI • Senior 1 – Senior 6",
                  title: "Mathematics & Sciences",
                  desc: "Structured continuous assessment (CAT) and examination tracking across STEM subjects with tailored academic guidance.",
                  subjects: ["Mathematics (MAT-101)", "Physics & Chemistry", "Biology & ICT"],
                  border: "border-t-4 border-t-primary",
                },
                {
                  badge: "Code: HUM • Senior 1 – Senior 6",
                  title: "Languages & Humanities",
                  desc: "Communication skills, bilingual proficiency, civic values, and entrepreneurship supported by regular parent feedback.",
                  subjects: ["English & Communication (ENG-101)", "Kinyarwanda & Literature", "History, Geography & Entrepreneurship"],
                  border: "border-t-4 border-t-secondary",
                },
              ].map((sec) => (
                <div key={sec.title} className={`rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3 ${sec.border}`}>
                  <span className="inline-block rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {sec.badge}
                  </span>
                  <h4 className="text-base font-extrabold text-foreground">{sec.title}</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">{sec.desc}</p>
                  <ul className="space-y-1 pt-1 border-t border-border/60 text-xs text-foreground font-medium">
                    {sec.subjects.map((sub) => (
                      <li key={sub} className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-secondary shrink-0" />
                        <span>{sub}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Early Warning & Parental Involvement Workflow */}
          <div className="rounded-3xl border border-border bg-background p-6 sm:p-8 shadow-sm space-y-6">
            <div className="text-center max-w-2xl mx-auto">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">How G.S NYAGATARE Supports Learners</span>
              <h3 className="text-xl sm:text-2xl font-extrabold text-foreground mt-1">
                From Classroom Monitoring to Family Collaboration
              </h3>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: "01",
                  icon: Calendar,
                  title: "Daily Roll Call",
                  desc: "Teachers record Present, Absent, Late, or Excused status every school day.",
                },
                {
                  step: "02",
                  icon: Award,
                  title: "CAT & Exam Tracking",
                  desc: "Continuous assessment and exam totals highlight academic dips before term end.",
                },
                {
                  step: "03",
                  icon: Shield,
                  title: "Teacher Warning Review",
                  desc: "Low, Medium, and High alerts are reviewed by teachers & Head Teacher first.",
                },
                {
                  step: "04",
                  icon: HeartHandshake,
                  title: "Parent SMS & Follow-Up",
                  desc: "Guardians receive bilingual SMS updates and collaborate on tutoring or meetings.",
                },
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
                    <h4 className="text-sm font-bold text-foreground">{w.title}</h4>
                    <p className="text-xs text-muted-foreground leading-relaxed">{w.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* CONTACT US */}
      <section id="contact" className="relative py-20 px-6 bg-muted/40">
        <div className="relative z-10 mx-auto max-w-5xl" ref={contactRef}>
          <div className={`text-center mb-12 ${contactVisible ? "landing-animate-fade-up" : "opacity-0"}`}>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-xs font-bold text-primary mb-3">
              <Mail className="h-3.5 w-3.5" /> Contact Us
            </div>
            <h2 className="text-3xl font-extrabold tracking-tight">
              Get in <span className="text-secondary">Touch</span>
            </h2>
          </div>

          <div className="max-w-lg mx-auto">
            <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
              <div className="flex items-center gap-4 mb-6">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-background p-1.5 ring-2 ring-secondary/30 shadow-sm">
                  <img src={gsnLogo} alt="G.S NYAGATARE" className="h-full w-full object-contain" />
                </div>
                <div>
                  <div className="font-bold text-lg">G.S NYAGATARE</div>
                  <div className="text-sm text-secondary font-semibold">Together for a Better Future</div>
                </div>
              </div>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-primary" />
                  <a href="mailto:info@gsnyagatare.rw" className="text-muted-foreground hover:text-primary">info@gsnyagatare.rw</a>
                </li>
                <li className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-secondary" />
                  <a href="tel:+250788000100" className="text-muted-foreground hover:text-primary">+250 788 000 100</a>
                </li>
                <li className="flex items-center gap-3">
                  <MapPin className="h-4 w-4 text-primary" />
                  <span className="text-muted-foreground">Nyagatare District, Eastern Province, Rwanda</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-primary text-primary-foreground py-8 px-6">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={gsnLogo} alt="G.S NYAGATARE" className="h-9 w-9 rounded-lg bg-white p-0.5 object-contain shadow" />
            <div>
              <div className="text-sm font-bold">G.S NYAGATARE</div>
              <div className="text-xs opacity-85">Together for a Better Future • Nyagatare District</div>
            </div>
          </div>
          <p className="text-xs opacity-90 text-center sm:text-right">
            &copy; {new Date().getFullYear()} Groupe Scolaire Nyagatare (G.S NYAGATARE). All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
