import express from "express";
import {
  getAllUsers,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
  toggleUserStatus
} from "../controllers/userController.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

// Apply auth protect to all routes
router.use(protect);
// Restrict to Super Admin only for management operations
router.use(authorize("SUPER_ADMIN"));

router.route("/")
  .get(getAllUsers)
  .post(createUser);

router.route("/:id")
  .put(updateUser)
  .delete(deleteUser);

router.patch("/:id/status", toggleUserStatus);
router.post("/:id/reset-password", resetUserPassword);

export default router;
