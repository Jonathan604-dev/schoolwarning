export const ROLES = {
  SUPER_ADMIN: "super_admin",
  CAMPUS_ADMIN: "campus_admin",
  TEACHER: "teacher",
  PARENT: "parent",
};

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: "System Administrator",
  [ROLES.CAMPUS_ADMIN]: "School Administrator (Head Teacher)",
  [ROLES.TEACHER]: "Teacher",
  [ROLES.PARENT]: "Parent / Guardian",
};

export const ROLE_HOME = {
  [ROLES.SUPER_ADMIN]: "/superadmin/dashboard",
  [ROLES.CAMPUS_ADMIN]: "/admin/dashboard",
  [ROLES.TEACHER]: "/teacher/dashboard",
  [ROLES.PARENT]: "/parent",
};