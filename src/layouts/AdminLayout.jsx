import {
  BookOpen,
  CalendarCheck,
  FileText,
  GraduationCap,
  HeartHandshake,
  LayoutDashboard,
  Mail,
  Megaphone,
  ShieldAlert,
  Sliders,
  Users,
} from "lucide-react";
import { Outlet } from "react-router-dom";
import AppShell from "@/components/shared/AppShell";

const navItems = [
  { to: "/admin/dashboard", label: "School Dashboard", icon: LayoutDashboard },
  { to: "/admin/students", label: "Students", icon: GraduationCap },
  { to: "/admin/parents", label: "Parents & Guardians", icon: HeartHandshake },
  { to: "/admin/teachers", label: "Teachers", icon: Users },
  { to: "/admin/modules", label: "Classes & Subjects", icon: BookOpen },
  { to: "/admin/attendance", label: "Attendance Monitor", icon: CalendarCheck },
  { to: "/admin/analysis", label: "Early Warnings & Follow-Ups", icon: ShieldAlert },
  { to: "/admin/announcements", label: "Announcements", icon: Megaphone },
  { to: "/admin/contact", label: "Contact Inbox & Info", icon: Mail },
  { to: "/admin/reports", label: "School Reports", icon: FileText },
  { to: "/admin/campus", label: "Thresholds & School Setup", icon: Sliders },
];

export default function AdminLayout() {
  return (
    <AppShell navItems={navItems} subtitle="School Administrator (Head Teacher)">
      <Outlet />
    </AppShell>
  );
}
