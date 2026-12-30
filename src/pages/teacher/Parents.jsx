import { useEffect, useState, useMemo, useCallback } from "react";
import {
  HeartHandshake,
  MessageCircle,
  Phone,
  Mail,
  Search,
  Send,
  Calendar,
  Loader2,
  X,
  CheckCircle2,
  Lock,
  Wifi,
  WifiOff,
  Download,
  Filter,
  Eye,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { parentAPI } from "@/lib/api";
import ContactImport from "@/components/shared/ContactImport";
import { useStudentStore } from "@/stores/studentStore";
import { useModuleStore } from "@/stores/moduleStore";
import { useAuthStore } from "@/stores/authStore";
import { socket } from "@/lib/socket";
import { attendanceOf, marksOf, percent } from "@/lib/results";

const PARENTS_CACHE_TTL_MS = 60 * 1000;

function readParentsCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed?.ts &&
      Date.now() - parsed.ts < PARENTS_CACHE_TTL_MS &&
      Array.isArray(parsed.parents)
    ) {
      return parsed.parents;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeParentsCache(key, parents) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), parents }));
  } catch {
    // ignore storage errors
  }
}

function clearParentsCache(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function ParentsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading parent communication">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-border bg-card p-4 space-y-2.5">
            <div className="h-3 w-28 rounded bg-muted" />
            <div className="h-7 w-16 rounded bg-muted" />
            <div className="h-2.5 w-32 rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row gap-3 justify-between">
        <div className="h-9 w-full sm:w-80 rounded-md bg-muted" />
        <div className="flex gap-2">
          <div className="h-9 w-40 rounded-md bg-muted" />
          <div className="h-9 w-36 rounded-md bg-muted" />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((card) => (
          <div key={card} className="rounded-xl border border-border bg-card p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-muted" />
                <div className="space-y-1.5">
                  <div className="h-4 w-40 rounded bg-muted" />
                  <div className="h-3 w-52 rounded bg-muted" />
                </div>
              </div>
              <div className="h-5 w-20 rounded-full bg-muted" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-64 rounded bg-muted" />
              <div className="h-3 w-48 rounded bg-muted" />
            </div>
            <div className="h-24 rounded-lg bg-muted/60" />
            <div className="flex gap-2">
              <div className="h-8 w-28 rounded-md bg-muted" />
              <div className="h-8 w-36 rounded-md bg-muted" />
              <div className="h-8 w-32 rounded-md bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function getParentChannels(parent, student) {
  const phones = Array.from(
    new Set(
      [
        ...(Array.isArray(parent.phones) ? parent.phones : []),
        parent.fatherPhone,
        parent.motherPhone,
        parent.phone,
        student?.fatherPhone,
        student?.motherPhone,
        student?.parentPhone,
      ]
        .flatMap((v) => String(v || "").split("/"))
        .map((v) => v.trim())
        .filter(Boolean)
    )
  );
  const emails = Array.from(
    new Set(
      [
        ...(Array.isArray(parent.emails) ? parent.emails : []),
        parent.fatherEmail,
        parent.motherEmail,
        parent.email,
        student?.fatherEmail,
        student?.motherEmail,
        student?.parentEmail,
      ]
        .flatMap((v) => String(v || "").split(","))
        .map((v) => v.trim())
        .filter((v) => v.includes("@"))
    )
  );
  return { phones, emails };
}

export default function TeacherParents() {
  const user = useAuthStore((s) => s.user);
  const uid = user?.id || "anon";
  const cacheKey = `GSN_parents_cache_${uid}`;

  const {
    students,
    loading: studentsLoading,
    fetchStudents,
    intervene,
  } = useStudentStore();

  const {
    modules,
    loading: modulesLoading,
    fetchModules,
  } = useModuleStore();

  const [parents, setParents] = useState(() => readParentsCache(cacheKey) || []);
  const [loadingParents, setLoadingParents] = useState(() => !readParentsCache(cacheKey));
  const [socketConnected, setSocketConnected] = useState(() => Boolean(socket.connected));

  // Filters
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modals & submission states
  const [alertTarget, setAlertTarget] = useState(null);
  const [alertForm, setAlertForm] = useState({ subject: "", message: "", messageRw: "" });
  const [sendingAlert, setSendingAlert] = useState(false);

  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const [contactModal, setContactModal] = useState(null);
  const [contactForm, setContactForm] = useState({
    type: "Parent Phone Call",
    note: "",
  });
  const [savingContact, setSavingContact] = useState(false);

  const loadParents = useCallback(
    async ({ silent = false, bustCache = false } = {}) => {
      if (bustCache) clearParentsCache(cacheKey);
      const cached = !bustCache ? readParentsCache(cacheKey) : null;
      if (cached) {
        setParents(cached);
        setLoadingParents(false);
        if (!silent) return;
      }

      if (!silent && !cached) setLoadingParents(true);

      try {
        const res = await parentAPI.getAll();
        if (res?.success && Array.isArray(res.parents)) {
          setParents(res.parents);
          writeParentsCache(cacheKey, res.parents);
        }
      } catch (err) {
        if (!cached) {
          toast.error(err?.message || "Failed to load parents & guardians.");
        }
      } finally {
        setLoadingParents(false);
      }
    },
    [cacheKey]
  );

  const syncAll = useCallback(
    ({ silent = true, bustCache = true } = {}) => {
      loadParents({ silent, bustCache });
      fetchStudents({ silent, bustCache });
      fetchModules({ silent, bustCache });
    },
    [loadParents, fetchStudents, fetchModules]
  );

  useEffect(() => {
    loadParents();
    fetchStudents();
    fetchModules();
  }, [loadParents, fetchStudents, fetchModules]);

  useEffect(() => {
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    const onDbChange = (e) => {
      const type = e?.detail?.type;
      if (
        type === "parent_change" ||
        type === "student_change" ||
        type === "module_change"
      ) {
        syncAll({ silent: true, bustCache: true });
      }
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [syncAll]);

  const studentById = useMemo(() => {
    const map = new Map();
    students.forEach((s) => map.set(s.id, s));
    return map;
  }, [students]);

  const filteredParents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parents.filter((p) => {
      const stu = studentById.get(p.studentId);
      const { phones, emails } = getParentChannels(p, stu);

      const matchesSearch =
        !q ||
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.fatherName || "").toLowerCase().includes(q) ||
        String(p.motherName || "").toLowerCase().includes(q) ||
        String(p.studentName || "").toLowerCase().includes(q) ||
        String(stu?.regNo || "").toLowerCase().includes(q) ||
        phones.some((ph) => ph.toLowerCase().includes(q)) ||
        emails.some((em) => em.toLowerCase().includes(q));

      const matchesClass =
        classFilter === "all" ||
        (stu &&
          (stu.moduleId === classFilter ||
            (Array.isArray(stu.enrolledModuleIds) &&
              stu.enrolledModuleIds.includes(classFilter))));

      const matchesStatus =
        statusFilter === "all" ||
        String(p.engagementStatus || "Active").toLowerCase() ===
          statusFilter.toLowerCase();

      return matchesSearch && matchesClass && matchesStatus;
    });
  }, [parents, studentById, search, classFilter, statusFilter]);

  const kpis = useMemo(() => {
    const total = parents.length;
    const responsive = parents.filter(
      (p) => String(p.engagementStatus || "").toLowerCase() === "responsive"
    ).length;
    const totalSms = parents.reduce((sum, p) => sum + Number(p.smsSentCount || 0), 0);
    const awaitingReply = parents.filter((p) => {
      const latest = Array.isArray(p.feedback) ? p.feedback[0] : null;
      return latest && !latest.isTeacherReply;
    }).length;
    return { total, responsive, totalSms, awaitingReply };
  }, [parents]);

  const openAlertComposer = (p) => {
    const stu = studentById.get(p.studentId);
    const attendance = stu ? attendanceOf(stu) : null;
    const marks = stu ? marksOf(stu) : null;
    setAlertTarget(p);
    setAlertForm({
      subject: `Student Progress & Attendance Update — ${p.studentName}`,
      messageRw: `G.S NYAGATARE: Umwana wanyu ${p.studentName}: ubwitabire ${percent(attendance, "ntiburandikwa")}, amanota ${percent(marks, "ntarandikwa")}. Turabasaba kuvugana n'umwarimu cyangwa ishuri.`,
      message: `G.S NYAGATARE: Your child ${p.studentName}: attendance ${percent(attendance, "not recorded yet")}, marks ${percent(marks, "not recorded yet")}. Please contact the teacher or the school.`,
    });
  };

  const handleSendAlert = async (e) => {
    e.preventDefault();
    if (!alertTarget || !alertForm.message.trim() || !alertForm.messageRw.trim()) return;
    setSendingAlert(true);
    try {
      const res = await parentAPI.sendSms(alertTarget.id, {
        subject: alertForm.subject.trim() || undefined,
        message: alertForm.message.trim(),
        messageRw: alertForm.messageRw.trim(),
      });
      if (res?.success) {
        toast.success(res.message);
        setAlertTarget(null);
        setAlertForm({ subject: "", message: "", messageRw: "" });
        syncAll({ silent: true, bustCache: true });
      } else {
        toast.error(res?.message || "Failed to dispatch parent alert.");
      }
    } catch (err) {
      toast.error(err?.message || "Alert dispatch failed.");
    } finally {
      setSendingAlert(false);
    }
  };

  const handleSubmitReply = async (e) => {
    e.preventDefault();
    if (!replyTarget || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await parentAPI.replyToFeedback(replyTarget.id, replyText.trim());
      if (res?.success) {
        toast.success(res.message || `Response sent to ${replyTarget.name}.`);
        setReplyTarget(null);
        setReplyText("");
        syncAll({ silent: true, bustCache: true });
      } else {
        toast.error(res?.message || "Failed to post reply.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to post reply.");
    } finally {
      setSendingReply(false);
    }
  };

  const handleLogContact = async (e) => {
    e.preventDefault();
    if (!contactModal || !contactForm.note.trim()) return;
    setSavingContact(true);
    try {
      const res = await intervene(
        contactModal.studentId,
        contactForm.type,
        contactForm.note.trim()
      );
      if (res?.success) {
        toast.success(`${contactForm.type} recorded for ${contactModal.studentName}!`);
        setContactModal(null);
        setContactForm({ type: "Parent Phone Call", note: "" });
        syncAll({ silent: true, bustCache: true });
      } else {
        toast.error(res?.error || "Failed to log parent contact.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to log parent contact.");
    } finally {
      setSavingContact(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredParents.length === 0) {
      toast.error("No parent records match your filters.");
      return;
    }
    const headers = [
      "Parent / Guardians",
      "Relationship",
      "Student Name",
      "Student Class",
      "Father Name",
      "Father Phone",
      "Father Email",
      "Mother Name",
      "Mother Phone",
      "Mother Email",
      "All Phones",
      "All Emails",
      "Engagement Status",
      "SMS Count",
      "Last Contacted",
    ];
    const escapeCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = filteredParents.map((p) => {
      const stu = studentById.get(p.studentId);
      const { phones, emails } = getParentChannels(p, stu);
      return [
        p.name,
        p.relationship || "",
        p.studentName,
        stu?.courseCode ? `${stu.courseCode} (${stu.level || ""})` : stu?.level || "",
        p.fatherName || stu?.fatherName || "",
        p.fatherPhone || stu?.fatherPhone || "",
        p.fatherEmail || stu?.fatherEmail || "",
        p.motherName || stu?.motherName || "",
        p.motherPhone || stu?.motherPhone || "",
        p.motherEmail || stu?.motherEmail || "",
        phones.join(" / "),
        emails.join("; "),
        p.engagementStatus || "Active",
        p.smsSentCount ?? 0,
        p.lastContacted || "",
      ]
        .map(escapeCell)
        .join(",");
    });
    const csv = [headers.map(escapeCell).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "parent-communication-directory.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredParents.length} parent records to CSV.`);
  };

  const isInitialLoading =
    (loadingParents || studentsLoading || modulesLoading) && parents.length === 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Parent &amp; Guardian Communication
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                socketConnected
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
              }`}
              title={socketConnected ? "Socket.io connected" : "Socket.io disconnected"}
            >
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? "Live Sync" : "Offline"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Contact father &amp; mother SMS/email channels, respond to parent messages, and log calls or meetings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredParents.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-primary shrink-0" />
        <span>
          <strong className="text-foreground">Scoped Access:</strong> Only parents and guardians linked to learners in your assigned classes are visible here. Alerts dispatch to both father and mother phone/email contacts when configured.
        </span>
      </div>

      {isInitialLoading ? (
        <ParentsSkeleton />
      ) : (
        <>
          {/* Live KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Linked Families
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-foreground">
                {kpis.total}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Across your assigned classes
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Responsive Engagement
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                {kpis.responsive}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Active two-way parent dialogue
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Alerts Dispatched
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-primary">
                {kpis.totalSms}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Recorded SMS &amp; email notices
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Awaiting Teacher Reply
              </div>
              <div className="mt-1.5 text-2xl font-extrabold text-amber-600 dark:text-amber-400">
                {kpis.awaitingReply}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Latest note from parent/guardian
              </div>
            </div>
          </div>

          <ContactImport students={students} />

          {/* Search & Filters */}
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search parent, father/mother phone or email, or student..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-8 text-xs text-foreground focus:border-primary focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <select
                  aria-label="Filter by class"
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="all">All Classes ({modules.length})</option>
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} &mdash; {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <select
                aria-label="Filter by engagement status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All Engagement Statuses</option>
                <option value="Responsive">Responsive</option>
                <option value="Active">Active</option>
                <option value="Registered">Registered</option>
              </select>
            </div>
          </div>

          {filteredParents.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
              {parents.length === 0
                ? "No parents/guardians found for your assigned students."
                : "No parents matched your search or filter criteria."}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredParents.map((p) => {
                const stu = studentById.get(p.studentId);
                const { phones, emails } = getParentChannels(p, stu);

                return (
                  <div
                    key={p.id}
                    className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <HeartHandshake className="h-5 w-5" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-foreground">{p.name}</h3>
                            <p className="text-[11px] text-muted-foreground">
                              {p.relationship || "Guardian"} of{" "}
                              <Link
                                to={`/teacher/student-performance/${p.studentId}`}
                                className="font-bold text-foreground hover:text-primary hover:underline"
                              >
                                {p.studentName}
                              </Link>
                              {stu?.courseCode ? ` • ${stu.courseCode}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {stu && stu.riskLevel !== "Low" && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                stu.riskLevel === "High"
                                  ? "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]"
                                  : "bg-[color:var(--risk-medium)]/15 text-[color:var(--risk-medium)]"
                              }`}
                            >
                              {stu.riskLevel} Risk
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />{" "}
                            {p.engagementStatus || "Active"}
                          </span>
                        </div>
                      </div>

                      {/* Dual-Parent Phone & Email Channels */}
                      <div className="rounded-lg border border-border/70 bg-muted/20 p-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                            <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                            {phones.length > 0 ? phones.join(" / ") : "No phone number"}
                          </span>
                          {emails.length > 0 && (
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <Mail className="h-3.5 w-3.5 text-secondary shrink-0" />
                              {emails.join(", ")}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span>{p.smsSentCount || 0} SMS sent</span>
                          <span>&bull;</span>
                          <span>Last contact: {p.lastContacted || "Never"}</span>
                          {p.address && (
                            <>
                              <span>&bull;</span>
                              <span>{p.address}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Parent Feedback & Teacher Replies Thread */}
                      <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2 max-h-40 overflow-y-auto">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                          Parent Messages &amp; Teacher Replies
                        </span>
                        {Array.isArray(p.feedback) && p.feedback.length > 0 ? (
                          p.feedback.map((fb) => (
                            <div
                              key={fb.id}
                              className={`rounded-md p-2 text-xs ${
                                fb.isTeacherReply
                                  ? "bg-primary/10 border border-primary/20 ml-4"
                                  : "bg-background border border-border"
                              }`}
                            >
                              <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground mb-0.5">
                                <span>
                                  {fb.author ||
                                    (fb.isTeacherReply ? "Teacher Reply" : "Parent Feedback")}
                                </span>
                                <span>{fb.date}</span>
                              </div>
                              <p className="text-foreground">{fb.message}</p>
                            </div>
                          ))
                        ) : (
                          <p className="text-[11px] text-muted-foreground italic">
                            No parent messages recorded yet.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openAlertComposer(p)}
                        className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                      >
                        <Send className="h-3 w-3" /> Send SMS &amp; Email
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTarget(p);
                          setReplyText("");
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-[11px] font-semibold text-foreground hover:bg-muted cursor-pointer"
                      >
                        <MessageCircle className="h-3 w-3 text-emerald-600" /> Respond
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContactModal(p);
                          setContactForm({ type: "Parent Phone Call", note: "" });
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-[11px] font-semibold text-foreground hover:bg-muted cursor-pointer"
                      >
                        <Calendar className="h-3 w-3 text-blue-600" /> Log Meeting / Call
                      </button>
                      <Link
                        to={`/teacher/student-performance/${p.studentId}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-[11px] font-semibold text-muted-foreground hover:text-primary ml-auto"
                        title="View Student Profile"
                      >
                        <Eye className="h-3.5 w-3.5" /> Student
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Compose SMS & Email Modal */}
      {alertTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Send SMS &amp; Email to {alertTarget.name}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Dispatches across all linked father/mother channels for {alertTarget.studentName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAlertTarget(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSendAlert} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Subject (for Email &amp; Audit Log)
                </label>
                <input
                  type="text"
                  required
                  value={alertForm.subject}
                  onChange={(e) =>
                    setAlertForm({ ...alertForm, subject: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="alert-rw" className="text-xs font-semibold text-muted-foreground">
                  Message in Kinyarwanda *
                </label>
                <textarea
                  id="alert-rw"
                  rows={4}
                  required
                  value={alertForm.messageRw}
                  onChange={(e) => setAlertForm({ ...alertForm, messageRw: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="alert-en" className="text-xs font-semibold text-muted-foreground">
                  Message in English *
                </label>
                <textarea
                  id="alert-en"
                  rows={4}
                  required
                  value={alertForm.message}
                  onChange={(e) =>
                    setAlertForm({ ...alertForm, message: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={sendingAlert}
                  onClick={() => setAlertTarget(null)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingAlert}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60 cursor-pointer"
                >
                  {sendingAlert && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {sendingAlert ? "Dispatching..." : "Dispatch SMS & Email"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reply Modal */}
      {replyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                Respond to {replyTarget.name}
              </h2>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitReply} className="space-y-3">
              <textarea
                rows={4}
                required
                placeholder="Write guidance or confirmation message back to parent..."
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={sendingReply}
                  onClick={() => setReplyTarget(null)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingReply}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {sendingReply && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {sendingReply ? "Sending..." : "Send Response"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Meeting / Phone Call Modal */}
      {contactModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  Record Parent Meeting / Call ({contactModal.name})
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Saves follow-up log &amp; notifies parent channels.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContactModal(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLogContact} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Activity Type
                </label>
                <select
                  value={contactForm.type}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, type: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="Parent Phone Call">Parent Phone Call</option>
                  <option value="Parent-Teacher Meeting">
                    Parent-Teacher Meeting
                  </option>
                  <option value="Home Follow-Up Consultation">
                    Home Follow-Up Consultation
                  </option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">
                  Discussion Summary &amp; Agreed Action *
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Summarize phone call or meeting outcome and student support plan..."
                  value={contactForm.note}
                  onChange={(e) =>
                    setContactForm({ ...contactForm, note: e.target.value })
                  }
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingContact}
                  onClick={() => setContactModal(null)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingContact}
                  className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60 cursor-pointer"
                >
                  {savingContact && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {savingContact ? "Saving..." : "Save Record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
