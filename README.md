# 🎓 Enhancing Parental Involvement through a Web and SMS-Based Early Warning System for Student Absenteeism and Poor Performance in NYAGATARE District at G.S NYAGATARE

[![Vite](https://img.shields.io/badge/Vite-7.3-646CFF?logo=vite&style=flat-square)](https://vitejs.dev)
[![React](https://img.shields.io/badge/React-19.0-61DAFB?logo=react&style=flat-square)](https://react.dev)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4.0-38B2AC?logo=tailwindcss&style=flat-square)](https://tailwindcss.com)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

An advanced, role-based analytical dashboard and Web & SMS early warning workspace engineered for **G.S NYAGATARE** in **NYAGATARE District, Rwanda**. The platform leverages real-time student activity data, attendance rates, academic marks, and parent communication to detect early warning signs and support student success.

---

## 🌟 Key Architecture & Workspaces

The platform is architected around **three custom workspaces** designed for specific academic and administrative personas at the G.S NYAGATARE Early Warning System:

### 👑 1. Super Admin Dashboard (University-Wide Control)
* **Scope**: Multi-campus administrative oversight (e.g., G.S NYAGATARE Main School, Musanze Campus).
* **Core Functions**:
  * System-wide AI student risk trend analysis.
  * Campus administrator provisioning and campus onboarding.
  * Audit logging, system settings, and global university announcements.

### 🏢 2. Campus Admin Dashboard (Campus Management)
* **Scope**: Contextualized, campus-specific operations.
* **Core Functions**:
  * Managing campus departments, academic modules, and teacher rosters.
  * Monitoring campus-wide attendance, compliance, and academic risk metrics.
  * Financial standing overview (correlating payment status with student retention).

### 👩‍🏫 3. Teacher Workspace (Direct Educator Control)
* **Scope**: Classroom management and student-level interventions.
* **Core Functions**:
  * Active student roster management and direct digital attendance marking.
  * Module-level student risk evaluation (early warnings for academic/attendance drops).
  * Direct communication and custom alerts for students needing immediate attention.

---

## 🛠️ The Tech Stack

Built using a premium, ultra-modern client-side development stack to guarantee immediate responsiveness and buttery-smooth user experiences:

* **Core Framework**: [React 19](https://react.dev) (SPA)
* **Build System**: [Vite](https://vite.dev) (High-speed module bundling)
* **Styling & Theme**: [Tailwind CSS v4.0](https://tailwindcss.com) (Modern CSS compiling, OKLCH fluid color palettes, and glassmorphism)
* **State Management**: [Zustand](https://github.com/pmndrs/zustand) (Super-lightweight, reactive global stores)
* **Routing**: [React Router DOM v7](https://reactrouter.com) (Declarative, client-side routing)
* **UI Components**: Radix UI primitives & custom utility libraries ([Sonner](https://sonner.emilkowal.ski/), [Lucide Icons](https://lucide.dev/), [Recharts](https://recharts.org/) for beautiful visual dashboards)

---

## 🎨 Premium Design System

The platform features a highly harmonious, accessible user interface optimized for professional systems. Styled entirely with modern **OKLCH** colors, the theme strictly adheres to the official colors of the **G.S NYAGATARE Early Warning System**:

* **Primary**: `oklch(0.58 0.22 27)` (G.S NYAGATARE Early Warning System Red)
* **Secondary**: `oklch(0.48 0.22 263)` (G.S NYAGATARE Early Warning System Blue)
* **High-Risk Indicators**: Vivid OKLCH Reds (`--risk-high`) to flag immediate student drop-out threat categories.
* **Low-Risk Indicators**: Safe OKLCH Greens (`--risk-low`) for stable profiles.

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
│   ├── hooks/             # Custom React Hooks (theme, browser tools)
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
   git clone https://github.com/Rogersho/kigali-student-insight.git gs-nyagatare-ews
   cd gs-nyagatare-ews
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
