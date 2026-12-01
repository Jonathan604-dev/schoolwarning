import { useState, useEffect, useCallback } from "react";
import {
  Mail,
  Phone,
  MapPin,
  Globe,
  Clock,
  CheckCircle2,
  MessageSquare,
  Search,
  Send,
  Trash2,
  RefreshCw,
  Save,
  Loader2,
  Inbox,
} from "lucide-react";
import { toast } from "sonner";
import { contactAPI } from "@/lib/api";

export default function ContactMessages() {
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [replyTargetId, setReplyTargetId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [savingReply, setSavingReply] = useState(false);

  const [contactInfo, setContactInfo] = useState({
    address: "",
    phone: "",
    email: "",
    website: "",
    officeHours: "",
  });
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [savingInfo, setSavingInfo] = useState(false);

  const fetchMessages = useCallback(async () => {
    try {
      const res = await contactAPI.getMessages();
      if (res?.success) {
        setMessages(res.messages || []);
        setUnreadCount(Number(res.unreadCount || 0));
      }
    } catch (err) {
      toast.error("Failed to load visitor messages: " + err.message);
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  const fetchContactInfo = useCallback(async () => {
    try {
      const res = await contactAPI.getInfo();
      if (res?.success && res.contactInfo) {
        setContactInfo(res.contactInfo);
      }
    } catch (err) {
      toast.error("Failed to load contact info: " + err.message);
    } finally {
      setLoadingInfo(false);
    }
  }, []);

  useEffect(() => {
    fetchMessages();
    fetchContactInfo();

    const onDbChange = (e) => {
      const t = e?.detail?.type;
      if (t === "contact_message_change") fetchMessages();
      if (t === "contact_info_change") fetchContactInfo();
    };
    window.addEventListener("GSN_db_change", onDbChange);
    return () => window.removeEventListener("GSN_db_change", onDbChange);
  }, [fetchMessages, fetchContactInfo]);

  const handleMarkRead = async (msg) => {
    try {
      const res = await contactAPI.updateMessage(msg.id, { status: "Read" });
      if (res?.success) {
        toast.success("Message marked as Read.");
        fetchMessages();
      }
    } catch (err) {
      toast.error("Failed to update status: " + err.message);
    }
  };

  const handleSaveReply = async (e, msgId) => {
    e.preventDefault();
    if (!replyText.trim()) {
      toast.error("Please enter a response note.");
      return;
    }
    setSavingReply(true);
    try {
      const res = await contactAPI.updateMessage(msgId, {
        status: "Replied",
        replyNote: replyText.trim(),
      });
      if (res?.success) {
        toast.success("Follow-up response saved.");
        setReplyTargetId(null);
        setReplyText("");
        fetchMessages();
      }
    } catch (err) {
      toast.error("Failed to save response: " + err.message);
    } finally {
      setSavingReply(false);
    }
  };

  const handleDeleteMessage = async (msg) => {
    if (!window.confirm(`Delete message from "${msg.fullName}"?`)) return;
    try {
      const res = await contactAPI.deleteMessage(msg.id);
      if (res?.success) {
        toast.success("Message deleted.");
        fetchMessages();
      }
    } catch (err) {
      toast.error("Failed to delete message: " + err.message);
    }
  };

  const handleSaveContactInfo = async (e) => {
    e.preventDefault();
    if (!contactInfo.address.trim() || !contactInfo.phone.trim() || !contactInfo.email.trim()) {
      toast.error("Address, phone number, and email are required.");
      return;
    }
    setSavingInfo(true);
    try {
      const res = await contactAPI.updateInfo(contactInfo);
      if (res?.success) {
        toast.success("Public Contact Us information updated!");
        if (res.contactInfo) setContactInfo(res.contactInfo);
      }
    } catch (err) {
      toast.error("Failed to save contact information: " + err.message);
    } finally {
      setSavingInfo(false);
    }
  };

  const filteredMessages = messages.filter((m) => {
    const matchesStatus =
      statusFilter === "all" || String(m.status || "Unread").toLowerCase() === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (m.fullName || "").toLowerCase().includes(q) ||
      (m.subject || "").toLowerCase().includes(q) ||
      (m.email || "").toLowerCase().includes(q) ||
      (m.phone || "").toLowerCase().includes(q) ||
      (m.message || "").toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const repliedCount = messages.filter((m) => m.status === "Replied").length;

  const getStatusBadge = (status) => {
    if (status === "Replied") return "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
    if (status === "Read") return "bg-primary/15 text-primary";
    return "bg-amber-500/15 text-amber-600 dark:text-amber-400";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Contact Inbox &amp; School Contact Info
          </h1>
          <p className="text-sm text-muted-foreground">
            Receive and respond to inquiries sent from the public Contact Us page, and edit public school contact details.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchMessages}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer self-start"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh Inbox
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Total Messages Received</span>
            <Inbox className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-foreground">{messages.length}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Unread Inquiries</span>
            <Mail className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-amber-600 dark:text-amber-400">{unreadCount}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Replied / Handled</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{repliedCount}</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Visitor Messages Inbox */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search sender, subject, phone, or message..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-md border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground"
            >
              <option value="all">All Messages</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
              <option value="replied">Replied</option>
            </select>
          </div>

          {loadingMessages ? (
            <div className="rounded-xl border border-border bg-card p-12 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : filteredMessages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center space-y-2">
              <Mail className="h-8 w-8 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-semibold text-foreground">No visitor messages found</p>
              <p className="text-xs text-muted-foreground">
                Messages submitted on the public Contact Us page (/contact) appear here immediately.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMessages.map((msg) => (
                <div key={msg.id} className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-foreground">{msg.subject || "General Inquiry"}</h3>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(msg.status || "Unread")}`}>
                          {msg.status || "Unread"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        From <strong className="text-foreground">{msg.fullName}</strong>
                        {msg.phone ? ` • ${msg.phone}` : ""}
                        {msg.email ? ` • ${msg.email}` : ""}
                      </p>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {msg.createdAt ? new Date(msg.createdAt).toLocaleString() : ""}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-foreground bg-muted/30 rounded-lg p-3 leading-relaxed border border-border/60">
                    {msg.message}
                  </p>

                  {msg.replyNote && (
                    <div className="rounded-lg border border-secondary/30 bg-secondary/10 p-3 text-xs space-y-1">
                      <span className="font-bold text-secondary block">
                        Admin Response Note ({msg.repliedBy || "Head Teacher"})
                      </span>
                      <p className="text-foreground">{msg.replyNote}</p>
                    </div>
                  )}

                  {replyTargetId === msg.id ? (
                    <form onSubmit={(e) => handleSaveReply(e, msg.id)} className="space-y-2 pt-1">
                      <textarea
                        rows={2}
                        required
                        placeholder="Record follow-up or reply note sent to parent/visitor..."
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTargetId(null);
                            setReplyText("");
                          }}
                          className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-accent cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingReply}
                          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" /> Save Response
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-border/60">
                      {(msg.status || "Unread") === "Unread" && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(msg)}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> Mark as Read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTargetId(msg.id);
                          setReplyText(msg.replyNote || "");
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground hover:bg-secondary/90 cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> {msg.replyNote ? "Edit Note" : "Record Response"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMessage(msg)}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                        title="Delete Message"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Edit School Contact Information */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="bg-secondary text-secondary-foreground px-5 py-4">
              <h2 className="text-base font-bold">Edit Public Contact Information</h2>
              <p className="text-xs opacity-90 mt-0.5">
                Changes saved here update the public Contact Us page (/contact) and website footer immediately.
              </p>
            </div>

            {loadingInfo ? (
              <div className="p-10 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <form onSubmit={handleSaveContactInfo} className="p-5 space-y-4">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                    <MapPin className="h-3.5 w-3.5 text-secondary" /> School Address
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={contactInfo.address}
                    onChange={(e) => setContactInfo({ ...contactInfo, address: e.target.value })}
                    className="w-full rounded-md border border-border bg-background p-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                    <Phone className="h-3.5 w-3.5 text-secondary" /> Phone Number
                  </label>
                  <input
                    type="text"
                    required
                    value={contactInfo.phone}
                    onChange={(e) => setContactInfo({ ...contactInfo, phone: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                    <Mail className="h-3.5 w-3.5 text-secondary" /> Official Email
                  </label>
                  <input
                    type="email"
                    required
                    value={contactInfo.email}
                    onChange={(e) => setContactInfo({ ...contactInfo, email: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                    <Globe className="h-3.5 w-3.5 text-secondary" /> School Website
                  </label>
                  <input
                    type="url"
                    value={contactInfo.website}
                    onChange={(e) => setContactInfo({ ...contactInfo, website: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1">
                    <Clock className="h-3.5 w-3.5 text-secondary" /> School Office Hours
                  </label>
                  <input
                    type="text"
                    value={contactInfo.officeHours}
                    onChange={(e) => setContactInfo({ ...contactInfo, officeHours: e.target.value })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingInfo}
                  className="w-full inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 cursor-pointer shadow-sm"
                >
                  {savingInfo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save Contact Information
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
