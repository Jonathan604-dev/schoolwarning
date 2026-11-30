import express from "express";
import {
  getTeachers,
  createTeacher,
  deleteTeacher,
  updateTeacher,
  getTeacherDetail
} from "../controllers/teacherController.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

// Get list of teachers (Any authorized staff can view)
router.get("/", protect, getTeachers);
router.get("/:id", protect, getTeacherDetail);

// Register, update and delete teachers (Campus Admins & Super Admins only)
router.post("/", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), createTeacher);
router.put("/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), updateTeacher);
router.delete("/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), deleteTeacher);

export default router;
