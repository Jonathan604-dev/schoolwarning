import express from "express";
import { protect, authorize } from "../middleware/auth.js";
import { 
  getAnnouncements, 
  createAnnouncement, 
  deleteAnnouncement,
  updateAnnouncement
} from "../controllers/announcementController.js";

const router = express.Router();

router.route("/")
  .get(protect, getAnnouncements)
  .post(protect, authorize("SUPER_ADMIN", "CAMPUS_ADMIN"), createAnnouncement);

router.route("/:id")
  .put(protect, authorize("SUPER_ADMIN", "CAMPUS_ADMIN"), updateAnnouncement)
  .delete(protect, authorize("SUPER_ADMIN", "CAMPUS_ADMIN"), deleteAnnouncement);

export default router;
