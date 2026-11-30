import { ROLES } from "@/constants/roles";

export const campuses = [
  {
    id: "c1",
    name: "G.S NYAGATARE Main School",
    code: "GSN-NYA",
    location: "Nyagatare District, Rwanda",
    phone: "+250 788 100 100",
    email: "nyagatare@gsnyagatare.rw",
    website: "https://gsnyagatare.rw",
    description: "Main school campus of G.S NYAGATARE in Nyagatare District.",
    established: "2013-01-15",
    status: "active",
    adminId: "a1",
  },
  {
    id: "c2",
    name: "Musanze Campus",
    code: "UK-MSZ",
    location: "Musanze, Northern Province",
    phone: "+250 788 200 200",
    email: "musanze@gsnyagatare.rw",
    website: "https://gsnyagatare.rw",
    description: "Northern province campus.",
    established: "2015-06-01",
    status: "active",
    adminId: "a2",
  },
  {
    id: "c3",
    name: "Huye Campus",
    code: "UK-HUY",
    location: "Huye, Southern Province",
    phone: "+250 788 300 300",
    email: "huye@gsnyagatare.rw",
    website: "https://gsnyagatare.rw",
    description: "Southern province campus.",
    established: "2017-09-10",
    status: "active",
    adminId: "a3",
  },
];

export const users = [
  {
    id: "s1",
    name: "Dr. Jean-Paul Habimana",
    email: "superadmin@gsnyagatare.rw",
    password: "Admin@123",
    role: ROLES.SUPER_ADMIN,
    isFirstLogin: false,
    phone: "+250 788 000 001",
    avatar: null,
    createdAt: "2024-01-01",
    lastLogin: "2025-05-16T08:32:00Z",
    status: "active",
  },
  {
    id: "a1",
    name: "Alice Uwase",
    email: "alice.uwase@gsnyagatare.rw",
    password: "Admin@123",
    role: ROLES.CAMPUS_ADMIN,
    campusId: "c1",
    isFirstLogin: false,
    phone: "+250 788 111 111",
    createdAt: "2024-02-10",
    lastLogin: "2025-05-16T07:10:00Z",
    status: "active",
  },
  {
    id: "a2",
    name: "Eric Niyonsenga",
    email: "eric.niyonsenga@gsnyagatare.rw",
    password: "Admin@123",
    role: ROLES.CAMPUS_ADMIN,
    campusId: "c2",
    isFirstLogin: true,
    phone: "+250 788 222 222",
    createdAt: "2024-03-12",
    lastLogin: null,
    status: "active",
  },
  {
    id: "a3",
    name: "Marie Mukamana",
    email: "marie.mukamana@gsnyagatare.rw",
    password: "Admin@123",
    role: ROLES.CAMPUS_ADMIN,
    campusId: "c3",
    isFirstLogin: false,
    phone: "+250 788 333 333",
    createdAt: "2024-04-01",
    lastLogin: "2025-05-15T13:22:00Z",
    status: "active",
  },
  {
    id: "t1",
    name: "Patrick Mugisha",
    email: "teacher@gsnyagatare.rw",
    password: "Teach@123",
    role: ROLES.TEACHER,
    campusId: "c1",
    department: "Computer Science",
    isFirstLogin: false,
    phone: "+250 788 444 444",
    createdAt: "2024-02-20",
    lastLogin: "2025-05-16T06:45:00Z",
    status: "active",
  },
  {
    id: "t2",
    name: "Sandrine Ingabire",
    email: "sandrine.ingabire@gsnyagatare.rw",
    password: "Teach@123",
    role: ROLES.TEACHER,
    campusId: "c1",
    department: "Business",
    isFirstLogin: false,
    phone: "+250 788 555 555",
    createdAt: "2024-03-01",
    lastLogin: "2025-05-15T10:00:00Z",
    status: "active",
  },
];

export const stats = {
  totalCampuses: campuses.length,
  totalAdmins: 3,
  totalTeachers: 6,
  totalStudents: 30,
  atRiskStudents: 8,
  totalModules: 6,
};

export const riskByCampus = [
  { campus: "G.S NYAGATARE", atRisk: 4, total: 14 },
  { campus: "Musanze", atRisk: 2, total: 9 },
  { campus: "Huye", atRisk: 2, total: 7 },
];

export const enrollmentTrend = [
  { month: "Dec", students: 18 },
  { month: "Jan", students: 21 },
  { month: "Feb", students: 23 },
  { month: "Mar", students: 26 },
  { month: "Apr", students: 28 },
  { month: "May", students: 30 },
];

export const riskDistribution = [
  { name: "High", value: 3 },
  { name: "Medium", value: 5 },
  { name: "Low", value: 22 },
];

export const campusAvgMarks = [
  { campus: "G.S NYAGATARE", avg: 68 },
  { campus: "Musanze", avg: 62 },
  { campus: "Huye", avg: 71 },
];

export const recentActivity = [
  { id: 1, user: "Alice Uwase", action: "Logged in", time: "2 min ago", role: "School Administrator" },
  { id: 2, user: "Patrick Mugisha", action: "Added marks to Mathematics", time: "10 min ago", role: "Teacher" },
  { id: 3, user: "Dr. Jean-Paul Habimana", action: "Reviewed system audit logs", time: "1 h ago", role: "System Administrator" },
  { id: 4, user: "Marie Mukamana", action: "Registered new student profile", time: "3 h ago", role: "School Administrator" },
  { id: 5, user: "Sandrine Ingabire", action: "Updated attendance log", time: "Yesterday", role: "Teacher" },
];