import express from "express";
import { loginUser, logoutUser, getMe, updateProfile, changePassword } from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";
import { loginLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

// Public login route
router.post("/login", loginLimiter, loginUser);

// Protected logout audit route
router.post("/logout", protect, logoutUser);

// Protected token self-validation check
router.get("/me", protect, getMe);

// Protected profile update
router.put("/profile", protect, updateProfile);

// Protected password update
router.put("/change-password", protect, changePassword);

export default router;
