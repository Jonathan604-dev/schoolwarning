import { useEffect, useState } from "react";
import {
  HeartHandshake,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  Trash2,
  Edit,
  X,
  CheckCircle2,
  Loader2,
  MessageCircle,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import { parentAPI, studentAPI } from "@/lib/api";
import ContactImport from "@/components/shared/ContactImport";

export default function Parents() {
  const [parents, setParents] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingParent, setEditingParent] = useState(null);
  const [feedbackModalParent, setFeedbackModalParent] = useState(null);
  const [feedbackText, setFeedbackText] = useState("");
  const [newLogin, setNewLogin] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    relationship: "Mother",
    residence: "Nyagatare Sector",
    preferredLanguage: "",
    studentId: "",
    smsConsent: true,
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const [parRes, stuRes] = await Promise.all([
        parentAPI.getAll(search),
        studentAPI.getAll(),
      ]);
      if (parRes?.success) setParents(parRes.parents || []);
      if (stuRes?.success) setStudents(stuRes.students || []);
    } catch (err) {
      toast.error("Failed to load parents registry: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const onChange = () => loadData();
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, [search]);

  const openCreate = () => {
    setEditingParent(null);
    setFormData({
      name: "",
      phone: "",
      email: "",
      relationship: "Mother",
      residence: "Nyagatare Sector",
      preferredLanguage: "",
      studentId: "",
      smsConsent: true,
    });
    setIsModalOpen(true);
  };

  const openEdit = (p) => {
    setEditingParent(p);
    setFormData({
      name: p.name || "",
      phone: p.phone || "",
      email: p.email || "",
      relationship: p.relationship || "Parent",
      residence: p.residence || "Nyagatare Sector",
      preferredLanguage: p.preferredLanguage || "",
      studentId: p.studentId || "",
      smsConsent: p.smsConsent !== false,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.phone) {
      toast.error("Parent/Guardian name and phone number are required.");
      return;
    }
    setSaving(true);
    try {
      const selectedStudent = students.find((s) => s.id === formData.studentId);
      const payload = {
        ...formData,
        studentName: selectedStudent?.name || "Unlinked",
      };
      const res = editingParent
        ? await parentAPI.update(editingParent.id, payload)
        : await parentAPI.create(payload);

      if (res?.success) {
        toast.success(editingParent ? "Parent/Guardian record updated!" : "Parent/Guardian registered and linked!");
        setIsModalOpen(false);
        loadData();
      } else {
        toast.error(res?.message || "Save failed.");
      }
    } catch (err) {
      toast.error("Operation failed: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`Delete ${p.name}${p.studentName ? ` (parent of ${p.studentName})` : ""}? Their login is removed too.`)) return;
    try {
      const res = await parentAPI.delete(p.id);
      if (res?.success) {
        toast.success(`Removed ${p.name} from parent registry.`);
        loadData();
      }
    } catch (err) {
      toast.error("Delete failed: " + err.message);
    }
  };

  const handleCreateLogin = async (p) => {
    if (!window.confirm(`Create a portal login for ${p.name}? If they already have one, their password will be reset.`)) return;
    try {
      const res = await parentAPI.createAccount(p.id);
      setNewLogin({ name: p.name, login: res.login, password: res.temporaryPassword });
    } catch (err) {
      toast.error("Could not create login: " + err.message);
    }
  };

  const handleSendSms = async (p) => {
    try {
      const res = await parentAPI.sendSms(p.id, {
        message: `G.S NYAGATARE Early Warning Update for ${p.studentName}. Please review attendance/marks or contact school.`,
      });
      if (res?.success) {
        toast.success(res.message);
        loadData();
      }
    } catch (err) {
      toast.error("SMS dispatch failed: " + err.message);
    }
  };

  const handleSaveFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackModalParent || !feedbackText.trim()) return;
    try {
      const res = await parentAPI.addFeedback(feedbackModalParent.id, feedbackText.trim());
      if (res?.success) {
        toast.success("Parent explanation/feedback logged!");
        setFeedbackModalParent(null);
        setFeedbackText("");
        loadData();
      }
    } catch (err) {
      toast.error("Failed to record parent response: " + err.message);
    }
  };

  const totalSms = parents.reduce((sum, p) => sum + Number(p.smsSentCount || 0), 0);
  const responsiveCount = parents.filter((p) => p.engagementStatus === "Responsive").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Parents & Guardians Directory</h1>
          <p className="text-sm text-muted-foreground">
            Register parents/guardians, link learners, dispatch SMS alerts, and monitor parental engagement & responses.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-sm"
        >
          <Plus className="h-4 w-4" /> Register Parent / Guardian
        </button>
      </div>

      <ContactImport students={students} onDone={loadData} />

      {/* Parent Engagement Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">Registered Parents</span>
            <span className="text-xl font-bold text-foreground">{parents.length}</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">SMS Alerts Sent</span>
            <span className="text-xl font-bold text-foreground">{totalSms}</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">Responsive Engagement</span>
            <span className="text-xl font-bold text-foreground">
              {parents.length ? Math.round((responsiveCount / parents.length) * 100) : 0}% ({responsiveCount}/{parents.length})
            </span>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by parent name, phone number, or linked student..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-4 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-muted/30">
              <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 font-semibold">Parent / Guardian</th>
                <th className="px-4 py-3 font-semibold">Contact & Residence</th>
                <th className="px-4 py-3 font-semibold">Linked Student</th>
                <th className="px-4 py-3 font-semibold">Engagement & Explanations</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {loading ? (
                <tr>
                  <td colSpan="5" className="py-10 text-center text-muted-foreground text-xs">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" /> Loading parent records...
                  </td>
                </tr>
              ) : parents.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-10 text-center text-muted-foreground text-xs">
                    No parents or guardians registered yet.
                  </td>
                </tr>
              ) : (
                parents.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{p.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {p.relationship} • SMS language: {p.preferredLanguage || "school default"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <div className="flex items-center gap-1 font-medium text-foreground">
                        <Phone className="h-3 w-3 text-primary" /> {p.phone}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{p.residence || "Nyagatare District"}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-foreground">
                      {p.studentName || "Unlinked"}
                    </td>
                    <td className="px-4 py-3 text-xs space-y-1 max-w-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            p.engagementStatus === "Responsive"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : "bg-amber-500/10 text-amber-600"
                          }`}
                        >
                          {p.engagementStatus || "Contacted"}
                        </span>
                        <span className="text-[11px] text-muted-foreground">{p.smsSentCount || 0} SMS sent</span>
                      </div>
                      {Array.isArray(p.feedback) && p.feedback[0] && (
                        <p className="text-[11px] italic text-muted-foreground truncate">
                          "{p.feedback[0].message}"
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleSendSms(p)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-[11px] font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                          title="Send SMS Warning / Update"
                        >
                          <Send className="h-3 w-3" /> SMS
                        </button>
                        <button
                          onClick={() => handleCreateLogin(p)}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-[11px] font-semibold text-foreground hover:bg-accent cursor-pointer"
                          title="Create or reset parent portal login"
                        >
                          <KeyRound className="h-3 w-3" /> Login
                        </button>
                        <button
                          onClick={() => {
                            setFeedbackModalParent(p);
                            setFeedbackText("");
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-[11px] font-semibold text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                          title="Record Parent Explanation / Reply"
                        >
                          <MessageCircle className="h-3 w-3" /> Log Reply
                        </button>
                        <button
                          onClick={() => openEdit(p)}
                          className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                          title="Edit Parent"
                        >
                          <Edit className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(p)}
                          className="p-1.5 rounded-md border border-border text-muted-foreground hover:text-destructive cursor-pointer"
                          title="Delete Parent"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Parent Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                {editingParent ? "Edit Parent / Guardian" : "Register Parent / Guardian"}
              </h2>
              <button onClick={() => setIsModalOpen(false)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Full Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">SMS Phone *</label>
                  <input
                    type="tel"
                    required
                    placeholder="0788123456"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Relationship</label>
                  <select
                    value={formData.relationship}
                    onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="Mother">Mother</option>
                    <option value="Father">Father</option>
                    <option value="Guardian">Guardian</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="parent-email" className="text-xs font-semibold text-muted-foreground">Email (for email alerts)</label>
                <input
                  id="parent-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="parent@example.com"
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">Sector / Cell</label>
                  <input
                    type="text"
                    value={formData.residence}
                    onChange={(e) => setFormData({ ...formData, residence: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-muted-foreground">SMS Language</label>
                  <select
                    value={formData.preferredLanguage}
                    onChange={(e) => setFormData({ ...formData, preferredLanguage: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="">School default</option>
                    <option value="RW">Kinyarwanda</option>
                    <option value="EN">English</option>
                    <option value="EN_RW">Bilingual (RW/EN)</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Link to Student *</label>
                <select
                  required={!editingParent}
                  value={formData.studentId}
                  onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="">-- Select Student --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.regNo || s.level})
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={formData.smsConsent}
                  onChange={(e) => setFormData({ ...formData, smsConsent: e.target.checked })}
                />
                This parent agrees to receive SMS from the school
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Parent"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {newLogin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-xl space-y-3 text-sm">
            <h2 className="text-base font-bold text-foreground">Portal login for {newLogin.name}</h2>
            <p className="text-xs text-muted-foreground">
              Give these to the parent now. The password cannot be shown again, and they must change it at first sign-in.
            </p>
            <div className="rounded-md border border-border bg-background p-3 space-y-1">
              <div>Phone: <strong className="select-all">{newLogin.login}</strong></div>
              <div>Password: <strong className="select-all font-mono">{newLogin.password}</strong></div>
            </div>
            <div className="flex justify-end">
              <button onClick={() => setNewLogin(null)} className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer">
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Parent Feedback / Absence Explanation Modal */}
      {feedbackModalParent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">
                Log Parent Explanation ({feedbackModalParent.name})
              </h2>
              <button onClick={() => setFeedbackModalParent(null)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFeedback} className="space-y-3">
              <textarea
                rows={4}
                required
                placeholder="Record parent/guardian explanation for absence or parent meeting commitment..."
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFeedbackModalParent(null)}
                  className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Save Parent Response
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
