# 🎓 Enhancing Parental Involvement through a Web and SMS-Based Early Warning System for Student Absenteeism and Poor Performance in NYAGATARE District at G.S NYAGATARE

[![Vite](https://img.shields.io/badge/Vite-7.3-646CFF?logo=vite&style=flat-square)](https://vitejs.dev)
[![React](https://img.shields.io/badge/React-19.0-61DAFB?logo=react&style=flat-square)](https://react.dev)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4.0-38B2AC?logo=tailwindcss&style=flat-square)](https://tailwindcss.com)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

An advanced, role-based analytical dashboard and Web & SMS early warning workspace engineered for **G.S NYAGATARE** in **NYAGATARE District, Rwanda**. The platform leverages real-time student activity data, attendance rates, academic marks, and parent communication to detect early warning signs and support student success.

---

## 🌟 Key Architecture & Workspaces

The platform is architected around **three custom workspaces** designed for specific academic and administrative personas at **G.S NYAGATARE Secondary School** (`NYAGATARE District, Rwanda`):

### 👑 1. Super Admin
* **Scope**: Technical administration and platform-wide configuration for G.S NYAGATARE Secondary School.
* **Core Functions**:
  * User account provisioning (registering Head Teachers and secondary school Teachers), role & permission assignment, account activation/deactivation, and password resets.
  * SMS & Email notification gateway configuration and security/access-control policies.
  * Audit logging, system health monitoring, and platform-wide announcements.

### 🏫 2. Head Teacher
* **Scope**: Secondary school-wide educational leadership and monitoring at G.S NYAGATARE.
* **Core Functions**:
  * Registering and managing secondary school students, parents/guardians, teachers, classes, and subjects.
  * Monitoring school-wide daily attendance, academic marks across classes, repeated absences, and early-warning reports.
  * Reviewing teacher follow-up activities, approving school announcements, tracking parent engagement, configuring attendance/academic thresholds, and generating school reports.

### 👩‍🏫 3. Teacher at Secondary School
* **Scope**: Assigned classes and subjects management and learner-level support.
* **Core Functions**:
  * Viewing assigned classes, subjects, and enrolled students (strictly scoped to assigned responsibilities).
  * Recording daily student attendance (`Present`, `Absent`, `Late`, `Excused`), updating authorized records, and entering CAT & examination marks.
  * Reviewing early warnings before parent SMS notifications, logging parent calls/meetings, responding to parent feedback, and exporting class/subject reports.

---

## 🛠️ The Tech Stack

Built using a premium, ultra-modern client-side development stack to guarantee immediate responsiveness and buttery-smooth user experiences:

* **Core Framework**: [React 19](https://react.dev) (SPA)
* **Build System**: [Vite](https://vite.dev) (High-speed module bundling)
* **Styling & Theme**: [Tailwind CSS v4.0](https://tailwindcss.com) (Modern CSS compiling, OKLCH fluid color palettes, and glassmorphism)
* **State Management**: [Zustand](https://github.com/pmndrs/zustand) (Super-lightweight, reactive global stores)
* **Routing**: [React Router DOM v7](https://reactrouter.com) (Declarative, client-side routing)
* **UI Components**: Own components with ([Sonner](https://sonner.emilkowal.ski/), [Lucide Icons](https://lucide.dev/), [Recharts](https://recharts.org/) for beautiful visual dashboards)

---

## 🎨 Premium Design System

The platform features a highly harmonious, accessible user interface optimized for **G.S NYAGATARE Secondary School**. Styled with modern **OKLCH** colors matching the official school crest:

* **Primary**: Royal Cobalt Blue (`--primary`, `#1453B8`)
* **Secondary**: Emerald Green (`--secondary`, `#0D9448`)
* **High-Risk Indicators**: Vivid OKLCH Reds (`--risk-high`) to flag immediate student absenteeism or academic warning categories.
* **Low-Risk Indicators**: Emerald Greens (`--risk-low`) for stable profiles.

Both **Light Mode** and **Sleek Dark Mode** are supported natively and seamlessly toggle state-wide.

---

## 📂 Project Structure

A clean, modular, and highly scalable directory design:

```text
gs-nyagatare-ews/
├── .vscode/               # Workspace-specific VS Code linting rules
├── public/                # Static public assets
├── src/
│   ├── components/        # Reusable UI components (shared & feature-specific)
│   ├── constants/         # Roles, status codes, and environment variables
│   ├── layouts/           # Page wrappers (SuperAdmin, Admin, Teacher)
│   ├── lib/               # Third-party configurations & utilities
│   ├── pages/             # Page screens (Dashboard, Campuses, Auth, etc.)
│   ├── stores/            # Global Zustand state stores (e.g. authStore)
│   ├── App.jsx            # Routing configurations and main app shell
│   ├── main.tsx           # Standard React SPA hydration entry point
│   └── styles.css         # Tailwind compiler & OKLCH token configurations
├── index.html             # Document root entry
├── package.json           # Scripts and clean package configuration
├── tsconfig.json          # TypeScript path settings
└── vite.config.ts         # Standard Vite React compiler configuration
```

---

## 🚀 Getting Started

To get a local development copy up and running, follow these simple steps:

### Prerequisites
Make sure you have [Node.js](https://nodejs.org) (v18+ recommended) and `npm` installed.

### Installation
1. Clone the repository to your local workspace:
   ```bash
   git clone https://github.com/Jonathan604-dev/schoolwarning.git
   cd schoolwarning
   ```

2. Install the clean project dependencies:
   ```bash
   npm install
   ```

3. Launch the hot-reloading development server:
   ```bash
   npm run dev
   ```
   Open your browser to `http://localhost:5173` to explore the workspace!

### Running Linter
Check and maintain clean code guidelines:
```bash
npm run lint
```

---

## 🛡️ License

Distributed under the MIT License. See `LICENSE` for more information.

---

*Engineered with precision for the G.S NYAGATARE Early Warning System.*


## Parent portal, enrollment PINs and SMS

* **Enrollment PINs:** Admin > Students > *Enrollment PINs* downloads a CSV with a 6-digit PIN per student. PINs are stored hashed and shown only once. Changing `JWT_SECRET` invalidates all PINs.
* **Parent portal:** Admin > Parents > *Login* creates (or resets) a parent's account. Parents sign in with their phone number. Children whose parent records share that number appear in the same account.
* **SMS:** set `AT_USERNAME` and `AT_API_KEY` (Africa's Talking) in `backend/.env`; use `AT_USERNAME=sandbox` for testing. Without them, alerts are logged as "not configured" and nothing is sent. SMS waits during the quiet hours set in Settings.
* **Settings and permissions:** System Administrator > *Settings* (messages, passwords, sign-out time, warning limits, maintenance) and *Permissions* (what the Head Teacher and teachers may do). The server checks them on every action.
* **School terms:** Admin > Settings > *School Terms*. Add the terms, then start the current one. Attendance and marks belong to a term by their date, so starting a new term keeps the old results.
* **Move classes up:** Admin > *Move Classes Up*. First start Term 1 of the new academic year, and make sure the next classes exist. Choose move, repeat or leave for each student. Every move can be undone.
* **Absence messages:** when a teacher saves attendance, the parent of each absent student gets an SMS and an email. From the second day absent in the same term, the parent is asked to come to school. The attendance page shows live if each message was sent, and why not.
* **Extra support:** the marks page and the Early Warnings page list students below the pass limit or falling fast, with the final exam mark they need.
* **Parent contacts:** administrators and teachers (own classes only): *Parents* > *Add parent contacts from a list* fills in a whole class from a CSV file.
* **Tests:** `cd backend && npm test` runs against temporary data and a fake SMS provider.
* **Storage:** with `DATABASE_URL` empty, data is in `backend/.local-db.json`. With it set, the same data is in the PostgreSQL table `app_state`, and every feature works. The older tables are not used or changed (`STORAGE_MODE=relational` still runs the older, limited routes).
* **Move data to PostgreSQL:** `cd backend && npm run db:import` (refuses to overwrite existing data). `npm run db:export` saves a copy to a private file. The database also keeps the last 14 daily backups in `app_state_backups`.
