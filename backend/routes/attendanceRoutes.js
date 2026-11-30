import express from "express";
import { protect } from "../middleware/auth.js";
import {
  getModuleSessions,
  createSession,
  getModuleRegister,
  saveRegister
} from "../controllers/attendanceController.js";

const router = express.Router();

// Apply auth protection to all routes below
router.use(protect);

router.route("/sessions")
  .get(getModuleSessions)
  .post(createSession);

router.route("/register")
  .get(getModuleRegister)
  .post(saveRegister);

export default router;
