# USER ROLES SPECIFICATION & IMPLEMENTATION PROMPT
## Project: Enhancing Parental Involvement through a Web and SMS-Based Early Warning System for Student Absenteeism and Poor Performance in NYAGATARE District at G.S. NYAGATARE

---

## PURPOSE OF THIS PROMPT
Act as a senior full-stack engineer updating the **G.S. NYAGATARE** codebase (`src/` + `backend/`) to implement **strict Role-Based Access Control (RBAC)** and dedicated user experiences for all **five user roles** defined in the project specification.

Keep the existing **Vite + React 19 + TailwindCSS + Zustand + Express + PostgreSQL / Local JSON Fallback** architecture intact, preserve the **G.S. NYAGATARE** branding and crest (`src/public/gsnLogo.png`), and enforce clean route/API authorization across every role.

---

## THE 5 USER ROLES AT A GLANCE

| # | Role Key (`ROLES.*`) | Display Name | Home Route | Account Requirement | Primary Purpose |
|---|---|---|---|---|---|
| 1 | `system_admin` (`SYSTEM_ADMIN`) | **System Administrator** | `/superadmin/dashboard` | Authenticated JWT | Platform governance, user accounts, roles, threshold config, security audit logs |
| 2 | `school_admin` (`SCHOOL_ADMIN`) | **School Administrator (Head Teacher)** | `/admin/dashboard` | Authenticated JWT | G.S. Nyagatare school-wide oversight, student/parent/teacher registries, warnings, SMS, reports |
| 3 | `teacher` (`TEACHER`) | **Class / Subject Teacher** | `/teacher/dashboard` | Authenticated JWT | Daily 4-state attendance, marks entry, class warning review, interventions, parent messaging |
| 4 | `parent` (`PARENT`) | **Parent / Guardian** | `/parent/dashboard` | Authenticated JWT | View linked children's attendance, marks, warnings, SMS history; submit absence reasons & feedback |
| 5 | `student` (`STUDENT` — Optional) | **Student (Optional)** | `/student-enrollment` | Student Code lookup (or optional login) | View own subject enrollment, timetable/classes, and personal academic summary |

---

## DETAILED ROLE DEFINITIONS & WORKSPACES

### 1. System Administrator (`SYSTEM_ADMIN`)
- **Who:** Technical IT administrator / system maintainer for G.S. Nyagatare.
- **Home Route:** `/superadmin/dashboard` (or `/system/dashboard`).
- **Workspace Routes:**
  - `/superadmin/dashboard` — System health, active user counts, platform KPIs, audit summary.
  - `/superadmin/admins` (→ extend to `/superadmin/users`) — Create, edit, suspend/activate, and reset passwords for **all** user accounts (`System Admin`, `School Admin`, `Teacher`, `Parent`).
  - `/superadmin/campuses` (→ school classes/sections configuration) — Manage G.S. Nyagatare academic structure (`Primary P1–P6`, `O-Level S1–S3`).
  - `/superadmin/settings` — Configure global attendance thresholds, consecutive-absence triggers, academic decline rules, SMS quiet hours, and phone-number masking policy.
  - `/superadmin/logs` — Security audit log of logins, password resets, attendance edits, warning dismissals, and SMS dispatches.
  - `/superadmin/reports` & `/superadmin/announcements` — System-wide monitoring & broadcasts.
- **Permissions & Restrictions:**
  - Full access to user provisioning, role assignment, threshold rules, and system logs.
  - Should **not** falsify daily teacher attendance sheets or edit student assessment marks directly (separation of duties).

---

### 2. School Administrator / Head Teacher (`SCHOOL_ADMIN`)
- **Who:** Head Teacher / Director of Studies at Groupe Scolaire Nyagatare.
- **Home Route:** `/admin/dashboard`.
- **Workspace Routes:**
  - `/admin/dashboard` — School-wide attendance rate, academic overview, active early warnings pending review, recent interventions, parental involvement metrics.
  - `/admin/students` & `/admin/students/:id` — Register/manage students (`fullName`, `regNo` e.g. `GSN-2026-001`, class, gender, academic year) and connect each learner to their Parent(s)/Guardian(s).
  - `/admin/parents` — Register/manage Parents & Guardians (`fullName`, relationship, `+250` phone number, preferred language `EN` / `RW`, SMS consent status, linked children).
  - `/admin/teachers` & `/admin/teachers/:id` — Manage teacher profiles and assign teachers to classes & subjects.
  - `/admin/campus` (→ Classes & Subjects) — Manage G.S. Nyagatare classes (`P5A`, `P6A`, `S1A`, `S2A`, `S3A`) and subjects.
  - `/admin/attendance` — Monitor school-wide daily attendance compliance and repeated absenteeism flags.
  - `/admin/analysis` — Review all Low / Medium / High early-warning signals across the school, oversee intervention completion, and approve outreach.
  - `/admin/notifications` — Send bulk or targeted English/Kinyarwanda SMS notifications to consented parents and audit delivery logs.
  - `/admin/announcements` & `/admin/feedback` — Publish school announcements and respond to parent feedback/meeting requests.
  - `/admin/reports` — Generate and export Attendance, Academic Performance, Early Warnings, SMS Delivery, and Parental Engagement reports.
- **Permissions & Restrictions:**
  - Full school operational control at G.S. Nyagatare.
  - Cannot modify low-level security/role definitions reserved for `SYSTEM_ADMIN`.
  - Respects `sms_consent` rules before sending SMS notifications.

---

### 3. Teacher (`TEACHER`)
- **Who:** Class Teachers and Subject Teachers at G.S. Nyagatare.
- **Home Route:** `/teacher/dashboard`.
- **Workspace Routes:**
  - `/teacher/dashboard` — Assigned classes/subjects, today's attendance status, learners flagged for teacher review, pending parent replies.
  - `/teacher/modules` & `/teacher/modules/:id` — View assigned classes and subjects.
  - `/teacher/students` & `/teacher/students/:id` — View learners in **assigned classes/subjects only** and their linked primary guardian contact (masked if configured, revealable with audit log).
  - `/teacher/attendance` — Record daily 4-state attendance (`Present`, `Absent`, `Late`, `Excused`) with optional reason.
  - `/teacher/marks` — Enter and update Quiz, CAT, Mid-Term, and End-of-Term assessment marks; review automatic totals, averages, and score trend drops.
  - `/teacher/analysis` — Review early-warning signals for assigned students (`New` → `Reviewed` → `Parent Notified` → `Resolved` or `Dismissed` with note), initiate supportive SMS alerts to guardians, and record follow-up interventions (`Parent meeting`, `Phone call`, `Academic support`, `Counseling referral`).
- **Permissions & Restrictions:**
  - Scoped strictly to **assigned classes/subjects** (enforced both in UI filters and backend `req.user.role === "TEACHER"` checks).
  - Cannot create/delete system users or alter school-wide threshold rules.
  - Warnings are advisory only — teachers review and decide human follow-up steps.

---

### 4. Parent / Guardian (`PARENT`)
- **Who:** Mother, Father, or Legal Guardian of one or more G.S. Nyagatare learners (using a smartphone web browser, while basic feature-phone parents receive SMS).
- **Home Route:** `/parent/dashboard`.
- **Workspace Routes (Mobile-First):**
  - `/parent/dashboard` — Overview cards for each linked child (attendance %, recent assessment average, active support alerts, recent school announcements) with **English / Kinyarwanda** language toggle.
  - `/parent/children/:id` — Detailed view of one child's daily attendance history, subject marks & trends, early-warning notices, and teacher intervention notes.
  - `/parent/notifications` — Log of SMS & portal notifications received from G.S. Nyagatare.
  - `/parent/messages` — Interactive communication form to:
    1. Submit an **Absence Explanation** for a specific missed day,
    2. Request a **Parent–Teacher Meeting**,
    3. Reply to a teacher warning or send general feedback.
  - `/parent/announcements` & `/parent/profile` — Read school notices and update preferred language (`EN` / `RW`) or SMS notification consent.
- **Permissions & Restrictions:**
  - **Strict Child Isolation:** A `PARENT` user can **only** access records of students linked via `student_guardian_links` (`linkedParentId`). Never expose data about other students, teachers' private records, or admin panels.
  - Read-only on attendance, marks, and warnings; write access restricted to absence explanations, parent feedback/replies, and personal language/consent settings.

---

### 5. Student — Optional (`STUDENT`)
- **Who:** Enrolled G.S. Nyagatare learner (optional role for self-service transparency).
- **Home Route:** `/student-enrollment` (verified by Student Code e.g. `GSN-2026-001`, or `/student/dashboard` if logged in).
- **Capabilities:**
  - Verify identity using Student Code (`reg_no`).
  - View enrolled class, term subjects, and assigned teachers.
  - View personal attendance summary and non-stigmatizing study progress indicators (if enabled by `SCHOOL_ADMIN` in system settings).
- **Permissions & Restrictions:**
  - Cannot view other learners' data, parent phone numbers, admin dashboards, or staff internal notes.

---

## TECHNICAL IMPLEMENTATION TASKS (ROLE LAYER ONLY)

1. **Frontend Role Constants & Routing (`src/constants/roles.js`, `src/App.jsx`):**
   - Define `ROLES = { SYSTEM_ADMIN: "system_admin", SCHOOL_ADMIN: "school_admin", TEACHER: "teacher", PARENT: "parent", STUDENT: "student" }` (keep backward-compatible aliases for `SUPER_ADMIN` / `CAMPUS_ADMIN` during migration if needed).
   - Map `ROLE_LABELS`, `ROLE_HOME`, and `ROLE_BADGE_STYLES`.
   - Wrap `/parent/*` in `<ProtectedRoute roles={[ROLES.PARENT]}>` with a dedicated `ParentLayout.jsx` (mobile-first bottom/top nav + EN/RW switcher).
2. **Route & UI Guards (`src/components/shared/ProtectedRoute.jsx`, `src/layouts/*.jsx`, `src/components/shared/Navbar.jsx`):**
   - Redirect unauthorized roles cleanly to their `ROLE_HOME` or `/forbidden` rather than silently failing.
   - Update global search and notification bell in `Navbar.jsx` for all roles (`SYSTEM_ADMIN`, `SCHOOL_ADMIN`, `TEACHER`, `PARENT`).
3. **Backend Auth, Seed Users & RBAC Middleware (`backend/middleware/auth.js`, `backend/config/initDb.js`, `backend/routes/localFallbackRouter.js`):**
   - Update `authorize(...roles)` to enforce case-insensitive or canonical role checks across all controllers.
   - Add parent-scoping helper so `PARENT` requests automatically filter `WHERE student_id IN (SELECT student_id FROM student_guardian_links WHERE parent_id = req.user.linked_parent_id)`.
   - Seed realistic G.S. Nyagatare demo credentials for all roles:
     - `sysadmin@gsnyagatare.rw` (`SYSTEM_ADMIN`)
     - `headteacher@gsnyagatare.rw` (`SCHOOL_ADMIN`)
     - `teacher@gsnyagatare.rw` (`TEACHER`)
     - `parent@gsnyagatare.rw` (`PARENT` linked to 2 children)
     - Optional student lookup code: `GSN-2026-001` (`STUDENT`)
4. **Login Page Role Experience (`src/pages/auth/Login.jsx`):**
   - Support standard email/password sign-in for all roles, quick demo sign-in helper cards (clearly marked as demo credentials), and a clean link to `/student-enrollment` for students.

---

## ROLE VERIFICATION CHECKLIST
- [ ] `SYSTEM_ADMIN` can manage users, thresholds, and logs, and is redirected cleanly from `/parent/*`.
- [ ] `SCHOOL_ADMIN` can manage students, parents, teachers, warnings, SMS, and reports.
- [ ] `TEACHER` sees **only** students/classes assigned to them (both UI & backend API return `403` on other classes).
- [ ] `PARENT` accesses `/parent/dashboard` and sees **only** their linked children (`403` on any unlinked student ID).
- [ ] `STUDENT` self-lookup at `/student-enrollment` verifies by Student Code without exposing any other student's records.
- [ ] `npx tsc --noEmit`, `npm run lint`, and `npm run build` pass with `0` errors.
