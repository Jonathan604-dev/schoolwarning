import express from "express";
import {
  getAllCampuses,
  getCampusById,
  createCampus,
  updateCampus,
  deleteCampus
} from "../controllers/campusController.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

// Get campuses (all authenticated roles)
router.get("/", protect, getAllCampuses);

// Get specific campus
router.get("/:id", protect, getCampusById);

// Mutate campuses (Super Admins only)
router.post("/", protect, authorize("SUPER_ADMIN"), createCampus);
router.put("/:id", protect, authorize("SUPER_ADMIN"), updateCampus);
router.delete("/:id", protect, authorize("SUPER_ADMIN"), deleteCampus);

export default router;
