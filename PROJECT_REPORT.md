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
   - 2.7 SMS Notifications
   - 2.8 Testing
   - 2.9 Known Limitations

---

# PART I: NON-TECHNICAL REPORT (BUSINESS & OPERATIONS)

## 1.1 Executive Summary
In Rwandan secondary schools, student retention and consistent class attendance are critical indicators of educational quality and learner success. At **G.S NYAGATARE Secondary School**, preventing absenteeism and poor academic performance requires a proactive, structured approach linking teachers, Head Teachers, and parents. The **G.S NYAGATARE Web & SMS Early Warning System** is an integrated digital platform engineered to identify at-risk secondary school students early, notify parents/guardians via SMS and web alerts, and coordinate timely follow-up support.

This platform bridges the gap between daily school records (daily roll call attendance, continuous assessment & examination marks, and parent communication) and early school leadership intervention. Flags are delivered to secondary school teachers and the Head Teacher through role-based dashboards, allowing them to involve families well before end-of-term examinations.

### Key Outcomes:
* **Proactive Interventions:** Transitioning from end-of-term reviews to early attendance and academic alerts.
* **Unified School Oversight:** Providing centralized management of secondary school sections, classes, subjects, teachers, parents, and student profiles.
* **Role-Based Workspaces:** Dedicated environments tailored to **Super Admin**, **Head Teacher**, and **Teacher at Secondary School**.
* **Open Accessibility:** An enrollment page where students use their registration number and a PIN, a parent portal in Kinyarwanda and English, and SMS outreach for parents without smartphones.
* **Results by Term:** Attendance and marks are kept separately for each school term, so progress can be compared over time.

---

## 1.2 Strategic Vision & Problem Statement
Secondary schools face ongoing challenges when student absenteeism and falling grades go unnoticed until term end. At **G.S NYAGATARE Secondary School** (`Nyagatare District, Eastern Province, Rwanda`), tracking learner attendance and parent communication manually across paper registers slowed down timely response.

### The Early-Warning Challenge:
When a secondary school student falls behind or drops out, it is rarely due to a single event. Typically, it starts with early indicators:
1. **Repeated Absences:** Missing morning roll call or consecutive school days (`Present`, `Absent`, `Late`, `Excused`).
2. **Academic Decline:** Low or declining Continuous Assessment Test (CAT) and examination marks.
3. **Delayed Parental Awareness:** Parents learning about attendance or performance problems too late in the term.

### The Strategic Solution:
The G.S NYAGATARE Early Warning System brings attendance, academic performance, and parent/guardian contact records into one unified platform so teachers, Head Teachers, and families can act early together.

---

## 1.3 Stakeholders & Role-Based Workspaces
The system defines core user personas at **G.S NYAGATARE Secondary School**, each with permissions structured to protect student records while enabling close collaboration.

```
                  ┌─────────────────────────────────────────┐
                  │               Super Admin               │
                  │  (Platform Config, Users & SMS/Email)   │
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────▼────────────────────┐
                  │              Head Teacher               │
                  │   (Secondary School-Wide Management)    │
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────▼────────────────────┐
                  │      Teacher at Secondary School        │
                  │  (Assigned Classes, Marks & Attendance) │
                  └────────────────────┬────────────────────┘
                                       │
                  ┌────────────────────▼────────────────────┐
                  │           Students & Parents            │
                  │    (Enrollment & Web/SMS Engagement)    │
                  └─────────────────────────────────────────┘
```

### 👑 1. Super Admin
* **Target Audience:** Technical System Administrator.
* **Oversight:** Platform configuration, user accounts, roles & permissions, SMS/Email gateways, security policies, and system audit logs (not daily attendance or marks entry).
* **Key Tasks:**
  * Creating, activating/deactivating, and resetting passwords for Head Teacher and Teacher accounts.
  * Configuring SMS & Email notification gateways and access-control policies.
  * Monitoring overall platform health, audit logs, and system reports.

### 🏫 2. Head Teacher
* **Target Audience:** School Administrator / Head Teacher at G.S NYAGATARE Secondary School.
* **Oversight:** Full authorized school-wide access to student, parent, teacher, class/subject, attendance, and early-warning records.
* **Key Tasks:**
  * Registering students, parents/guardians, and teachers, and assigning teachers to classes and subjects.
  * Monitoring school-wide attendance, academic performance across classes, repeated absences, and early-warning reports.
  * Setting up school terms, and moving students to their next class at the start of a new academic year. Each student can move up, repeat, or leave, and a move can be undone.
  * Reviewing teacher follow-up activities, approving school-wide announcements, monitoring parent engagement, setting school warning thresholds, and generating school reports.

### 👩‍🏫 3. Teacher at Secondary School
* **Target Audience:** Secondary school subject and class teachers.
* **Oversight:** Strictly scoped to assigned classes and subjects.
* **Key Tasks:**
  * Recording daily student attendance (`Present`, `Absent`, `Late`, `Excused`) and updating authorized records.
  * Entering CAT and examination marks and monitoring learner academic progress.
  * Reviewing early warnings before parent SMS dispatch, logging parent calls/meetings/academic guidance, responding to parent feedback, and exporting class/subject reports.

### 👪 4. Parent / Guardian
* **Target Audience:** Parents and guardians of enrolled students.
* **Oversight:** Only their own children. The Head Teacher creates the account, and the parent signs in with a phone number and password.
* **Key Tasks:**
  * Viewing each child's attendance, marks by subject, and results by term.
  * Explaining an absence, asking for a meeting, or writing to the school.
  * Choosing the language of the portal (Kinyarwanda or English) and whether to receive SMS.

### 🎓 5. Student Enrollment
* **Target Audience:** Enrolled students of G.S NYAGATARE.
* **Oversight:** No account is needed. The student enters a registration number and a 6-digit PIN given by the school. Marks, attendance and family details are not shown on this page.
* **Key Tasks:**
  * Checking their name and class.
  * Choosing their subjects.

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
   When attendance or marks are saved, the system recalculates the student's risk as **Low**, **Medium** or **High**. Alerts to parents use the limits set by the Head Teacher (80% attendance and 60% marks by default).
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
The school's data is stored as **one JSON document**. In production it is saved in a PostgreSQL table on Neon. During development it can be a local file. Both use the same code.

| Table | Purpose |
| :--- | :--- |
| `app_state` | One row with the current data (`data`), a `version` number, and `updated_at` |
| `app_state_backups` | A daily copy of the data (the last 14 are kept) and a copy made before each import |

**Why this design:** the system serves one school with a few hundred students, so the whole document is small and can be saved safely in one step. The cost is that large SQL reports are harder and the design does not suit many schools. An earlier design with one table per entity is still in the code (`STORAGE_MODE=relational`), but it has fewer features.

### Logical data model
These are the main collections inside the document and how they are linked:

```mermaid
erDiagram
    users {
        string id PK
        string email
        string phone
        string role "SUPER_ADMIN, CAMPUS_ADMIN, TEACHER, PARENT"
        string password_hash
        string parentId FK "parents only"
    }
    parents {
        string id PK
        string name
        string phone
        string preferredLanguage
        boolean smsConsent
    }
    students {
        string id PK
        string regNo UK
        string name
        string level
        string moduleId FK
        string parentId FK
        number attendance
        number avgGrade
        string riskLevel
    }
    modules {
        string id PK
        string code UK
        string name
        string teacherId FK
        number maxCat
        number maxExam
    }
    enrollments {
        string studentId FK
        string moduleId FK
    }
    terms {
        string id PK
        string name
        string academicYear
        date startDate
        date endDate
    }
    sessions {
        string id PK
        string moduleId FK
        date date
    }
    attendanceRecords {
        string id PK
        string sessionId FK
        string moduleId FK
        map attendanceMap "student to status"
    }
    assessments {
        string id PK
        string moduleId FK
        string type
        number maxMarks
        date date
        map scores "student to mark"
    }
    interventions {
        string id PK
        string studentId FK
        string type
        string status
    }
    notificationLogs {
        string id PK
        string studentId FK
        string parentId FK
        string channel "SMS or EMAIL"
        string status
    }

    users |o--o| parents : "signs in as"
    users ||--o{ modules : "teaches"
    parents ||--o{ students : "is responsible for"
    students ||--o{ enrollments : "has"
    modules ||--o{ enrollments : "has"
    modules ||--o{ sessions : "holds"
    sessions ||--o| attendanceRecords : "is recorded in"
    modules ||--o{ assessments : "has"
    students ||--o{ interventions : "receives"
    students ||--o{ notificationLogs : "is the subject of"
```

### Data integrity rules
1. **One change at a time.** Requests that change data wait for each other, so two teachers saving together do not erase each other's work.
2. **Saved means saved.** The server confirms a change only after the database accepts it. If the database is unavailable, the user is told that the change was not saved.
3. **Version check.** If another copy of the server has changed the data, the save is refused and the newer data is loaded.
4. **Terms by date.** Attendance and marks belong to the term whose dates include them. Terms cannot overlap.
5. **One move per year.** A student can be moved up only once in an academic year. Students who leave are kept in a separate list, so reports for past terms stay complete.
6. **Results per subject.** Each subject keeps its own attendance and marks. The overall mark is the average of the student's subjects.

---

## 2.3 Backend API & WebSocket Engineering
The backend is structured into clean layers that handle routing, middleware, database logic, and services.

```text
backend/
├── config/db.js                  # PostgreSQL connection
├── middleware/
│   ├── auth.js                   # Sign-in and role checks
│   └── rateLimit.js              # Limits on sign-in and PIN attempts
├── routes/
│   ├── localFallbackRouter.js    # Main API
│   └── localParentPortal.js      # Parent portal API
├── services/
│   ├── documentStore.js          # Saves data to PostgreSQL or a file
│   ├── notificationQueue.js      # Sends SMS and email in the background
│   ├── smsService.js             # Africa's Talking connection
│   ├── riskAnalysisService.js    # Risk calculation
│   └── aiService.js              # Groq AI connection
├── utils/
│   ├── terms.js                  # School terms
│   ├── promotion.js              # Moving classes up
│   ├── support.js                # Who may need extra support
│   └── secret.js                 # PINs and passwords
├── scripts/data.js               # Import and export of school data
├── test/                         # Automated tests
└── server.js                     # Starts the HTTP and Socket.io server
```

### Authentication & Authorization Middleware:
Each request carries a JSON Web Token (JWT). The `protect` function in `backend/middleware/auth.js` checks the token and then loads the user's current account, so a deactivated user loses access immediately. This is the main part of the code:

```javascript
const decoded = jwt.verify(token, getSecret());
const account = await findUserById(decoded.id);
if (!account || String(account.status || "active").toLowerCase() !== "active") {
  return res.status(401).json({ success: false, message: "This account is no longer active." });
}
req.user = { ...decoded, role: account.role };

if (req.user.role === "PARENT" && !PARENT_ALLOWED.test(path)) {
  return res.status(403).json({ success: false, message: "Parents can only access the parent portal." });
}
```

Other protections:
* The `authorize` function limits each endpoint to certain roles, and teachers can open only their assigned classes.
* Passwords are stored as bcrypt hashes. Enrollment PINs are stored as keyed hashes (HMAC-SHA256) and shown only once.
* Sign-in is limited to 20 attempts, and PIN entry to 10 attempts per student, every 15 minutes.
* In production the server refuses to start with a missing or default `JWT_SECRET`.

### Real-Time Update Broadcasting:
To ensure dashboards update immediately without requiring manual browser refreshes, the application integrates `Socket.io` directly into the database lifecycle events.
When a record changes, the server tells connected browsers which record it was. It sends only the ID, not student details, and each browser then requests the data it is allowed to see:

```javascript
io.emit("db_change", { type: "student_change", id: student.id });
```

Connected frontend clients listen for this event and trigger UI updates automatically.

---

## 2.4 Frontend Engineering, Zustand State, & Styling Design System
The frontend is built as a single-page application focused on high performance and clean UI interactions.

### Component Structure:
```text
src/
├── components/           # Reusable UI components
│   └── shared/           # Terms, absence messages, support list, theme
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
Zustand is used to manage application state globally, handling user login details, student lists, module data, and real-time alerts. Below is a shortened version of the authentication store:

```javascript
export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      login: async (email, password) => {
        const data = await authAPI.login(email, password);
        set({ user: { ...data.user, role: data.user.role.toLowerCase() }, token: data.token });
      },
      logout: () => set({ user: null, token: null }),
    }),
    { name: "uk-auth" } // kept in the browser's local storage
  )
);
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
  │   Data that is not recorded is ignored, not counted as 0   │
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
   If only attendance or only marks have been recorded, that value carries the full weight. If neither has been recorded, the student stays at Low risk with a note that there is no data yet. This matters at the start of each term, when many records are still empty.

   The base probability is then adjusted with specific modifiers. They apply only when the school has entered the information:
   * **Financial Penalties:** If tuition payments are below 50%, the risk score is increased by 25 points. If payments are between 50% and 75%, it is increased by 12 points.
   * **Disciplinary Penalties:** If the disciplinary score is below 70, the risk score is increased by 20 points. If it is between 70 and 85, it is increased by 10 points.
   
   The final risk score is bounded between a minimum of 5% and a maximum of 98%. A score of 70 or more is **High**, 40 to 69 is **Medium**, and below 40 is **Low**.

2. **The Heuristic Pass (AI Analysis):**
   If a valid API key is configured, the system sends the student's metrics to the Groq Cloud service. The API parses the response to generate a structured JSON object containing a detailed description and specific intervention recommendations:

```javascript
// Shortened from backend/services/riskAnalysisService.js
const attendanceWeight = !hasAttendance ? 0 : hasGrade ? 0.55 : 1;
const gradeWeight = 1 - attendanceWeight;

const retentionScore = normalizedAttendance * attendanceWeight + normalizedGrade * gradeWeight;
let dropoutProbability = 100 - retentionScore;

if (disciplineScore < 70) dropoutProbability += 20;
else if (disciplineScore < 85) dropoutProbability += 10;

if (feesPaidPercent < 50) dropoutProbability += 25;
else if (feesPaidPercent < 75) dropoutProbability += 12;

const finalScore = Math.round(Math.min(Math.max(dropoutProbability, 5), 98));
```

If the AI service is not configured or does not answer, the system uses this calculation with standard advice. The weights and limits have not yet been validated against real dropout data.

### Memory Caching and Optimization:
The server keeps the current data in memory, so reading a page does not wait for the database. Prepared lists and dashboards are also reused for up to 15 seconds. Every change clears them, so users see updated information after a save.

---

## 2.6 Deployment Pipeline & Operational Keep-Alive Strategy
The platform is designed to deploy across popular cloud services, minimizing configuration overhead while maintaining reliability.

### Client Tier (Vercel):
The frontend is built as a static application and optimized for hosting on Vercel. 
To prevent `404 Not Found` errors when users refresh dashboard routes, the `vercel.json` file redirects all requests back to the main HTML entry point:

```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

### Application Tier (Render):
The Express API server is designed to be hosted on Render. 
On free-tier server instances, applications may go to sleep after 15 minutes of inactivity. To prevent delayed response times for initial requests, the server includes a self-pinging routine in `server.js` that keeps the application active:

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
The PostgreSQL database runs on Neon. School data is copied into it once with `npm run db:import`, and `npm run db:export` saves a private copy. The connection is encrypted, but the server does not verify the database certificate; verifying it is a recommended improvement:

```javascript
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});
```

---

## 2.7 SMS Notifications
When a teacher saves attendance or marks, the system decides whether parents should be told. Messages are placed in a queue and sent in the background through **Africa's Talking**, so teachers do not wait.

* **Language:** every SMS and email is sent in both Kinyarwanda and English.
* **Consent:** a parent who has not agreed receives no SMS.
* **Quiet hours:** SMS wait during the night (21:00 to 06:30 Kigali time by default).
* **No repeats:** the same low-attendance or low-marks alert is not sent again within 7 days.
* **Honest status:** each message is recorded as queued, sent, failed or not configured.

---

## 2.8 Testing
The backend has 31 automated tests, run with `npm test`. They use temporary data and a simulated SMS provider. All 31 pass with file storage; the first 20 were also run with PostgreSQL. They cover:

* access rules for teachers, administrators and parents, and deactivated accounts;
* PIN enrollment and limits on attempts;
* results per subject and per term;
* moving classes up, including repeating, leaving and undo;
* absence messages, the request to come to school, and the extra support list;
* SMS language, consent and repeated alerts;
* risk calculation with missing data;
* settings and permissions: each switch is checked on the server, including maintenance, password length and sign-out time;
* several people saving at the same time.

Further checks on a temporary PostgreSQL database covered a server restart, a database failure, two servers running together, and import and export of data. The main new screens were also checked in a real browser, including the parent portal at phone size.

---

## 2.9 Known Limitations
* SMS sending was tested with a simulated provider only. Real messages need an Africa's Talking account.
* The Kinyarwanda texts must be reviewed by a fluent speaker before use.
* The new storage was tested on a temporary PostgreSQL database, not yet on Neon and Render.
* The system has not yet been evaluated with teachers and parents over a full term, so its effect on absenteeism and performance has not been measured.
* The design is intended for one school.

---
**Report compiled with precision for the G.S NYAGATARE — Early Warning System.**
*First published: June 19, 2026. Updated: December 30, 2026.*
