import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, LogOut, Send } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import gsnLogo from "@/public/gsnLogo.png";
import DarkModeToggle from "@/components/shared/DarkModeToggle";
import { parentPortalAPI } from "@/lib/api";
import { useAuthStore } from "@/stores/authStore";

const TEXT = {
  EN: {
    title: "Parent portal",
    signOut: "Sign out",
    children: "My children",
    noChildren: "No learner is linked to your account yet. Please contact the school office.",
    attendance: "Attendance",
    marks: "Average marks",
    missed: "Days absent",
    none: "Not recorded",
    support: "Needs support: please contact the class teacher.",
    details: "Details",
    subjects: "Results by subject",
    terms: "Results by term",
    term: "Term",
    subject: "Subject",
    recent: "Recent attendance",
    assessments: "Tests and exams",
    empty: "Nothing recorded yet.",
    contact: "Write to the school",
    child: "Child",
    type: "Message type",
    absence: "Explain an absence",
    meeting: "Ask for a meeting",
    general: "Other message",
    absenceDate: "Date of absence",
    message: "Your message",
    send: "Send",
    sent: "Message sent to the school.",
    messages: "Messages",
    school: "School",
    you: "You",
    notifications: "Alerts from the school",
    announcements: "Announcements",
    preferences: "SMS settings",
    consent: "I agree to receive SMS from the school",
    saved: "Settings saved.",
    present: "Present",
    absent: "Absent",
    late: "Late",
    excused: "Excused",
  },
  RW: {
    title: "Urubuga rw'ababyeyi",
    signOut: "Sohoka",
    children: "Abana banjye",
    noChildren: "Nta munyeshuri urahuzwa na konti yawe. Vugana n'ubuyobozi bw'ishuri.",
    attendance: "Ubwitabire",
    marks: "Impuzandengo y'amanota",
    missed: "Iminsi yasibye",
    none: "Ntibyanditswe",
    support: "Akeneye ubufasha: vugana n'umwarimu.",
    details: "Ibisobanuro",
    subjects: "Amanota kuri buri somo",
    terms: "Amanota kuri buri gihembwe",
    term: "Igihembwe",
    subject: "Isomo",
    recent: "Ubwitabire bwa vuba",
    assessments: "Amasuzuma n'ibizamini",
    empty: "Nta kirandikwa.",
    contact: "Andikira ishuri",
    child: "Umwana",
    type: "Ubwoko bw'ubutumwa",
    absence: "Gusobanura impamvu yasibye",
    meeting: "Gusaba guhura",
    general: "Ubundi butumwa",
    absenceDate: "Itariki yasibyeho",
    message: "Ubutumwa bwawe",
    send: "Ohereza",
    sent: "Ubutumwa bwoherejwe ku ishuri.",
    messages: "Ubutumwa",
    school: "Ishuri",
    you: "Wowe",
    notifications: "Ubutumwa buvuye ku ishuri",
    announcements: "Amatangazo",
    preferences: "Igenamiterere rya SMS",
    consent: "Nemeye kwakira SMS z'ishuri",
    saved: "Byabitswe.",
    present: "Yaje",
    absent: "Yasibye",
    late: "Yakererewe",
    excused: "Yasabye uruhushya",
  },
};

const inputClass = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground";

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <h2 className="mb-3 text-base font-bold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function ChildCard({ child, t }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);

  // `child` is a new object after every refresh, so open details stay current.
  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    parentPortalAPI
      .getChild(child.id)
      .then((res) => active && setDetail(res.child))
      .catch((err) => active && toast.error(err.message));
    return () => {
      active = false;
    };
  }, [open, child]);

  const percent = (value) => (value === null ? t.none : `${value}%`);

  return (
    <div className="rounded-lg border border-border p-4">
      <div className="font-bold text-foreground">{child.name}</div>
      <div className="text-xs text-muted-foreground">
        {child.regNo} • {child.level}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        {[
          [t.attendance, percent(child.attendance)],
          [t.marks, percent(child.avgGrade)],
          [t.missed, child.missedDays],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-bold text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      {child.needsSupport && (
        <p className="mt-3 rounded-md bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
          {t.support}
        </p>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary cursor-pointer"
      >
        {t.details} {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {open && !detail && <Loader2 className="mt-3 h-5 w-5 animate-spin text-primary" />}
      {open && detail && (
        <div className="mt-3 space-y-4 text-sm">
          <div>
            <h3 className="mb-1 font-semibold text-foreground">{t.subjects}</h3>
            <table className="w-full text-left text-xs">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 font-medium">{t.subject}</th>
                  <th className="py-1 font-medium">{t.attendance}</th>
                  <th className="py-1 font-medium">{t.marks}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {detail.subjects.map((s) => (
                  <tr key={s.id}>
                    <td className="py-1.5 pr-2">
                      {s.name}
                      <div className="text-muted-foreground">{s.teacherName}</div>
                    </td>
                    <td className="py-1.5">{percent(s.attendance)}</td>
                    <td className="py-1.5">{percent(s.avgGrade)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {detail.termHistory.length > 0 && (
            <div>
              <h3 className="mb-1 font-semibold text-foreground">{t.terms}</h3>
              <table className="w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 font-medium">{t.term}</th>
                    <th className="py-1 font-medium">{t.attendance}</th>
                    <th className="py-1 font-medium">{t.marks}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {detail.termHistory.map((r) => (
                    <tr key={r.id}>
                      <td className="py-1.5 pr-2">{r.label}</td>
                      <td className="py-1.5">{percent(r.attendance)}</td>
                      <td className="py-1.5">{percent(r.avgGrade)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div>
            <h3 className="mb-1 font-semibold text-foreground">{t.recent}</h3>
            {detail.recentAttendance.length === 0 && <p className="text-xs text-muted-foreground">{t.empty}</p>}
            <ul className="space-y-1 text-xs">
              {detail.recentAttendance.map((a) => (
                <li key={a.id} className="flex justify-between gap-2">
                  <span>
                    {a.date} • {a.subject}
                  </span>
                  <strong>{t[a.status] || a.status}</strong>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-1 font-semibold text-foreground">{t.assessments}</h3>
            {detail.assessments.length === 0 && <p className="text-xs text-muted-foreground">{t.empty}</p>}
            <ul className="space-y-1 text-xs">
              {detail.assessments.map((a) => (
                <li key={a.id} className="flex justify-between gap-2">
                  <span>
                    {a.date} • {a.title}
                  </span>
                  <strong>
                    {a.score}/{a.maxMarks}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

function MessageForm({ children, t, onSent }) {
  const [studentId, setStudentId] = useState(children[0].id);
  const [type, setType] = useState("absence");
  const [absenceDate, setAbsenceDate] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await parentPortalAPI.sendMessage({ studentId, type, message, absenceDate });
      toast.success(t.sent);
      setMessage("");
      setAbsenceDate("");
      onSent();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 text-xs font-semibold text-muted-foreground">
      <label className="block space-y-1">
        <span>{t.child}</span>
        <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className={inputClass}>
          {children.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1">
        <span>{t.type}</span>
        <select value={type} onChange={(e) => setType(e.target.value)} className={inputClass}>
          <option value="absence">{t.absence}</option>
          <option value="meeting">{t.meeting}</option>
          <option value="general">{t.general}</option>
        </select>
      </label>
      {type === "absence" && (
        <label className="block space-y-1">
          <span>{t.absenceDate}</span>
          <input type="date" required value={absenceDate} onChange={(e) => setAbsenceDate(e.target.value)} className={inputClass} />
        </label>
      )}
      <label className="block space-y-1">
        <span>{t.message}</span>
        <textarea required rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} className={inputClass} />
      </label>
      <button
        type="submit"
        disabled={sending}
        className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm text-primary-foreground cursor-pointer disabled:opacity-50"
      >
        <Send className="h-4 w-4" /> {t.send}
      </button>
    </form>
  );
}

export default function ParentPortal() {
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await parentPortalAPI.getOverview());
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("GSN_db_change", load);
    return () => window.removeEventListener("GSN_db_change", load);
  }, [load]);

  const language = data?.parent.preferredLanguage === "EN" ? "EN" : "RW";
  const t = TEXT[language];

  const savePreferences = async (changes) => {
    try {
      await parentPortalAPI.updatePreferences(changes);
      await load();
      toast.success(TEXT[changes.preferredLanguage || language].saved);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const signOut = () => {
    logout();
    navigate("/login", { replace: true, state: { loggedOut: true } });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <img src={gsnLogo} alt="G.S Nyagatare" className="h-10 w-10 object-contain" />
          <div className="mr-auto">
            <div className="text-sm font-extrabold text-primary">G.S NYAGATARE</div>
            <h1 className="text-xs text-muted-foreground">{t.title}</h1>
          </div>
          {data && (
            <select
              aria-label="Language / Ururimi"
              value={language}
              onChange={(e) => savePreferences({ preferredLanguage: e.target.value })}
              className="rounded-md border border-border bg-background px-2 py-1.5 text-xs"
            >
              <option value="RW">Kinyarwanda</option>
              <option value="EN">English</option>
            </select>
          )}
          <DarkModeToggle />
          <button type="button" onClick={signOut} className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer">
            <LogOut className="h-4 w-4" /> {t.signOut}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
        {error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        {!data && !error && <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />}
        {data && (
          <>
            <Section title={t.children}>
              {data.children.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.noChildren}</p>
              ) : (
                <div className="grid items-start gap-3 md:grid-cols-2">
                  {data.children.map((child) => (
                    <ChildCard key={child.id} child={child} t={t} />
                  ))}
                </div>
              )}
            </Section>

            <div className="grid items-start gap-4 md:grid-cols-2">
              {data.children.length > 0 && (
                <Section title={t.contact}>
                  <MessageForm children={data.children} t={t} onSent={load} />
                </Section>
              )}
              <Section title={t.messages}>
                {data.messages.length === 0 && <p className="text-sm text-muted-foreground">{t.empty}</p>}
                <ul className="space-y-2">
                  {data.messages.map((m) => (
                    <li key={m.id} className="rounded-md border border-border p-3 text-sm">
                      <div className="text-xs text-muted-foreground">
                        {m.isTeacherReply ? `${t.school} (${m.author})` : t.you} • {m.date}
                      </div>
                      {m.message}
                    </li>
                  ))}
                </ul>
              </Section>
              <Section title={t.notifications}>
                {data.notifications.length === 0 && <p className="text-sm text-muted-foreground">{t.empty}</p>}
                <ul className="space-y-2">
                  {data.notifications.map((n) => (
                    <li key={n.id} className="rounded-md border border-border p-3 text-sm">
                      <div className="text-xs text-muted-foreground">
                        {n.channel} • {n.createdAt.slice(0, 10)}
                      </div>
                      {n.message}
                    </li>
                  ))}
                </ul>
              </Section>
              <Section title={t.announcements}>
                {data.announcements.length === 0 && <p className="text-sm text-muted-foreground">{t.empty}</p>}
                <ul className="space-y-2">
                  {data.announcements.map((a) => (
                    <li key={a.id} className="rounded-md border border-border p-3 text-sm">
                      <strong>{a.title}</strong>
                      <p>{a.message}</p>
                    </li>
                  ))}
                </ul>
              </Section>
              <Section title={t.preferences}>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={data.parent.smsConsent}
                    onChange={(e) => savePreferences({ smsConsent: e.target.checked })}
                  />
                  {t.consent} ({data.parent.phone})
                </label>
              </Section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
