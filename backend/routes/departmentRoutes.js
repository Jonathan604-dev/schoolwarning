import express from "express";
import {
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment
} from "../controllers/departmentController.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

// Get departments (all roles authenticated)
router.get("/", protect, getDepartments);

// Mutate departments (Campus Admins & Super Admins only)
router.post("/", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), createDepartment);
router.put("/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), updateDepartment);
router.delete("/:id", protect, authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), deleteDepartment);

export default router;
