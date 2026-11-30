# 🎓 G.S NYAGATARE — Web & SMS Early Warning System
## Enhancing Parental Involvement through a Web and SMS-Based Early Warning System for Student Absenteeism and Poor Performance in NYAGATARE District at G.S NYAGATARE
### Comprehensive Project Report: Design, Architecture, and Implementation

---

## TABLE OF CONTENTS
1. **PART I: NON-TECHNICAL REPORT (BUSINESS & OPERATIONS)**
   - 1.1 Executive Summary
   - 1.2 Strategic Vision & Problem Statement
   - 1.3 Stakeholders & Role-Based Workspaces
   - 1.4 Core Business Workflows & The Counseling Loop
   - 1.5 Future Roadmap & Operational Expansion
2. **PART II: TECHNICAL REPORT (SYSTEMS & SOFTWARE ENGINEERING)**
   - 2.1 System Architecture & Tech Stack Breakdown
   - 2.2 Database Schema & Logical Data Model
   - 2.3 Backend API & WebSocket Engineering
   - 2.4 Frontend Engineering, Zustand State, & Styling Design System
   - 2.5 The Dual AI Risk Engine & Memory Cache Management
   - 2.6 Deployment Pipeline & Operational Keep-Alive Strategy

---

# PART I: NON-TECHNICAL REPORT (BUSINESS & OPERATIONS)

## 1.1 Executive Summary
In the modern higher education landscape, student retention is a critical indicator of institutional health, academic quality, and financial stability. At the G.S NYAGATARE — Early Warning System, managing student success across multiple campuses requires a proactive, structured, and intelligent approach. The **G.S NYAGATARE Early Warning System — Student Insight & Dropout Retention Platform** is an enterprise-grade digital workspace engineered to identify at-risk students, coordinate institutional interventions, and improve overall graduation rates.

This platform bridges the gap between raw student data (academic marks, daily lecture attendance, disciplinary records, and financial standing) and administrative decision-making. By applying weighted deterministic metrics and advanced Large Language Model (LLM) heuristics, the platform automatically flags students in high-risk categories. These flags are delivered to educators and administrators through customized, role-based dashboards, allowing them to initiate targeted counseling and academic remedies before a student decides to drop out.

### Key Outcomes:
* **Proactive Interventions:** Transitioning from reactive, post-semester academic reviews to live, module-level warnings.
* **Unified Administrative Oversight:** Providing centralized management of campuses, departments, modules, teachers, and student profiles.
* **Role-Based Workspaces:** Contextualized environments tailored to the duties of Super Admins, Campus Admins, and Teachers.
* **Open Accessibility:** A public enrollment portal where students can securely view and update their module selection matching their academic Year.

---

## 1.2 Strategic Vision & Problem Statement
Higher education institutions globally face a common challenge: student attrition. At the G.S NYAGATARE Early Warning System, which operates multiple campuses (including the G.S NYAGATARE Main School, Musanze Campus, and Huye Campus), managing student tracking is complex due to decentralized systems. 

### The Attrition Challenge:
When a student withdraws, it is rarely due to a single event. Typically, it is a gradual process marked by early behavioral indicators:
1. **Attendance Drops:** Missing early-morning lectures or practical labs.
2. **Grade Decline:** Failing or missing Continuous Assessment Tests (CATs) or midterm modules.
3. **Financial Hardship:** Gradual delays in tuition payments (reflected in low Fees Paid percentages).
4. **Disciplinary Incidents:** Drops in class conduct and engagement.

Historically, these signals remained isolated in separate silos: attendance in physical rosters, grades in spreadsheets, and tuition logs in billing software. By the time a student's risk profile became clear, they had often already dropped out.

### The Strategic Solution:
The Student Insight platform integrates these diverse variables into a unified student profile. This unified data is then processed through an early warning system. By correlating tuition payments with attendance patterns, the university can separate academic struggles from financial challenges, enabling specialized support for each student's needs.

---

## 1.3 Stakeholders & Role-Based Workspaces
The system defines four core user personas, each with permissions structured to protect student privacy while enabling team coordination.

```
                  ┌─────────────────────────────────────────┐
                  │          Super Administrator            │
                  │   (Global Oversight & System Config)    │
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────▼────────────────────┐
                  │           Campus Administrator          │
                  │  (Campus-Specific Roster & Operations)  │
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────▼────────────────────┐
                  │                 Teacher                 │
                  │   (Lecture Management & Interventions)  │
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────▼────────────────────┐
                  │                 Student                 │
                  │        (Self-Enrollment Portal)         │
                  └─────────────────────────────────────────┘
```

### 👑 1. Super Administrator (University-wide Oversight)
* **Target Audience:** Vice-Chancellors, Registrar-Generals, and Global System Admins.
* **Oversight:** Full access to all campuses, global university indicators, audit logs, and settings.
* **Key Tasks:**
  * Provisioning new campuses and assigning Campus Admins.
  * Monitoring system-wide risk trends and campus performance rankings.
  * Reviewing global system logs to maintain administrative accountability.
  * Broadcasting university-wide policy announcements.

### 🏢 2. Campus Administrator (Campus Management)
* **Target Audience:** Campus Directors, Deans, and Department Heads.
* **Oversight:** Limited to the administrator's assigned campus (e.g., G.S NYAGATARE Main School).
* **Key Tasks:**
  * Managing campus departments (Computer Science, Business Administration, etc.).
  * Adding modules and scheduling rosters.
  * Registering and managing teacher profiles.
  * Overseeing campus compliance, attendance averages, and student financial standing.
  * Initiating campus-specific alerts and announcements.

### 👩‍🏫 3. Teacher Workspace (Direct Educator Control)
* **Target Audience:** Lecturers, Module Leads, and Tutors.
* **Oversight:** Limited to modules taught by the specific instructor.
* **Key Tasks:**
  * Recording student attendance.
  * Inputting and updating CAT and exam grades.
  * Evaluating module-level risk indicators.
  * Accessing student profiles to schedule academic remedies.
  * Customizing alert triggers for students requiring support.

### 🎓 4. Public Student Enrollment
* **Target Audience:** Enrolled G.S NYAGATARE Early Warning System students.
* **Oversight:** Accessible via secure Registration Number or Student ID check (no account creation required).
* **Key Tasks:**
  * Verifying personal details and department alignment.
  * Reviewing and selecting modules for the current academic semester.
  * Enrolling in modules matching the student's academic level (e.g., Year 1, Year 2).

---

## 1.4 Core Business Workflows & The Counseling Loop
The primary business value of the platform is realized through a standardized, four-step feedback loop: **Detect, Evaluate, Intervene, and Resolve**.

```
  ┌─────────────────┐       ┌─────────────────┐       ┌─────────────────┐       ┌─────────────────┐
  │   1. DETECT     │       │   2. EVALUATE   │       │  3. INTERVENE   │       │   4. RESOLVE    │
  │                 │       │                 │       │                 │       │                 │
  │ Attendance/CAT  │ ───>  │ AI Risk Profile │ ───>  │ Action Dispatch │ ───>  │  Risk Level     │
  │ Metrics Drop    │       │ & Context Logs  │       │ (Wellness/Tut)  │       │  Normalizes     │
  └─────────────────┘       └─────────────────┘       └─────────────────┘       └─────────────────┘
```

1. **Detection (Automated Risk Flagging):**
   A student's attendance drops below 80%, or a low CAT mark is recorded. The system's rules engine automatically updates the student's status to **Medium** or **High** risk.
2. **Evaluation (Contextual Analysis):**
   The teacher or campus admin opens the student's detail profile. The dashboard displays a consolidated view of academic performance, payment history, disciplinary records, and AI-generated insights. The AI module highlights the key factors behind the risk level (e.g., *“High risk due to 55% attendance, though grades remain passing at 72%.”*).
3. **Intervention (Action Dispatch):**
   The educator initiates an intervention directly from the student's profile. The system records the counseling log, scheduling activities such as:
   * *Academic Tutoring* (for grade-related issues)
   * *Financial Advising* (for tuition payment delays)
   * *Welfare Check-in* (for attendance and behavioral drops)
4. **Resolution (Monitoring & Update):**
   As the student attends tutoring or settles tuition payments, their grades and records are updated. The risk engine re-evaluates the profile, lowering the risk flag back to **Low** status.

---

## 1.5 Future Roadmap & Operational Expansion
To scale the platform's impact, the G.S NYAGATARE Early Warning System can expand into the following areas:

* **Biometric Attendance Integration:**
  Integrating physical biometric logs (e.g., fingerprint or facial scanners at lecture halls) directly with the Express API. This removes manual attendance entry and provides real-time attendance tracking.
* **LMS Integration:**
  Connecting with existing learning management systems (e.g., Moodle) to automatically sync online activity, assignment submissions, and forum participation.
* **Student-Facing Mobile Dashboard:**
  A mobile application for students to track their attendance, check grade breakdowns, review tuition payments, and receive direct notifications from lecturers.
* **Financial Payment Integration:**
  Connecting the student table to bank API endpoints (e.g., MTN Mobile Money, BK Portal) to automatically update tuition balances.
* **Predictive AI Modeling:**
  Transitioning from heuristic rules to custom machine learning models trained on historical G.S NYAGATARE data, improving risk prediction accuracy based on local student profiles.

---

# PART II: TECHNICAL REPORT (SYSTEMS & SOFTWARE ENGINEERING)

## 2.1 System Architecture & Tech Stack Breakdown
The system uses a decoupled, three-tier architecture designed to be lightweight and responsive:

```
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                                CLIENT TIER                              │
  │                                                                         │
  │                      Vite + React 19 SPA (Frontend)                     │
  │   ┌───────────────────┐    ┌───────────────────┐   ┌─────────────────┐  │
  │   │   Zustand Store   │    │   Tailwind v4.0   │   │ Socket.io Client│  │
  │   └───────────────────┘    └───────────────────┘   └─────────────────┘  │
  └────────────────────────────────────┬────────────────────────────────────┘
                                       │
                               HTTPS / WSS Protocols
                                       │
  ┌────────────────────────────────────▼────────────────────────────────────┐
  │                               APPLICATION TIER                          │
  │                                                                         │
  │                    Node.js + Express API Server (Backend)               │
  │   ┌───────────────────┐    ┌───────────────────┐   ┌─────────────────┐  │
  │   │  JSON Web Tokens  │    │  In-Memory Cache  │   │  Socket.io Server│ │
  │   └───────────────────┘    └───────────────────┘   └─────────────────┘  │
  └──────────────────┬──────────────────────────────────────┬───────────────┘
                     │                                      │
                     │ PostgreSQL                           │ HTTPS Chat Completions
                     │ Connection                           │ API
  ┌──────────────────▼──────────────────────┐        ┌──────▼───────────────┐
  │                DATA TIER                │        │     EXTERNAL TIER    │
  │                                         │        │                      │
  │         Neon PostgreSQL Database        │        │   Groq Cloud API     │
  │        (Serverless, SSL Secured)        │        │ (Llama-3-8b-8192)    │
  └─────────────────────────────────────────┘        └──────────────────────┘
```

### Frontend Stack Details:
* **React 19:** Leverages modern hydration, concurrent rendering, and clean component structures.
* **Vite:** High-speed development bundler that provides fast hot-reloads and optimized production builds.
* **Zustand (v5.0):** Lightweight state management that updates the UI in real-time across dashboard views without the boilerplate of Redux.
* **React Router DOM v7:** Manages client-side routing, protected paths, and role-based access control.
* **Tailwind CSS v4.0:** Utilizes modern compiling, utility styling, and native OKLCH theme variables for consistent visual hierarchy in light and dark modes.
* **Recharts:** Operates directly on React primitives to render SVG charts for monitoring monthly retention trends.
* **Socket.io-Client:** Listens for backend update broadcasts to refresh the active workspace's state in real-time.

### Backend Stack Details:
* **Node.js (ES Modules):** Clean JavaScript execution utilizing standard `import/export` syntax.
* **Express.js (v4.21):** Handles REST routing, input validation, and controller mapping.
* **Socket.io (v4.8):** Manages open WebSocket connections to push database updates to connected clients.
* **pg (node-postgres v8.20):** Native PostgreSQL client supporting pooled queries and SSL connections for serverless environments.

### Database & External Services:
* **Neon PostgreSQL:** Serverless database providing connection scaling and high availability.
* **Groq Cloud API:** Provides high-throughput access to the `llama3-8b-8192` model, powering the student risk analysis engine.

---

## 2.2 Database Schema & Logical Data Model
The PostgreSQL schema uses primary keys, unique indices, foreign key references, and cascade triggers to maintain data integrity across campuses.

```mermaid
erDiagram
    users {
        VARCHAR_50 id PK
        VARCHAR_100 name
        VARCHAR_150 email UK
        VARCHAR_255 password_hash
        VARCHAR_50 role
        VARCHAR_100 campus
        VARCHAR_100 department
        VARCHAR_50 phone
        VARCHAR_255 avatar_url
        BOOLEAN is_first_login
        TIMESTAMP created_at
    }

    campuses {
        VARCHAR_50 id PK
        VARCHAR_150 name
        VARCHAR_50 code UK
        VARCHAR_200 location
        VARCHAR_50 phone
        VARCHAR_150 email
        VARCHAR_255 website
        TEXT description
        VARCHAR_50 status
        VARCHAR_50 admin_id FK
        DATE established
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    departments {
        VARCHAR_50 id PK
        VARCHAR_150 name
        VARCHAR_50 code UK
        VARCHAR_150 head
        VARCHAR_100 campus
        TIMESTAMP created_at
    }

    modules {
        VARCHAR_50 id PK
        VARCHAR_50 code UK
        VARCHAR_150 name
        VARCHAR_100 department
        INTEGER enrolled
        NUMERIC avg_attendance
        NUMERIC avg_grade
        INTEGER at_risk
        VARCHAR_50 semester
        NUMERIC max_cat
        NUMERIC max_exam
        VARCHAR_50 level
        VARCHAR_50 created_by FK
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    students {
        VARCHAR_50 id PK
        VARCHAR_100 name
        VARCHAR_150 email UK
        VARCHAR_100 department
        NUMERIC attendance
        NUMERIC avg_grade
        VARCHAR_50 risk_level
        NUMERIC confidence_score
        VARCHAR_50 module_id FK
        NUMERIC cat_mark
        NUMERIC exam_mark
        VARCHAR_50 discipline
        VARCHAR_50 level
        VARCHAR_50 reg_no UK
        TEXT ai_description
        TEXT ai_recommendations
        INTEGER discipline_score
        INTEGER fees_paid_percent
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    student_enrollments {
        VARCHAR_50 id PK
        VARCHAR_50 student_id FK
        VARCHAR_50 module_id FK
        TIMESTAMP created_at
    }

    interventions {
        VARCHAR_50 id PK
        VARCHAR_50 student_id FK
        VARCHAR_100 type
        TEXT note
        VARCHAR_50 status
        DATE date
        TIMESTAMP created_at
    }

    retention_monthly_trends {
        SERIAL id PK
        VARCHAR_20 month
        NUMERIC retention_rate
        INTEGER high_risk_flags
    }

    users ||--o| campuses : "manages"
    users ||--o| modules : "teaches"
    campuses ||--o{ departments : "contains"
    modules ||--o{ students : "links primary"
    students ||--o{ student_enrollments : "enrolls"
    modules ||--o{ student_enrollments : "has"
    students ||--o{ interventions : "undergoes"
```

### Table Definitions & Data Integrity Rules:
1. **`users`:** Holds user profiles for administrators and teachers.
   * `email` is enforced as unique.
   * `is_first_login` defaults to `TRUE` to prompt password changes on initial access.
2. **`modules`:** Academic courses scheduled at the university.
   * `created_by` references `users.id` with `ON DELETE SET NULL`.
   * Enforces average calculations (`avg_attendance`, `avg_grade`) as decimal fields.
3. **`students`:** The primary table for retention metrics.
   * `reg_no` is unique.
   * Holds performance metrics (`attendance`, `avg_grade`, `cat_mark`, `exam_mark`) along with behavior logs (`discipline_score`) and financial status (`fees_paid_percent`).
   * Caches AI outputs (`ai_description`, `ai_recommendations`) in text/JSON formats to optimize system performance.
4. **`student_enrollments`:** A junction table supporting many-to-many relationships.
   * Configures a unique composite key index `UNIQUE(student_id, module_id)` to prevent duplicate course registrations.
5. **`interventions`:** Tracks advising history and support services.
   * Linked to `students.id` via `ON DELETE CASCADE`.

---

## 2.3 Backend API & WebSocket Engineering
The backend is structured into clean layers that handle routing, middleware, database logic, and services.

```text
backend/
├── config/
│   ├── db.js             # Neon PG client setup
│   └── initDb.js         # Schema creation and seed script
├── controllers/          # Request/response logic
│   ├── authController.js
│   ├── studentController.js
│   └── campusController.js
├── middleware/           # Security, roles, and error handlers
│   ├── auth.js
│   └── errorHandler.js
├── routes/               # API endpoint routing
│   ├── authRoutes.js
│   └── studentRoutes.js
├── services/             # Core business logic services
│   ├── aiService.js
│   └── riskAnalysisService.js
├── utils/
│   └── cache.js          # In-memory cache implementation
└── server.js             # HTTP and Socket.io server initialization
```

### Authentication & Authorization Middleware:
Secure endpoint access is enforced using JSON Web Tokens (JWT) inside [auth.js](file:///c:/Users/HODALI%20ROGER/Documents/ukDroputretention/backend/middleware/auth.js):

```javascript
// Protect routes - Verifies JWT in Authorization Header
export const protect = (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    token = req.headers.authorization.split(" ")[1];
  }
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Not authorized to access this resource. No token provided.",
    });
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "uk_retention_secret");
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Not authorized. Token verification failed or expired.",
    });
  }
};

// Restrict access to specific roles
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role '${req.user?.role || "unknown"}' is not authorized to access this route.`,
      });
    }
    next();
  };
};
```

### Real-Time Update Broadcasting:
To ensure dashboards update immediately without requiring manual browser refreshes, the application integrates `Socket.io` directly into the database lifecycle events.
When a student record is updated, the controller fetches the new details and broadcasts a real-time event:

```javascript
// Emit real-time DB change event via Socket.io
const io = req.app.get("io");
if (io) {
  io.emit("db_change", { 
    type: "student_change", 
    action: "update", 
    data: updatedStudent 
  });
}
```

Connected frontend clients listen for this event and trigger UI updates automatically.

---

## 2.4 Frontend Engineering, Zustand State, & Styling Design System
The frontend is built as a single-page application focused on high performance and clean UI interactions.

### Component Structure:
```text
src/
├── components/           # Reusable UI components
│   ├── ui/               # Radix UI primitives (Dialog, Tabs, Slider)
│   └── shared/           # Sidebar, Navbar, ThemeToggle
├── layouts/              # Core layout shells
│   ├── SuperAdminLayout  # Global navigation sidebar
│   ├── AdminLayout       # Campus navigation sidebar
│   └── TeacherLayout     # Teacher classroom sidebar
├── pages/                # Workspace views
│   ├── auth/             # Login and ChangePassword
│   ├── shared/           # Profile, StudentDetail, Enrollment
│   ├── superadmin/       # Campuses, Admins, Logs, Settings
│   ├── admin/            # Modules, Teachers, Analytics, Reports
│   └── teacher/          # MarksManagement, Attendance, Students
├── stores/               # Zustand global state stores
│   ├── authStore.js
│   └── studentStore.js
├── App.jsx               # Route settings and security wrapper
└── styles.css            # Tailwind 4 & custom design configurations
```

### Global State Management (Zustand):
Zustand is used to manage application state globally, handling user login details, student lists, module data, and real-time alerts. Below is the configuration for the authentication store:

```javascript
import { create } from "zustand";

export const useAuthStore = create((set) => ({
  user: JSON.parse(localStorage.getItem("uk_user")) || null,
  token: localStorage.getItem("uk_token") || null,
  isAuthenticated: !!localStorage.getItem("uk_token"),
  
  login: (user, token) => {
    localStorage.setItem("uk_user", JSON.stringify(user));
    localStorage.setItem("uk_token", token);
    set({ user, token, isAuthenticated: true });
  },
  
  logout: () => {
    localStorage.removeItem("uk_user");
    localStorage.removeItem("uk_token");
    set({ user: null, token: null, isAuthenticated: false });
  },
  
  updateUser: (updatedUser) => {
    localStorage.setItem("uk_user", JSON.stringify(updatedUser));
    set({ user: updatedUser });
  }
}));
```

### Visual Design System (Tailwind CSS v4.0 & OKLCH Theme):
The user interface uses the official colors of the **G.S NYAGATARE Early Warning System** (Blue and Red) structured using OKLCH color spaces. This ensures consistent color presentation and contrast levels across both light and dark modes:

```css
:root {
  --radius: 0.625rem;
  /* Brand Tokens */
  --primary: oklch(0.48 0.22 263);             /* UK Blue */
  --secondary: oklch(0.58 0.22 27);            /* UK Red */
  
  /* Status Colors */
  --risk-high: oklch(0.58 0.22 27);            /* Red alert */
  --risk-medium: oklch(0.78 0.16 75);          /* Amber caution */
  --risk-low: oklch(0.65 0.17 150);           /* Green stable */
  
  --background: oklch(1 0 0);                  /* Bright background */
  --foreground: oklch(0.17 0.02 260);          /* High contrast text */
  --card: oklch(1 0 0);
  --border: oklch(0.929 0.013 255.508);
}

.dark {
  --background: oklch(0.16 0.015 260);         /* Matte dark gray */
  --foreground: oklch(0.97 0.005 250);         /* Off-white text */
  --card: oklch(0.21 0.02 260);                /* Contrasting dark gray */
  --border: oklch(1 0 0 / 10%);
}
```

Applying the `dark` selector changes the color variables across the application, enabling smooth dark mode transitions.

---

## 2.5 The Dual AI Risk Engine & Memory Cache Management
The platform uses a two-phase analysis pipeline to evaluate student dropout risks:

```
  ┌────────────────────────────────────────────────────────────┐
  │                   1. DETERMINISTIC PASS                    │
  │                                                            │
  │   Weighted Calculation:                                    │
  │   - Attendance: 55% Weight                                 │
  │   - Average Grade: 45% Weight                              │
  │                                                            │
  │   Modifiers applied:                                       │
  │   - Fees < 50% paid: +25 Risk                              │
  │   - Discipline < 70: +20 Risk                              │
  └─────────────────────────────┬──────────────────────────────┘
                                │ Computed Score & Baseline Risk
                                ▼
  ┌────────────────────────────────────────────────────────────┐
  │                     2. HEURISTIC PASS                      │
  │                                                            │
  │   Groq LLM Service (Llama-3-8b-8192):                      │
  │   - Context: Metrics + Level + Class activity              │
  │   - Output: JSON format only                               │
  │   - Result: Dynamic risk profile and recommendations       │
  └────────────────────────────────────────────────────────────┘
```

### The Analysis Pipeline:
1. **The Deterministic Pass (Weighted Calculation):**
   The engine calculates a weighted score based on core metrics, with attendance weighted at 55% and average grade at 45%:
   $$\text{Retention Score} = (\text{Attendance} \times 0.55) + (\text{Grade} \times 0.45)$$
   The base dropout probability is calculated as:
   $$\text{Base Probability} = 100 - \text{Retention Score}$$
   This base probability is then adjusted with specific modifiers:
   * **Financial Penalties:** If tuition payments are below 50%, the risk score is increased by 25 points. If payments are between 50% and 75%, it is increased by 12 points.
   * **Disciplinary Penalties:** If the disciplinary score is below 70, the risk score is increased by 20 points. If it is between 70 and 85, it is increased by 10 points.
   
   The final risk score is bounded between a minimum of 5% and a maximum of 98%.

2. **The Heuristic Pass (AI Analysis):**
   If a valid API key is configured, the system sends the student's metrics to the Groq Cloud service. The API parses the response to generate a structured JSON object containing a detailed description and specific intervention recommendations:

```javascript
export const calculateStudentRisk = async (attendance, avgGrade, additionalMetrics = {}) => {
  // Deterministic calculation
  const retentionScore = (attendance * 0.55) + (avgGrade * 0.45);
  let dropoutProbability = 100 - retentionScore;
  
  // Apply modifiers
  const disciplineScore = additionalMetrics.disciplineScore ?? 82;
  const feesPaidPercent = additionalMetrics.feesPaidPercent ?? 60;
  if (disciplineScore < 70) dropoutProbability += 20;
  if (feesPaidPercent < 50) dropoutProbability += 25;
  
  const finalScore = Math.min(Math.max(Math.round(dropoutProbability), 5), 98);
  
  // AI analysis fallback setup
  let riskLevel = finalScore >= 70 ? "High" : finalScore >= 40 ? "Medium" : "Low";
  let description = "Student is showing stable academic progression.";
  let recommendations = ["Maintain current study habits"];
  
  // Call Groq API if key is available
  const groqApiKey = process.env.GROQ_API_KEY;
  if (groqApiKey) {
    try {
      const messages = [
        { role: "system", content: "Analyze student risk and return JSON matching specifications." },
        { role: "user", content: `Attendance: ${attendance}%, Grade: ${avgGrade}%, Fees: ${feesPaidPercent}%` }
      ];
      const aiResponse = await callGroq(messages);
      if (aiResponse) {
        return JSON.parse(aiResponse);
      }
    } catch (err) {
      console.warn("AI processing error. Using local metrics:", err.message);
    }
  }
  
  return { confidenceScore: finalScore, riskLevel, analysis: { description, recommendations } };
};
```

### Memory Caching and Optimization:
To keep database queries fast and limit external API costs, the system uses an in-memory caching layer with key-value storage:

```javascript
const cache = new Map();

export const getCache = (key) => {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    cache.delete(key);
    return null;
  }
  return item.value;
};

export const setCache = (key, value, ttl = 300000) => { // 5 minutes default
  cache.set(key, {
    value,
    expiresAt: Date.now() + ttl
  });
};

export const invalidateCache = (prefix) => {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
};
```

Whenever data is modified (such as registering a new student, logging an intervention, or updating student grades), the cache is invalidated to ensure the dashboard displays updated information.

---

## 2.6 Deployment Pipeline & Operational Keep-Alive Strategy
The platform is designed to deploy across popular cloud services, minimizing configuration overhead while maintaining reliability.

### Client Tier (Vercel):
The frontend is built as a static application and optimized for hosting on Vercel. 
To prevent `404 Not Found` errors when users refresh dashboard routes, the [vercel.json](file:///c:/Users/HODALI%20ROGER/Documents/ukDroputretention/vercel.json) file redirects all requests back to the main HTML entry point:

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

### Application Tier (Render):
The Express API server is containerized and hosted on Render. 
On free-tier server instances, applications may go to sleep after 15 minutes of inactivity. To prevent delayed response times for initial requests, the server includes a self-pinging routine in `server.js` that keeps the application active during standard operating hours:

```javascript
// Self-ping interval to keep the Render container active (Method 2)
if (process.env.RENDER_EXTERNAL_URL) {
  console.log(`💡 [SELF-PING] Keep-alive routine loaded! Self-pinging every 10 minutes.`);
  setInterval(() => {
    console.log(`[SELF-PING] Sending scheduled keep-alive request...`);
    fetch(process.env.RENDER_EXTERNAL_URL)
      .then(res => console.log(`[SELF-PING] Success! Response status: ${res.status}`))
      .catch(err => console.error(`[SELF-PING] Failed to ping self:`, err.message));
  }, 10 * 60 * 1000); // 10 minutes
}
```

### Database Tier (Neon PostgreSQL):
The PostgreSQL database runs in serverless clusters on Neon. To ensure secure connections, the Express server requires SSL and handles self-signed certificates:

```javascript
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});
```

Using this architecture, the G.S NYAGATARE Early Warning System gets a secure, scalable, and cost-effective system that updates key metrics in real time.

---
**Report compiled with precision for the G.S NYAGATARE — Early Warning System.**
*Date of Publication: June 19, 2026*
