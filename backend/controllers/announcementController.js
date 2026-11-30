import { query } from "../config/db.js";
import { setCache, getCache, invalidateCache } from "../utils/cache.js";

/**
 * @desc    Get all announcements
 * @route   GET /api/announcements
 * @access  Private
 */
export const getAnnouncements = async (req, res, next) => {
  try {
    const cacheKey = `announcements_list_${req.user.campus || "All"}`;
    const cachedData = getCache(cacheKey);
    if (cachedData) {
      console.log(`[CACHE HIT] Serving announcements from memory.`);
      return res.status(200).json(cachedData);
    }

    let queryText = "SELECT * FROM announcements";
    let params = [];

    // If campus admin/student/teacher, only show global or campus specific
    // For Super Admin, show everything
    if (req.user.role !== "SUPER_ADMIN" && req.user.campus) {
      queryText += " WHERE campus = 'All' OR campus = $1";
      params.push(req.user.campus);
    }

    queryText += " ORDER BY created_at DESC";

    const result = await query(queryText, params);
    
    // Map to camelCase
    const announcements = result.rows.map(a => ({
      id: a.id,
      title: a.title,
      message: a.message,
      sender: a.sender,
      campus: a.campus,
      date: a.created_at ? new Date(a.created_at).toISOString().split('T')[0] : null,
      createdAt: a.created_at
    }));

    const payload = { success: true, count: announcements.length, announcements };
    setCache(cacheKey, payload);

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create new announcement
 * @route   POST /api/announcements
 * @access  Private (Super Admin, Campus Admin)
 */
export const createAnnouncement = async (req, res, next) => {
  try {
    const { title, message, campus } = req.body;

    if (!title || !message) {
      return res.status(400).json({ success: false, message: "Title and message are required" });
    }

    // Determine sender and target campus based on role
    let senderName = req.user.name;
    let targetCampus = campus || 'All';

    if (req.user.role === "SUPER_ADMIN") {
      senderName = `Super Admin (${req.user.name})`;
    } else if (req.user.role === "CAMPUS_ADMIN") {
      senderName = `${req.user.campus} Campus Admin`;
      targetCampus = req.user.campus; // Campus admin can only post to their own campus
    } else {
      return res.status(403).json({ success: false, message: "Unauthorized to post announcements" });
    }

    const id = `ann-${Math.random().toString(36).substring(2, 9)}`;

    const result = await query(
      "INSERT INTO announcements (id, title, message, sender, campus) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [id, title, message, senderName, targetCampus]
    );

    // Invalidate caches
    invalidateCache("announcements_list_All");
    invalidateCache(`announcements_list_${targetCampus}`);

    res.status(201).json({
      success: true,
      message: "Announcement published successfully",
      announcement: {
        id: result.rows[0].id,
        title: result.rows[0].title,
        message: result.rows[0].message,
        sender: result.rows[0].sender,
        campus: result.rows[0].campus,
        date: new Date().toISOString().split('T')[0]
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete announcement
 * @route   DELETE /api/announcements/:id
 * @access  Private (Super Admin, Campus Admin)
 */
export const deleteAnnouncement = async (req, res, next) => {
  try {
    const { id } = req.params;

    // First check if it exists and get its campus
    const checkRes = await query("SELECT campus, sender FROM announcements WHERE id = $1", [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Announcement not found" });
    }

    const ann = checkRes.rows[0];

    // Campus admins can only delete their own campus announcements
    if (req.user.role === "CAMPUS_ADMIN" && ann.campus !== req.user.campus && ann.campus !== 'All') {
      return res.status(403).json({ success: false, message: "Unauthorized to delete this announcement" });
    }

    await query("DELETE FROM announcements WHERE id = $1", [id]);

    // Invalidate caches
    invalidateCache("announcements_list_All");
    invalidateCache(`announcements_list_${ann.campus}`);

    res.status(200).json({ success: true, message: "Announcement archived successfully" });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update announcement
 * @route   PUT /api/announcements/:id
 * @access  Private (Super Admin, Campus Admin)
 */
export const updateAnnouncement = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, message, campus } = req.body;

    if (!title || !message) {
      return res.status(400).json({ success: false, message: "Title and message are required" });
    }

    // First check if it exists
    const checkRes = await query("SELECT campus FROM announcements WHERE id = $1", [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ success: false, message: "Announcement not found" });
    }

    const ann = checkRes.rows[0];

    // Campus admins can only update their own campus announcements
    if (req.user.role === "CAMPUS_ADMIN" && ann.campus !== req.user.campus && ann.campus !== 'All') {
      return res.status(403).json({ success: false, message: "Unauthorized to update this announcement" });
    }

    let targetCampus = ann.campus;
    if (req.user.role === "SUPER_ADMIN" && campus) {
      targetCampus = campus;
    }

    await query(
      "UPDATE announcements SET title = $1, message = $2, campus = $3 WHERE id = $4",
      [title, message, targetCampus, id]
    );

    // Invalidate caches
    invalidateCache("announcements_list_All");
    invalidateCache(`announcements_list_${targetCampus}`);
    if (ann.campus !== targetCampus) {
      invalidateCache(`announcements_list_${ann.campus}`);
    }

    res.status(200).json({
      success: true,
      message: "Announcement updated successfully"
    });
  } catch (error) {
    next(error);
  }
};

