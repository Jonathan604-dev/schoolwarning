import { ROLES, ROLE_LABELS } from "@/constants/roles";

const styles = {
  [ROLES.SUPER_ADMIN]: "bg-[color:var(--role-super)] text-white",
  [ROLES.CAMPUS_ADMIN]: "bg-[color:var(--role-admin)] text-white",
  [ROLES.TEACHER]: "bg-[color:var(--role-teacher)] text-white",
  [ROLES.PARENT]: "bg-primary text-primary-foreground",
};

export default function RoleBadge({ role }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${styles[role] || "bg-muted"}`}
    >
      {ROLE_LABELS[role] || role}
    </span>
  );
}