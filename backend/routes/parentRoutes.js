import express from "express";
import { query } from "../config/db.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

router.use(protect);

router.get("/", async (_req, res, next) => {
  try {
    const result = await query("SELECT * FROM parents ORDER BY created_at DESC");
    res.status(200).json({ success: true, count: result.rows.length, parents: result.rows });
  } catch (error) {
    next(error);
  }
});

router.post("/", authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res, next) => {
  try {
    const { name, phone, email, relationship, residence, preferredLanguage, studentId, studentName } = req.body || {};
    if (!name || !phone) {
      return res.status(400).json({ success: false, message: "Parent/Guardian name and phone are required." });
    }
    const id = `par-${Date.now()}`;
    const result = await query(
      `INSERT INTO parents (id, name, phone, email, relationship, residence, preferred_language, student_id, student_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [id, name, phone, email || null, relationship || "Parent", residence || "Nyagatare Sector", preferredLanguage || "RW", studentId || null, studentName || null]
    );
    res.status(201).json({ success: true, parent: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

router.put("/:id", authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, phone, email, relationship, residence, preferredLanguage, studentId, studentName, engagementStatus } = req.body || {};
    const result = await query(
      `UPDATE parents
       SET name = COALESCE($1, name), phone = COALESCE($2, phone), email = COALESCE($3, email),
           relationship = COALESCE($4, relationship), residence = COALESCE($5, residence),
           preferred_language = COALESCE($6, preferred_language), student_id = COALESCE($7, student_id),
           student_name = COALESCE($8, student_name), engagement_status = COALESCE($9, engagement_status)
       WHERE id = $10 RETURNING *`,
      [name, phone, email, relationship, residence, preferredLanguage, studentId, studentName, engagementStatus, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: "Parent/Guardian not found." });
    res.status(200).json({ success: true, parent: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", authorize("CAMPUS_ADMIN", "SUPER_ADMIN"), async (req, res, next) => {
  try {
    await query("DELETE FROM parents WHERE id = $1", [req.params.id]);
    res.status(200).json({ success: true, message: "Parent/Guardian removed." });
  } catch (error) {
    next(error);
  }
});

export default router;
