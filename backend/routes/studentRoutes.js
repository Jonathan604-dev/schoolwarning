import express from "express";
import {
  getAllStudents,
  getStudentById,
  createStudent,
  updateStudent,
  deleteStudent,
  triggerIntervention,
  verifyEnrollment,
  enrollStudent,
  getRecentInterventions,
  rerunStudentAnalyzer,
  reanalyzeAllStudents,
  generateEnrollmentPins,
} from "../controllers/studentController.js";
import { protect, authorize } from "../middleware/auth.js";
import { enrollmentLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

// Public Student Portal routes (no token required, authenticated by Registration Number)
router.post("/verify-enrollment", enrollmentLimiter, verifyEnrollment);
router.post("/enroll", enrollmentLimiter, enrollStudent);

// Apply auth protection to all administrative routes below
router.use(protect);

router.route("/")
  .get(getAllStudents)
  .post(authorize("CAMPUS_ADMIN", "SUPER_ADMIN", "TEACHER"), createStudent);

// Register recent interventions and batch actions before :id to prevent conflict
router.get("/interventions/recent", authorize("CAMPUS_ADMIN", "SUPER_ADMIN", "TEACHER"), getRecentInterventions);
router.post("/enrollment-pins", authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), generateEnrollmentPins);
router.post("/re-analyze-all", authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), reanalyzeAllStudents);

router.route("/:id")
  .get(getStudentById)
  .put(authorize("CAMPUS_ADMIN", "SUPER_ADMIN", "TEACHER"), updateStudent)
  .delete(authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), deleteStudent);

router.post("/:id/intervene", authorize("CAMPUS_ADMIN", "SUPER_ADMIN", "TEACHER"), triggerIntervention);
router.post("/:id/re-run-analyzer", authorize("CAMPUS_ADMIN", "SUPER_ADMIN", "TEACHER"), rerunStudentAnalyzer);

export default router;
