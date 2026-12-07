import express from "express";
import { protect } from "../middleware/auth.js";
import {
  getModuleSessions,
  createSession,
  deleteSession,
  getModuleRegister,
  saveRegister,
  saveMonthlyRegister,
} from "../controllers/attendanceController.js";

const router = express.Router();

// Apply auth protection to all routes below
router.use(protect);

router.route("/sessions")
  .get(getModuleSessions)
  .post(createSession);

router.delete("/sessions/:id", deleteSession);

router.route("/register")
  .get(getModuleRegister)
  .post(saveRegister)
  .put(saveRegister);

router.route("/monthly-register")
  .post(saveMonthlyRegister)
  .put(saveMonthlyRegister);

export default router;
