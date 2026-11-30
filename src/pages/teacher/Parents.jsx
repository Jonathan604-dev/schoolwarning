import { useEffect, useState } from "react";
import {
  HeartHandshake,
  MessageCircle,
  Phone,
  Search,
  Send,
  Calendar,
  Loader2,
  X,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { parentAPI, studentAPI } from "@/lib/api";

export default function TeacherParents() {
  const [parents, setParents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [contactModal, setContactModal] = useState(null);
  const [contactForm, setContactForm] = useState({
    type: "Parent Phone Call",
    note: "",
  });

  const loadParents = async () => {
    try {
      setLoading(true);
      const res = await parentAPI.getAll(search);
      if (res?.success) {
        setParents(res.parents || []);
      }
    } catch (err) {
      toast.error("Failed to load assigned students' parents: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadParents();
    const onChange = () => loadParents();
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, [search]);

  const handleSendSms = async (p) => {
    try {
      const res = await parentAPI.sendSms(p.id, {
        message: `G.S NYAGATARE Teacher Update regarding ${p.studentName}. Please check attendance/academic progress.`,
      });
      if (res?.success) {
        toast.success(res.message);
        loadParents();
      }
    } catch (err) {
      toast.error("SMS error: " + err.message);
    }
  };

  const handleSubmitReply = async (e) => {
    e.preventDefault();
    if (!replyTarget || !replyText.trim()) return;
    try {
      const res = await parentAPI.replyToFeedback(replyTarget.id, replyText.trim());
      if (res?.success) {
        toast.success(`Response sent to ${replyTarget.name}.`);
        setReplyTarget(null);
        setReplyText("");
        loadParents();
      }
    } catch (err) {
      toast.error("Failed to post reply: " + err.message);
    }
  };

  const handleLogContact = async (e) => {
    e.preventDefault();
    if (!contactModal || !contactForm.note.trim()) return;
    try {
      const res = await studentAPI.intervene(contactModal.studentId, contactForm.type, contactForm.note.trim());
      if (res?.success) {
        toast.success(`${contactForm.type} recorded for ${contactModal.studentName}!`);
        setContactModal(null);
        setContactForm({ type: "Parent Phone Call", note: "" });
      }
    } catch (err) {
      toast.error("Failed to log parent contact: " + err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Parent & Guardian Communication</h1>
        <p className="text-sm text-muted-foreground">
          Contact parents of students in your assigned classes, respond to parent absence explanations, and record phone calls or meetings.
        </p>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
        <Lock className="h-4 w-4 text-primary shrink-0" />
        <span>
          <strong className="text-foreground">Scoped Access:</strong> Only parents and guardians linked to learners in your assigned classes/subjects are visible here.
        </span>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search parent name, phone, or assigned student..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-4 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground text-xs">
          <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" /> Loading parent communication list...
        </div>
      ) : parents.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-xs text-muted-foreground">
          No parents/guardians found for your assigned students.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {parents.map((p) => (
            <div key={p.id} className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <HeartHandshake className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">{p.name}</h3>
                    <p className="text-[11px] text-muted-foreground">
                      {p.relationship} of <strong className="text-foreground">{p.studentName}</strong> • Lang: {p.preferredLanguage}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600">
                  <CheckCircle2 className="h-3 w-3" /> {p.engagementStatus || "Active"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 text-foreground font-medium">
                  <Phone className="h-3.5 w-3.5 text-primary" /> {p.phone}
                </span>
                <span>{p.smsSentCount || 0} SMS sent • Last contact: {p.lastContacted || "N/A"}</span>
              </div>

              {/* Parent Feedback & Teacher Replies Thread */}
              <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-2 max-h-40 overflow-y-auto">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                  Parent Explanations & Teacher Replies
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
                        <span>{fb.author || (fb.isTeacherReply ? "Teacher Reply" : "Parent Feedback")}</span>
                        <span>{fb.date}</span>
                      </div>
                      <p className="text-foreground">{fb.message}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-[11px] text-muted-foreground italic">No parent messages recorded yet.</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => handleSendSms(p)}
                  className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  <Send className="h-3 w-3" /> Send SMS
                </button>
                <button
                  onClick={() => {
                    setReplyTarget(p);
                    setReplyText("");
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-[11px] font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  <MessageCircle className="h-3 w-3 text-emerald-600" /> Respond to Feedback
                </button>
                <button
                  onClick={() => {
                    setContactModal(p);
                    setContactForm({ type: "Parent Phone Call", note: "" });
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-background px-3 text-[11px] font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  <Calendar className="h-3 w-3 text-blue-600" /> Log Meeting / Call
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reply Modal */}
      {replyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">Respond to {replyTarget.name}</h2>
              <button onClick={() => setReplyTarget(null)} className="text-muted-foreground hover:text-foreground cursor-pointer">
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
                <button type="button" onClick={() => setReplyTarget(null)} className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                  Send Response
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
              <h2 className="text-base font-bold text-foreground">Record Parent Meeting / Call ({contactModal.name})</h2>
              <button onClick={() => setContactModal(null)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleLogContact} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Activity Type</label>
                <select
                  value={contactForm.type}
                  onChange={(e) => setContactForm({ ...contactForm, type: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="Parent Phone Call">Parent Phone Call</option>
                  <option value="Parent-Teacher Meeting">Parent-Teacher Meeting</option>
                  <option value="Home Follow-Up Consultation">Home Follow-Up Consultation</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-muted-foreground">Discussion Summary & Agreed Action *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Summarize phone call or meeting outcome and student support plan..."
                  value={contactForm.note}
                  onChange={(e) => setContactForm({ ...contactForm, note: e.target.value })}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setContactModal(null)} className="rounded-md border border-border px-4 py-2 text-xs font-semibold text-muted-foreground cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer">
                  Save Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
