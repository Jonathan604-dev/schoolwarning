import { Bell, LogOut, Search, User, Menu, GraduationCap, BookOpen, Building2, Link as LinkIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { useAuthStore } from "@/stores/authStore";
import { useNotificationStore } from "@/stores/notificationStore";
import { ROLES } from "@/constants/roles";
import { toast } from "sonner";
import DarkModeToggle from "./DarkModeToggle";
import RoleBadge from "./RoleBadge";

export default function Navbar({ subtitle, onOpenMobile }) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const notifications = useNotificationStore((s) => s.notifications);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const unread = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    fetchNotifications();

    const handleSocketChange = (e) => {
      // Re-fetch notifications whenever database notices change
      fetchNotifications();
    };

    window.addEventListener("GSN_db_change", handleSocketChange);
    return () => {
      window.removeEventListener("GSN_db_change", handleSocketChange);
    };
  }, []);

  // Navigation Search states
  const [open, setOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  // Global search data builder aligned with active role
  const getSearchData = () => {
    if (!user) return [];

    if (user.role === ROLES.SUPER_ADMIN) {
      return [
        { id: "p1", name: "Dashboard", type: "System Admin Page", desc: "Platform health, uptime & operations summary", path: "/superadmin/dashboard" },
        { id: "p2", name: "User Management", type: "System Admin Page", desc: "Create, activate/deactivate & reset passwords", path: "/superadmin/user-management" },
        { id: "p3", name: "School Settings", type: "System Admin Page", desc: "Configure school parameters & warning limits", path: "/superadmin/school-settings" },
        { id: "p4", name: "SMS & Email Settings", type: "System Admin Page", desc: "Gateway config & notification relays", path: "/superadmin/sms-email-settings" },
        { id: "p5", name: "System Logs", type: "System Admin Page", desc: "Security trail, logins & account events", path: "/superadmin/system-logs" },
        { id: "p6", name: "Reports", type: "System Admin Page", desc: "Export audit trail & user compliance reports", path: "/superadmin/reports" },
        { id: "p7", name: "Security", type: "System Admin Page", desc: "Assign role permissions & access control", path: "/superadmin/security" },
        { id: "p8", name: "Help & Support", type: "System Admin Page", desc: "Platform diagnostics & contact support desk", path: "/superadmin/help-support" },
        { id: "p9", name: "Announcements", type: "System Admin Page", desc: "Broadcast platform-wide bulletins", path: "/superadmin/announcements" },
      ];
    }

    if (user.role === ROLES.CAMPUS_ADMIN) {
      return [
        { id: "p1", name: "Dashboard", type: "Head Teacher Page", desc: "Overall attendance, marks & early warnings", path: "/admin/dashboard" },
        { id: "p2", name: "Students", type: "Head Teacher Page", desc: "Register & manage enrolled students", path: "/admin/students" },
        { id: "p3", name: "Parents", type: "Head Teacher Page", desc: "Register parents, link children & track engagement", path: "/admin/parents" },
        { id: "p4", name: "Teachers", type: "Head Teacher Page", desc: "Manage teachers & class assignments", path: "/admin/teachers" },
        { id: "p5", name: "Classes", type: "Head Teacher Page", desc: "Create classes and assign teachers", path: "/admin/classes" },
        { id: "p6", name: "Subjects", type: "Head Teacher Page", desc: "Manage curriculum subjects", path: "/admin/subjects" },
        { id: "p7", name: "Attendance", type: "Head Teacher Page", desc: "Track absenteeism & repeated absences", path: "/admin/attendance" },
        { id: "p8", name: "Academic Performance", type: "Head Teacher Page", desc: "Monitor marks, CAT & Exam averages", path: "/admin/academic-performance" },
        { id: "p9", name: "Early Warnings", type: "Head Teacher Page", desc: "Review warning levels & risk incidents", path: "/admin/early-warnings" },
        { id: "p10", name: "Interventions", type: "Head Teacher Page", desc: "Manage student follow-ups & support logs", path: "/admin/interventions" },
        { id: "p11", name: "SMS Notifications", type: "Head Teacher Page", desc: "Send parent SMS & communication notices", path: "/admin/sms-notifications" },
        { id: "p12", name: "Announcements", type: "Head Teacher Page", desc: "Approve & publish school-wide bulletins", path: "/admin/announcements" },
        { id: "p13", name: "Reports & Analytics", type: "Head Teacher Page", desc: "Generate school-wide reports", path: "/admin/reports-analytics" },
        { id: "p15", name: "Move Classes Up", type: "Head Teacher Page", desc: "Move students to their next class", path: "/admin/move-up" },
        { id: "p14", name: "Settings", type: "Head Teacher Page", desc: "Configure attendance & academic warning limits", path: "/admin/settings" },
      ];
    }

    if (user.role === ROLES.TEACHER) {
      return [
        { id: "tp1", name: "Dashboard", type: "Teacher Page", desc: "Assigned classes, warnings & follow-ups", path: "/teacher/dashboard" },
        { id: "tp2", name: "My Classes", type: "Teacher Page", desc: "View assigned classes and subjects", path: "/teacher/my-classes" },
        { id: "tp3", name: "Student Register", type: "Teacher Page", desc: "Register new students with parent contacts & residence", path: "/teacher/student-register" },
        { id: "tp4", name: "Attendance", type: "Teacher Page", desc: "Mark Present/Absent/Late/Excused & view history", path: "/teacher/attendance" },
        { id: "tp5", name: "Enter Marks", type: "Teacher Page", desc: "Enter CAT and Examination marks", path: "/teacher/enter-marks" },
        { id: "tp6", name: "Student Performance", type: "Teacher Page", desc: "Monitor academic progress & class rosters", path: "/teacher/student-performance" },
        { id: "tp7", name: "Early Warnings", type: "Teacher Page", desc: "Review warnings before parent SMS & log actions", path: "/teacher/early-warnings" },
        { id: "tp8", name: "Parent Communication", type: "Teacher Page", desc: "Respond to feedback, log calls & meetings", path: "/teacher/parent-communication" },
        { id: "tp9", name: "Reports", type: "Teacher Page", desc: "Export PDF/CSV for assigned classes", path: "/teacher/reports" },
        { id: "tp10", name: "Announcements", type: "Teacher Page", desc: "View school announcements", path: "/teacher/announcements" },
      ];
    }

    return [];
  };

  const searchData = getSearchData();
  const suggestions = searchQuery.trim()
    ? searchData.filter((item) =>
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.type.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.desc.toLowerCase().includes(searchQuery.toLowerCase())
    ).slice(0, 6)
    : [];

  const handleSuggestionClick = (item) => {
    setSearchQuery("");
    setIsFocused(false);
    navigate(item.path);
    toast.success(`Navigating to: ${item.name}`);
  };

  const getIconComponent = (type) => {
    switch (type) {
      case "Campus":
        return Building2;
      case "Student":
        return GraduationCap;
      case "Module":
        return BookOpen;
      case "Faculty Member":
      case "School Administrator (Head Teacher)":
        return User;
      default:
        return LinkIcon;
    }
  };

  const handleProfileClick = () => {
    setAvatarOpen(false);
    if (!user) return;
    if (user.role === ROLES.SUPER_ADMIN) {
      navigate("/superadmin/profile");
    } else if (user.role === ROLES.CAMPUS_ADMIN) {
      navigate("/admin/profile");
    } else if (user.role === ROLES.TEACHER) {
      navigate("/teacher/profile");
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/80 px-4 backdrop-blur md:px-6">
      <div className="flex items-center gap-3 min-w-0">
        {/* Mobile Sidebar Hamburger Toggle */}
        <button
          onClick={onOpenMobile}
          className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground md:hidden transition-transform active:scale-95"
          aria-label="Open Mobile Menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        {subtitle && (
          <span className="hidden text-sm font-medium text-muted-foreground md:inline truncate">
            {subtitle}
          </span>
        )}
      </div>

      <div className="flex flex-1 items-center justify-end gap-2">
        {/* Real-time Global Search Component */}
        <div className="hidden md:flex relative max-w-sm flex-1 z-50">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search students, modules, teachers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => setIsFocused(true)}
            className="h-9 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm outline-none focus:border-primary transition-all text-foreground"
          />

          {/* Suggestions Dropdown Card */}
          {isFocused && suggestions.length > 0 && (
            <>
              {/* Click-Outside Transparent Backdrop */}
              <div
                className="fixed inset-0 z-40 bg-transparent"
                onClick={() => setIsFocused(false)}
              />
              <div className="absolute top-full left-0 mt-1.5 w-full rounded-lg border border-border bg-popover shadow-xl z-50 overflow-hidden divide-y divide-border max-h-80 overflow-y-auto animate-in fade-in slide-in-from-top-1 duration-150">
                {suggestions.map((item) => {
                  const Icon = getIconComponent(item.type);
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSuggestionClick(item)}
                      className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-accent/70 transition-colors cursor-pointer"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-foreground truncate">{item.name}</div>
                        <div className="text-[10px] text-muted-foreground truncate">{item.desc}</div>
                      </div>
                      <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground bg-muted px-2 py-0.5 rounded shrink-0">
                        {item.type}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Notifications Button */}
        <div className="relative">
          <button
            onClick={() => setOpen((o) => !o)}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card hover:bg-accent cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                {unread}
              </span>
            )}
          </button>
          {open && (
            <div className="absolute right-0 mt-2 w-80 rounded-lg border border-border bg-popover shadow-lg z-50">
              <div className="flex items-center justify-between border-b border-border px-4 py-2">
                <span className="text-sm font-semibold">Notifications</span>
                <button onClick={markAllRead} className="text-xs text-primary hover:underline">
                  Mark all read
                </button>
              </div>
              <ul className="max-h-80 overflow-y-auto">
                {notifications.map((n) => (
                  <li key={n.id} className={`border-b border-border px-4 py-3 text-sm ${!n.read ? "bg-accent/40" : ""}`}>
                    <div className="font-medium">{n.title}</div>
                    <div className="text-xs text-muted-foreground">{n.body}</div>
                    <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{n.time}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <DarkModeToggle />

        {/* Avatar Dropdown Card */}
        <div className="relative">
          <button
            onClick={() => setAvatarOpen((o) => !o)}
            className="flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1 hover:bg-accent cursor-pointer"
          >
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt="Profile Avatar"
                className="h-7 w-7 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground shrink-0">
                {user?.name?.[0] || "U"}
              </div>
            )}
            <span className="hidden text-sm font-medium md:inline">{user?.name?.split(" ")[0]}</span>
          </button>
          {avatarOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-lg border border-border bg-popover p-2 shadow-lg z-50">
              <div className="border-b border-border px-3 py-2">
                <div className="text-sm font-semibold">{user?.name}</div>
                <div className="text-xs text-muted-foreground mb-2">{user?.email}</div>
                {/* Role badge inside dropdown */}
                {user && <RoleBadge role={user.role} />}
              </div>
              <button
                onClick={handleProfileClick}
                className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent cursor-pointer"
              >
                <User className="h-4 w-4" /> Profile
              </button>
              <button
                onClick={handleLogout}
                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-[color:var(--risk-high)] hover:bg-accent cursor-pointer"
              >
                <LogOut className="h-4 w-4" /> Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}