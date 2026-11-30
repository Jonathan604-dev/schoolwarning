import { query } from "../config/db.js";
import { calculateStudentRisk } from "../services/riskAnalysisService.js";
import { invalidateCache } from "../utils/cache.js";
import { sendAbsenceEmail } from "../services/emailService.js";

/**
 * @desc    Get all sessions for a module
 * @route   GET /api/attendance/sessions
 * @access  Private
 */
export const getModuleSessions = async (req, res, next) => {
  try {
    const { moduleId } = req.query;
    if (!moduleId) {
      return res.status(400).json({
        success: false,
        message: "Module ID is required as a query parameter."
      });
    }

    const result = await query(
      "SELECT id, name, date::text FROM sessions WHERE module_id = $1 ORDER BY date ASC, created_at ASC",
      [moduleId]
    );

    res.status(200).json({
      success: true,
      sessions: result.rows
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new attendance session
 * @route   POST /api/attendance/sessions
 * @access  Private
 */
export const createSession = async (req, res, next) => {
  try {
    const { moduleId, name, date } = req.body;
    if (!moduleId || !name || !date) {
      return res.status(400).json({
        success: false,
        message: "Please provide moduleId, name, and date."
      });
    }

    const sessionId = `sess-${Date.now()}`;
    const result = await query(
      "INSERT INTO sessions (id, module_id, name, date) VALUES ($1, $2, $3, $4) RETURNING id, name, date::text",
      [sessionId, moduleId, name, date]
    );

    res.status(201).json({
      success: true,
      session: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get attendance register maps for all sessions in a module
 * @route   GET /api/attendance/register
 * @access  Private
 */
export const getModuleRegister = async (req, res, next) => {
  try {
    const { moduleId } = req.query;
    if (!moduleId) {
      return res.status(400).json({
        success: false,
        message: "Module ID is required as a query parameter."
      });
    }

    // Get list of session IDs
    const sessionsRes = await query("SELECT id FROM sessions WHERE module_id = $1", [moduleId]);
    const sessionIds = sessionsRes.rows.map(r => r.id);

    if (sessionIds.length === 0) {
      return res.status(200).json({
        success: true,
        register: {}
      });
    }

    // Retrieve attendance status records
    const recordsRes = await query(
      `SELECT session_id, student_id, status 
       FROM attendance_records 
       WHERE session_id = ANY($1)`,
      [sessionIds]
    );

    // Structure mapping: { [studentId]: { [sessionId]: 'present'|'absent' } }
    const register = {};
    recordsRes.rows.forEach(rec => {
      if (!register[rec.student_id]) {
        register[rec.student_id] = {};
      }
      register[rec.student_id][rec.session_id] = rec.status;
    });

    res.status(200).json({
      success: true,
      register
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Save register lists and update student cumulative averages
 * @route   POST /api/attendance/register
 * @access  Private
 */
export const saveRegister = async (req, res, next) => {
  try {
    const { moduleId, sessionId, attendanceMap } = req.body;
    if (!moduleId || !sessionId || !attendanceMap) {
      return res.status(400).json({
        success: false,
        message: "Please provide moduleId, sessionId, and attendanceMap."
      });
    }

    // Fetch module name
    const moduleRes = await query("SELECT name FROM modules WHERE id = $1", [moduleId]);
    const moduleName = moduleRes.rows[0]?.name || "Class Lecture";

    // Fetch session details
    const sessionRes = await query("SELECT name, date::text FROM sessions WHERE id = $1", [sessionId]);
    const sessionDate = sessionRes.rows[0]?.date || new Date().toISOString().split("T")[0];

    // Fetch existing attendance records for this session first to check for transitions
    const existingRecordsRes = await query(
      "SELECT student_id, status FROM attendance_records WHERE session_id = $1",
      [sessionId]
    );
    const existingStatusMap = {};
    existingRecordsRes.rows.forEach(rec => {
      existingStatusMap[rec.student_id] = rec.status;
    });

    // Upsert individual attendance status logs
    for (const studentId of Object.keys(attendanceMap)) {
      const status = attendanceMap[studentId];
      const recordId = `rec-${sessionId}-${studentId}`;
      await query(
        `INSERT INTO attendance_records (id, session_id, student_id, status)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (session_id, student_id) 
         DO UPDATE SET status = EXCLUDED.status`,
        [recordId, sessionId, studentId, status]
      );
    }

    // Recalculate average attendance percentage for all students enrolled in this module
    const sessionsRes = await query("SELECT COUNT(*)::integer FROM sessions WHERE module_id = $1", [moduleId]);
    const totalSessions = sessionsRes.rows[0].count || 1;

    const studentsRes = await query(
      "SELECT student_id FROM student_enrollments WHERE module_id = $1",
      [moduleId]
    );
    const studentIds = studentsRes.rows.map(r => r.student_id);

    const emailPromises = [];

    for (const sId of studentIds) {
      const presentRes = await query(
        `SELECT COUNT(*)::integer FROM attendance_records ar
         JOIN sessions s ON ar.session_id = s.id
         WHERE s.module_id = $1 AND ar.student_id = $2 AND ar.status = 'present'`,
        [moduleId, sId]
      );
      const presentCount = presentRes.rows[0].count || 0;
      const attendanceRate = Math.round((presentCount / totalSessions) * 100);

      // Get student's current other stats to run AI risk analysis accurately (including email)
      const studentRes = await query(
        "SELECT name, email, avg_grade, discipline_score, fees_paid_percent, level FROM students WHERE id = $1",
        [sId]
      );

      if (studentRes.rows.length > 0) {
        const s = studentRes.rows[0];
        const gradeNum = parseFloat(s.avg_grade) || 0.00;
        const disciplineScore = s.discipline_score !== null && s.discipline_score !== undefined ? parseInt(s.discipline_score) : 82;
        const feesPaidPercent = s.fees_paid_percent !== null && s.fees_paid_percent !== undefined ? parseInt(s.fees_paid_percent) : 60;

        const riskAnalysis = await calculateStudentRisk(attendanceRate, gradeNum, {
          lmsActivityCount: attendanceRate > 90 ? 48 : 14,
          disciplineScore,
          feesPaidPercent,
          level: s.level || "Year 1"
        });

        const updatedRiskLevel = riskAnalysis.riskLevel;
        const updatedConfidenceScore = riskAnalysis.confidenceScore;
        const updatedAiDescription = riskAnalysis.analysis.description;
        const updatedAiRecommendations = riskAnalysis.analysis.recommendations;

        // Update student profile with new attendance and risk analysis
        await query(
          `UPDATE students 
           SET attendance = $1, 
               risk_level = $2, 
               confidence_score = $3, 
               ai_description = $4, 
               ai_recommendations = $5,
               updated_at = CURRENT_TIMESTAMP 
           WHERE id = $6`,
          [
            attendanceRate,
            updatedRiskLevel,
            updatedConfidenceScore,
            updatedAiDescription,
            JSON.stringify(updatedAiRecommendations),
            sId
          ]
        );

        // Check if student is marked absent now, and wasn't marked absent before
        const currentStatus = attendanceMap[sId];
        const previousStatus = existingStatusMap[sId];
        if (currentStatus === "absent" && previousStatus !== "absent") {
          if (s.email) {
            console.log(`[ABSENCE DETECTED] Student ${s.name} marked absent. Queueing email to ${s.email}...`);
            emailPromises.push(
              sendAbsenceEmail(s.email, s.name, moduleName, sessionDate).catch(err => {
                console.error(`[EMAIL ERROR] Failed to send email to ${s.email}:`, err.message);
              })
            );
          }
        }
      } else {
        // Fallback if student not found
        await query(
          "UPDATE students SET attendance = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
          [attendanceRate, sId]
        );
      }

      // Evict individual detail cache
      invalidateCache(`student_detail_${sId}`);
    }

    // Await all email transmissions to finish before responding
    if (emailPromises.length > 0) {
      console.log(`[EMAIL SENDING] Waiting for ${emailPromises.length} email(s) to complete...`);
      await Promise.all(emailPromises);
      console.log(`[EMAIL SENDING] All emails sent!`);
    }

    // Evict all related cache elements
    invalidateCache("students_list");
    invalidateCache("teachers_list");
    invalidateCache("teacher_detail");
    invalidateCache("modules_list");

    // Emit real-time DB change event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "student_change", action: "update" });
    }

    res.status(200).json({
      success: true,
      message: "Attendance register updated successfully."
    });
  } catch (error) {
    next(error);
  }
};
