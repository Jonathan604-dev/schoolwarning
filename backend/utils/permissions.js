/**
 * What each role may do. The System Administrator can always do everything.
 * A person may do something when their role allows it (the matrix) AND it was not
 * removed from their own account.
 */
export const PERMISSION_CATALOG = [
  { key: "REGISTER_STUDENTS", label: "Register, edit and remove students", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "MANAGE_PARENTS", label: "Add and edit parent contacts", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "MANAGE_CLASSES", label: "Add, edit and delete classes", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "MANAGE_TEACHERS", label: "Add, edit and remove teachers", roles: ["CAMPUS_ADMIN"] },
  { key: "MANAGE_SCHOOL_SETUP", label: "Manage terms, departments, warning limits and moving classes up", roles: ["CAMPUS_ADMIN"] },
  { key: "RECORD_DAILY_ATTENDANCE", label: "Record attendance", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "ENTER_ACADEMIC_MARKS", label: "Enter marks", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "VIEW_EARLY_WARNINGS", label: "Open the early warning pages", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "RECORD_INTERVENTIONS", label: "Record follow-up and support", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "TRIGGER_PARENT_SMS", label: "Send messages to parents", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "PUBLISH_ANNOUNCEMENTS", label: "Write announcements", roles: ["CAMPUS_ADMIN", "TEACHER"] },
  { key: "VIEW_SCHOOL_REPORTS", label: "Open the report pages", roles: ["CAMPUS_ADMIN", "TEACHER"] },
];

/** Given to one teacher at a time, never to the whole role. */
export const ACCESS_ALL_CLASSES = "ACCESS_ALL_CLASSES";

export const permissionsForRole = (role) =>
  PERMISSION_CATALOG.filter((p) => p.roles.includes(String(role || "").toUpperCase())).map((p) => p.key);

export const DEFAULT_ROLES_MATRIX = [
  {
    role: "CAMPUS_ADMIN",
    label: "School Administrator (Head Teacher)",
    scope: "Students, parents, teachers, classes, terms, warnings and reports for the whole school",
    permissions: permissionsForRole("CAMPUS_ADMIN"),
  },
  {
    role: "TEACHER",
    label: "Teacher",
    scope: "Attendance, marks, warnings and parents of their own classes",
    permissions: permissionsForRole("TEACHER"),
  },
];

/** Keeps only known roles and permissions, so a bad request cannot store anything else. */
export const cleanMatrix = (matrix) =>
  DEFAULT_ROLES_MATRIX.map((base) => {
    const wanted = (Array.isArray(matrix) ? matrix : []).find((r) => r?.role === base.role);
    if (!Array.isArray(wanted?.permissions)) return base;
    return { ...base, permissions: base.permissions.filter((key) => wanted.permissions.includes(key)) };
  });

export const cleanUserPermissions = (role, permissions) => {
  const allowed = permissionsForRole(role);
  if (role === "TEACHER") allowed.push(ACCESS_ALL_CLASSES);
  return allowed.filter((key) => permissions.includes(key));
};

export const effectivePermissions = (db, user) => {
  if (user?.role === "PARENT") return ["VIEW_OWN_CHILDREN"];
  if (user?.role === "SUPER_ADMIN") return PERMISSION_CATALOG.map((p) => p.key);
  const forRole = cleanMatrix(db.rolesMatrix).find((r) => r.role === user?.role)?.permissions || [];
  const own = Array.isArray(user?.permissions) ? user.permissions : [...forRole];
  const result = forRole.filter((key) => own.includes(key));
  if (user?.role === "TEACHER" && own.includes(ACCESS_ALL_CLASSES)) result.push(ACCESS_ALL_CLASSES);
  return result;
};

export const DATA_VERSION = 3;

// Written by the first version as examples. Only exact copies are removed, never something the school wrote.
const EXAMPLE_NOTICES = {
  "ann-1": "Term 2 Parent-Teacher Support Meetings",
  "ann-2": "Mathematics Remedial Clinic for Senior 1",
};
const EXAMPLE_LOGS = ["log-init-1", "log-init-2"];
const EXAMPLE_CONTACTS = ["https://gsnyagatare.rw", "info@gsnyagatare.rw", "nyagatare@gsnyagatare.rw"];

const removeExamples = (db) => {
  if (db.announcements) db.announcements = db.announcements.filter((a) => EXAMPLE_NOTICES[a.id] !== a.title);
  if (db.auditLogs) db.auditLogs = db.auditLogs.filter((l) => !EXAMPLE_LOGS.includes(l.id));
  for (const place of [db.contactInfo, ...(db.campuses || [])]) {
    for (const key of ["website", "email"]) if (EXAMPLE_CONTACTS.includes(place?.[key])) place[key] = "";
  }
};

/**
 * One-time clean-up of data saved by older versions. Returns true when db was changed.
 */
export const upgradeSavedData = (db) => {
  const from = Number(db.permissionsVersion) || 0;
  if (from >= DATA_VERSION) return false;
  if (from < 2) {
    // The first permission lists were only decoration and missed things every teacher does.
    // Start again from what each role could really do.
    db.rolesMatrix = DEFAULT_ROLES_MATRIX;
    for (const user of db.users || []) {
      if (user.role === "PARENT") continue;
      const allClasses = user.role === "TEACHER" && (user.permissions || []).includes(ACCESS_ALL_CLASSES);
      user.permissions = [...permissionsForRole(user.role), ...(allClasses ? [ACCESS_ALL_CLASSES] : [])];
    }
  }
  removeExamples(db);
  db.permissionsVersion = DATA_VERSION;
  return true;
};
