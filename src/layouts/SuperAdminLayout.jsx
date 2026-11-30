import { FileText, KeyRound, LayoutDashboard, Megaphone, ScrollText, Settings, ShieldCheck, Users } from "lucide-react";
import { Outlet } from "react-router-dom";
import AppShell from "@/components/shared/AppShell";

const navItems = [
  { to: "/superadmin/dashboard", label: "System Overview", icon: LayoutDashboard },
  { to: "/superadmin/admins", label: "User Accounts", icon: Users },
  { to: "/superadmin/roles", label: "Roles & Permissions", icon: KeyRound },
  { to: "/superadmin/settings", label: "SMS, Email & Settings", icon: Settings },
  { to: "/superadmin/logs", label: "Audit & Activity Logs", icon: ScrollText },
  { to: "/superadmin/announcements", label: "Announcements", icon: Megaphone },
  { to: "/superadmin/reports", label: "System Reports", icon: FileText },
];

export default function SuperAdminLayout() {
  return (
    <AppShell navItems={navItems} subtitle="System Administrator • Platform Control">
      <Outlet />
    </AppShell>
  );
}