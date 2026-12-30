import { useState, useEffect } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import AllowedOutlet from "@/components/shared/AllowedOutlet";
import { mayOpen } from "@/lib/permissions";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  CalendarCheck,
  PenSquare,
  TrendingUp,
  AlertTriangle,
  MessageSquare,
  BarChart3,
  Megaphone,
  User,
  LogOut,
  Menu,
  Bell,
  ChevronDown,
  X,
} from "lucide-react";
import gsnLogo from "@/public/gsnLogo.png";
import DarkModeToggle from "@/components/shared/DarkModeToggle";
import { useAuthStore } from "@/stores/authStore";
import { useStudentStore } from "@/stores/studentStore";
import { useNotificationStore } from "@/stores/notificationStore";

export default function TeacherLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const students = useStudentStore((s) => s.students);
  const fetchStudents = useStudentStore((s) => s.fetchStudents);
  const notifications = useNotificationStore((s) => s.notifications);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const markAllRead = useNotificationStore((s) => s.markAllRead);

  const [isCollapsed, setIsCollapsed] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("teacher-sidebar-collapsed") === "true";
    }
    return false;
  });
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    fetchStudents();
    fetchNotifications();
    const onChange = () => fetchNotifications();
    window.addEventListener("GSN_db_change", onChange);
    return () => window.removeEventListener("GSN_db_change", onChange);
  }, [fetchStudents, fetchNotifications]);

  useEffect(() => {
    setIsMobileOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  const warningCount = students.filter(
    (s) => s.riskLevel === "High" || s.riskLevel === "Medium"
  ).length;
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("teacher-sidebar-collapsed", String(next));
      return next;
    });
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true, state: { loggedOut: true } });
  };

  const navItems = [
    { to: "/teacher/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { to: "/teacher/my-classes", label: "My Classes", icon: Users },
    { to: "/teacher/student-register", label: "Student Register", icon: UserPlus },
    { to: "/teacher/attendance", label: "Attendance", icon: CalendarCheck },
    { to: "/teacher/enter-marks", label: "Enter Marks", icon: PenSquare },
    { to: "/teacher/student-performance", label: "Student Performance", icon: TrendingUp },
    {
      to: "/teacher/early-warnings",
      label: "Early Warnings",
      icon: AlertTriangle,
      badge: warningCount > 0 ? warningCount : null,
    },
    { to: "/teacher/parent-communication", label: "Parent Communication", icon: MessageSquare },
    { to: "/teacher/reports", label: "Reports", icon: BarChart3 },
    { to: "/teacher/announcements", label: "Announcements", icon: Megaphone },
    { to: "/teacher/profile", label: "Profile", icon: User },
  ].filter((item) => mayOpen(user, item.to));

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground overflow-x-hidden">
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Royal Blue Left Sidebar matching G.S. Nyagatare Teacher Portal */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[#08439E] text-white shadow-xl transition-all duration-300 overflow-hidden ${
          isMobileOpen ? "translate-x-0 w-64" : "-translate-x-full md:translate-x-0"
        } ${isCollapsed ? "md:w-20" : "md:w-64"}`}
      >
        {/* Crest & Portal Title */}
        <div className="flex flex-col items-center justify-center px-4 pt-5 pb-4 border-b border-white/15 shrink-0 relative">
          {isMobileOpen && (
            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-white/80 hover:bg-white/10 md:hidden"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <div className="rounded-xl bg-white p-1.5 shadow-md">
            <img
              src={gsnLogo}
              alt="G.S. Nyagatare"
              className={`object-contain transition-all ${
                isCollapsed && !isMobileOpen ? "h-8 w-8" : "h-11 w-11"
              }`}
            />
          </div>
          {(!isCollapsed || isMobileOpen) && (
            <div className="text-center mt-2.5">
              <div className="text-base font-extrabold tracking-tight leading-none">
                G.S. Nyagatare
              </div>
              <div className="text-[11px] font-medium text-blue-100/90 mt-1">
                Teacher Portal
              </div>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={isCollapsed && !isMobileOpen ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2.5 rounded-lg py-2 text-[13px] font-semibold transition-all ${
                    isCollapsed && !isMobileOpen ? "justify-center px-2" : "px-3.5"
                  } ${
                    isActive
                      ? "bg-[#059669] text-white shadow-md"
                      : "text-blue-50/90 hover:bg-white/10 hover:text-white"
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  <span
                    className={`truncate ${
                      isCollapsed && !isMobileOpen ? "md:hidden" : "block"
                    }`}
                  >
                    {item.label}
                  </span>
                </span>
                {item.badge && (!isCollapsed || isMobileOpen) && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-extrabold text-white shadow-xs">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={handleLogout}
            title={isCollapsed && !isMobileOpen ? "Logout" : undefined}
            className={`w-full flex items-center gap-3 rounded-lg py-2.5 text-[13px] font-semibold text-blue-50/90 hover:bg-white/10 hover:text-white transition-all cursor-pointer ${
              isCollapsed && !isMobileOpen ? "justify-center px-2" : "px-3.5"
            }`}
          >
            <LogOut className="h-4.5 w-4.5 shrink-0" />
            <span className={isCollapsed && !isMobileOpen ? "md:hidden" : "block"}>
              Logout
            </span>
          </button>
        </nav>
      </aside>

      {/* Main Column */}
      <div
        className={`flex min-h-screen flex-col min-w-0 flex-1 transition-all duration-300 ${
          isCollapsed ? "md:pl-20" : "md:pl-64"
        }`}
      >
        {/* Top White/Card Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 md:px-6 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 768) {
                  setIsMobileOpen(true);
                } else {
                  toggleCollapse();
                }
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-primary hover:bg-accent cursor-pointer shrink-0"
              aria-label="Toggle Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base sm:text-xl font-extrabold tracking-tight text-primary truncate">
              G.S. Nyagatare &ndash; Teacher Portal
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background hover:bg-accent cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="h-4.5 w-4.5 text-primary" />
                {(unreadNotifs > 0 || warningCount > 0) && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {unreadNotifs || warningCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-border bg-popover shadow-xl z-50 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                    <span className="text-xs font-bold text-foreground">Notifications</span>
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <ul className="max-h-72 overflow-y-auto divide-y divide-border">
                    {notifications.length === 0 ? (
                      <li className="px-4 py-6 text-center text-xs text-muted-foreground">
                        No recent notifications.
                      </li>
                    ) : (
                      notifications.map((n) => (
                        <li
                          key={n.id}
                          className={`px-4 py-3 text-xs ${!n.read ? "bg-accent/40" : ""}`}
                        >
                          <div className="font-bold text-foreground">{n.title}</div>
                          <div className="text-muted-foreground mt-0.5">{n.body}</div>
                          <div className="text-[10px] text-muted-foreground mt-1">{n.time}</div>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              )}
            </div>

            <DarkModeToggle />

            {/* Teacher Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-full border border-border bg-background pl-1.5 pr-3 py-1 hover:bg-accent transition-colors cursor-pointer"
              >
                {user?.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="h-8 w-8 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground shrink-0">
                    {user?.name?.[0] || "T"}
                  </div>
                )}
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-bold text-foreground">
                    {user?.name || "Teacher"}
                  </div>
                  <div className="text-[10px] font-medium text-muted-foreground">Teacher</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-border bg-popover p-2 shadow-xl z-50">
                  <div className="border-b border-border px-3 py-2 mb-1">
                    <div className="text-xs font-bold text-foreground">{user?.name}</div>
                    <div className="text-[11px] text-muted-foreground truncate">{user?.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/teacher/profile")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold hover:bg-accent cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5 text-primary" /> My Profile
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 md:p-6 bg-muted/25 dark:bg-background">
          <AllowedOutlet />
        </main>
      </div>
    </div>
  );
}
