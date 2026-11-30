import express from "express";
import {
  getAllModules,
  createModule,
  updateModule,
  deleteModule,
} from "../controllers/moduleController.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

// Apply auth protection to all routes below
router.use(protect);

router.route("/")
  .get(getAllModules)
  .post(authorize("SUPER_ADMIN", "CAMPUS_ADMIN", "TEACHER"), createModule);

router.route("/:id")
  .put(authorize("SUPER_ADMIN", "CAMPUS_ADMIN", "TEACHER"), updateModule)
  .delete(authorize("SUPER_ADMIN", "CAMPUS_ADMIN", "TEACHER"), deleteModule);

export default router;
