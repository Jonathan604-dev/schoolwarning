import {
  Award,
  BookOpen,
  CalendarCheck,
  FileText,
  HeartHandshake,
  LayoutDashboard,
  ShieldAlert,
  UsersRound,
} from "lucide-react";
import { Outlet } from "react-router-dom";
import AppShell from "@/components/shared/AppShell";

const navItems = [
  { to: "/teacher/dashboard", label: "Teacher Dashboard", icon: LayoutDashboard },
  { to: "/teacher/modules", label: "Assigned Classes & Subjects", icon: BookOpen },
  { to: "/teacher/students", label: "Assigned Students", icon: UsersRound },
  { to: "/teacher/attendance", label: "Daily Attendance & History", icon: CalendarCheck },
  { to: "/teacher/marks", label: "Marks & Progress", icon: Award },
  { to: "/teacher/analysis", label: "Warnings & Follow-Ups", icon: ShieldAlert },
  { to: "/teacher/parents", label: "Parent Communication", icon: HeartHandshake },
  { to: "/teacher/reports", label: "Class & Subject Reports", icon: FileText },
];

export default function TeacherLayout() {
  return (
    <AppShell navItems={navItems} subtitle="Teacher • Assigned Classes & Subjects">
      <Outlet />
    </AppShell>
  );
}
