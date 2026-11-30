import express from "express";
import { loginUser, getMe, updateProfile, changePassword } from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// Public login route
router.post("/login", loginUser);

// Protected token self-validation check
router.get("/me", protect, getMe);

// Protected profile update
router.put("/profile", protect, updateProfile);

// Protected password update
router.put("/change-password", protect, changePassword);

export default router;
