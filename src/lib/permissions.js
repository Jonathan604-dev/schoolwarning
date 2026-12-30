/** Pages that need a permission. The server checks every save as well. */
const PAGES = {
  "/admin/move-up": "MANAGE_SCHOOL_SETUP",
  "/admin/early-warnings": "VIEW_EARLY_WARNINGS",
  "/admin/reports-analytics": "VIEW_SCHOOL_REPORTS",
  "/teacher/student-register": "REGISTER_STUDENTS",
  "/teacher/attendance": "RECORD_DAILY_ATTENDANCE",
  "/teacher/enter-marks": "ENTER_ACADEMIC_MARKS",
  "/teacher/early-warnings": "VIEW_EARLY_WARNINGS",
  "/teacher/reports": "VIEW_SCHOOL_REPORTS",
};

/** Sessions saved before permissions existed have no list; the server still decides. */
export const mayOpen = (user, path) => {
  const need = PAGES[path.replace(/\/$/, "")];
  return !need || !Array.isArray(user?.permissions) || user.permissions.includes(need);
};
