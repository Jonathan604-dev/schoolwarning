import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { useAuthStore } from "@/stores/authStore";
import { ROLES } from "@/constants/roles";
import ProtectedRoute from "@/components/shared/ProtectedRoute";
import "@/lib/socket";

import Login from "@/pages/auth/Login";
import ChangePassword from "@/pages/auth/ChangePassword";
import Placeholder from "@/pages/Placeholder";
import LandingPage from "@/pages/LandingPage";
import StudentEnrollment from "@/pages/shared/StudentEnrollment";

import SuperAdminLayout from "@/layouts/SuperAdminLayout";
import AdminLayout from "@/layouts/AdminLayout";
import TeacherLayout from "@/layouts/TeacherLayout";

// Super Admin Pages
import SuperDashboard from "@/pages/superadmin/Dashboard";
import SuperCampuses from "@/pages/superadmin/Campuses";
import SuperAdmins from "@/pages/superadmin/Admins";
import SuperAnalysis from "@/pages/superadmin/Analysis";
import SuperAnnouncements from "@/pages/superadmin/Announcements";
import SuperLogs from "@/pages/superadmin/Logs";
import SuperReports from "@/pages/superadmin/Reports";
import SuperSettings from "@/pages/superadmin/Settings";
import SuperRolesPermissions from "@/pages/superadmin/RolesPermissions";

// School Administrator (Head Teacher) Pages
import AdminDashboard from "@/pages/admin/Dashboard";
import AdminManageCampus from "@/pages/admin/ManageCampus";
import AdminTeachers from "@/pages/admin/Teachers";
import AdminStudents from "@/pages/admin/Students";
import AdminParents from "@/pages/admin/Parents";
import AdminModules from "@/pages/admin/Modules";
import AdminAttendance from "@/pages/admin/Attendance";
import AdminAnalysis from "@/pages/admin/Analysis";
import AdminAnnouncements from "@/pages/admin/Announcements";
import AdminContactMessages from "@/pages/admin/ContactMessages";
import AdminReports from "@/pages/admin/Reports";

// Teacher Pages
import TeacherDashboard from "@/pages/teacher/Dashboard";
import TeacherModules from "@/pages/teacher/Modules";
import TeacherStudents from "@/pages/teacher/Students";
import TeacherStudentRegister from "@/pages/teacher/StudentRegister";
import TeacherAttendance from "@/pages/teacher/Attendance";
import TeacherAnalysis from "@/pages/teacher/Analysis";
import TeacherMarksManagement from "@/pages/teacher/MarksManagement";
import TeacherParents from "@/pages/teacher/Parents";
import TeacherReports from "@/pages/teacher/Reports";
import TeacherAnnouncements from "@/pages/teacher/Announcements";

// Shared Pages
import Profile from "@/pages/shared/Profile";
import SuperCampusDetail from "@/pages/superadmin/CampusDetail";
import AdminTeacherDetail from "@/pages/admin/TeacherDetail";
import SharedModuleDetail from "@/pages/shared/ModuleDetail";
import SharedStudentDetail from "@/pages/shared/StudentDetail";

export default function App() {
  const darkMode = useAuthStore((s) => s.darkMode);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", !!darkMode);
    }
  }, [darkMode]);

  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors />
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/home" element={<LandingPage />} />
        <Route path="/about" element={<LandingPage />} />
        <Route path="/contact" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/student-enrollment" element={<StudentEnrollment />} />
        <Route
          path="/change-password"
          element={
            <ProtectedRoute>
              <ChangePassword />
            </ProtectedRoute>
          }
        />

        {/* 👑 SUPER ADMIN SECTION */}
        <Route
          path="/superadmin"
          element={
            <ProtectedRoute roles={[ROLES.SUPER_ADMIN]}>
              <SuperAdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/superadmin/dashboard" replace />} />
          <Route path="dashboard" element={<SuperDashboard />} />
          <Route path="campuses" element={<SuperCampuses />} />
          <Route path="campuses/:id" element={<SuperCampusDetail />} />
          <Route path="admins" element={<SuperAdmins />} />
          <Route path="roles" element={<SuperRolesPermissions />} />
          <Route path="analysis" element={<SuperAnalysis />} />
          <Route path="announcements" element={<SuperAnnouncements />} />
          <Route path="logs" element={<SuperLogs />} />
          <Route path="reports" element={<SuperReports />} />
          <Route path="settings" element={<SuperSettings />} />
          <Route path="profile" element={<Profile />} />
        </Route>

        {/* 🏫 SCHOOL ADMINISTRATOR (HEAD TEACHER) SECTION */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={[ROLES.CAMPUS_ADMIN]}>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="campus" element={<AdminManageCampus />} />
          <Route path="teachers" element={<AdminTeachers />} />
          <Route path="teachers/:id" element={<AdminTeacherDetail />} />
          <Route path="students" element={<AdminStudents />} />
          <Route path="students/:id" element={<SharedStudentDetail />} />
          <Route path="parents" element={<AdminParents />} />
          <Route path="modules" element={<AdminModules />} />
          <Route path="attendance" element={<AdminAttendance />} />
          <Route path="analysis" element={<AdminAnalysis />} />
          <Route path="announcements" element={<AdminAnnouncements />} />
          <Route path="contact" element={<AdminContactMessages />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="profile" element={<Profile />} />
        </Route>

        {/* 🎓 TEACHER SECTION */}
        <Route
          path="/teacher"
          element={
            <ProtectedRoute roles={[ROLES.TEACHER]}>
              <TeacherLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/teacher/dashboard" replace />} />
          <Route path="dashboard" element={<TeacherDashboard />} />
          <Route path="modules" element={<TeacherModules />} />
          <Route path="modules/:id" element={<SharedModuleDetail />} />
          <Route path="student-register" element={<TeacherStudentRegister />} />
          <Route path="students" element={<TeacherStudents />} />
          <Route path="students/:id" element={<SharedStudentDetail />} />
          <Route path="attendance" element={<TeacherAttendance />} />
          <Route path="marks" element={<TeacherMarksManagement />} />
          <Route path="analysis" element={<TeacherAnalysis />} />
          <Route path="parents" element={<TeacherParents />} />
          <Route path="reports" element={<TeacherReports />} />
          <Route path="announcements" element={<TeacherAnnouncements />} />
          <Route path="profile" element={<Profile />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}