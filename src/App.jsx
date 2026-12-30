import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { Toaster } from "sonner";
import { useAuthStore } from "@/stores/authStore";
import { ROLES } from "@/constants/roles";
import ProtectedRoute from "@/components/shared/ProtectedRoute";
import "@/lib/socket";
import { useSession } from "@/lib/session";

import Login from "@/pages/auth/Login";
import ChangePassword from "@/pages/auth/ChangePassword";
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
import SuperHelpSupport from "@/pages/superadmin/HelpSupport";

// School Administrator (Head Teacher) Pages
import AdminDashboard from "@/pages/admin/Dashboard";
import AdminManageCampus from "@/pages/admin/ManageCampus";
import AdminTeachers from "@/pages/admin/Teachers";
import AdminStudents from "@/pages/admin/Students";
import AdminParents from "@/pages/admin/Parents";
import AdminModules from "@/pages/admin/Modules";
import AdminAttendance from "@/pages/admin/Attendance";
import AdminAnalysis from "@/pages/admin/Analysis";
import AdminFollowUps from "@/pages/admin/FollowUps";
import AdminSentMessages from "@/pages/admin/SentMessages";
import AdminAnnouncements from "@/pages/admin/Announcements";
import AdminContactMessages from "@/pages/admin/ContactMessages";
import AdminMoveClassesUp from "@/pages/admin/MoveClassesUp";
import AdminReports from "@/pages/admin/Reports";
import AdminAcademicPerformance from "@/pages/admin/AcademicPerformance";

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

// Parent Pages
import ParentPortal from "@/pages/parent/ParentPortal";

// Shared Pages
import Profile from "@/pages/shared/Profile";
import SuperCampusDetail from "@/pages/superadmin/CampusDetail";
import AdminTeacherDetail from "@/pages/admin/TeacherDetail";
import SharedModuleDetail from "@/pages/shared/ModuleDetail";
import SharedStudentDetail from "@/pages/shared/StudentDetail";

function LegacyTeacherRedirect({ to }) {
  const { id } = useParams();
  const { search } = useLocation();
  const target = id ? `${to}/${id}${search}` : `${to}${search}`;
  return <Navigate to={target} replace />;
}

export default function App() {
  const darkMode = useAuthStore((s) => s.darkMode);
  useSession();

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
          <Route path="user-management" element={<SuperAdmins />} />
          <Route path="admins" element={<Navigate to="/superadmin/user-management" replace />} />
          <Route path="security" element={<SuperRolesPermissions />} />
          <Route path="roles" element={<Navigate to="/superadmin/security" replace />} />
          <Route path="analysis" element={<SuperAnalysis />} />
          <Route path="announcements" element={<SuperAnnouncements />} />
          <Route path="system-logs" element={<SuperLogs />} />
          <Route path="logs" element={<Navigate to="/superadmin/system-logs" replace />} />
          <Route path="reports" element={<SuperReports />} />
          <Route path="school-settings" element={<SuperSettings />} />
          <Route path="sms-email-settings" element={<Navigate to="/superadmin/school-settings" replace />} />
          <Route path="settings" element={<Navigate to="/superadmin/school-settings" replace />} />
          <Route path="help-support" element={<SuperHelpSupport />} />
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
          <Route path="campus" element={<Navigate to="/admin/settings" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="students" element={<AdminStudents />} />
          <Route path="students/:id" element={<SharedStudentDetail />} />
          <Route path="parents" element={<AdminParents />} />
          <Route path="teachers" element={<AdminTeachers />} />
          <Route path="teachers/:id" element={<AdminTeacherDetail />} />
          <Route path="classes" element={<AdminModules />} />
          <Route path="move-up" element={<AdminMoveClassesUp />} />
          <Route path="subjects" element={<Navigate to="/admin/classes" replace />} />
          <Route path="modules" element={<Navigate to="/admin/classes" replace />} />
          <Route path="attendance" element={<AdminAttendance />} />
          <Route path="academic-performance" element={<AdminAcademicPerformance />} />
          <Route path="early-warnings" element={<AdminAnalysis />} />
          <Route path="interventions" element={<AdminFollowUps />} />
          <Route path="analysis" element={<Navigate to="/admin/early-warnings" replace />} />
          <Route path="sms-notifications" element={<AdminSentMessages />} />
          <Route path="announcements" element={<AdminAnnouncements />} />
          <Route path="contact" element={<AdminContactMessages />} />
          <Route path="reports-analytics" element={<AdminReports />} />
          <Route path="reports" element={<Navigate to="/admin/reports-analytics" replace />} />
          <Route path="settings" element={<AdminManageCampus />} />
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
          <Route path="my-classes" element={<TeacherModules />} />
          <Route path="my-classes/:id" element={<SharedModuleDetail />} />
          <Route path="student-register" element={<TeacherStudentRegister />} />
          <Route path="attendance" element={<TeacherAttendance />} />
          <Route path="enter-marks" element={<TeacherMarksManagement />} />
          <Route path="student-performance" element={<TeacherStudents />} />
          <Route path="student-performance/:id" element={<SharedStudentDetail />} />
          <Route path="early-warnings" element={<TeacherAnalysis />} />
          <Route path="parent-communication" element={<TeacherParents />} />
          <Route path="reports" element={<TeacherReports />} />
          <Route path="announcements" element={<TeacherAnnouncements />} />
          <Route path="profile" element={<Profile />} />
          {/* Legacy URL redirects to canonical sidebar paths */}
          <Route path="modules" element={<LegacyTeacherRedirect to="/teacher/my-classes" />} />
          <Route path="modules/:id" element={<LegacyTeacherRedirect to="/teacher/my-classes" />} />
          <Route path="marks" element={<LegacyTeacherRedirect to="/teacher/enter-marks" />} />
          <Route path="students" element={<LegacyTeacherRedirect to="/teacher/student-performance" />} />
          <Route path="students/:id" element={<LegacyTeacherRedirect to="/teacher/student-performance" />} />
          <Route path="analysis" element={<LegacyTeacherRedirect to="/teacher/early-warnings" />} />
          <Route path="parents" element={<LegacyTeacherRedirect to="/teacher/parent-communication" />} />
        </Route>

        {/* PARENT SECTION */}
        <Route
          path="/parent"
          element={
            <ProtectedRoute roles={[ROLES.PARENT]}>
              <ParentPortal />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}