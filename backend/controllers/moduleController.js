import { query } from "../config/db.js";
import { getCache, setCache, invalidateCache } from "../utils/cache.js";

/**
 * @desc    Get all assigned modules (Filtered by current Teacher or all for Admin)
 * @route   GET /api/modules
 * @access  Private
 */
export const getAllModules = async (req, res, next) => {
  try {
    const role = req.user.role;
    const userId = req.user.id;
    const cacheKey = `modules_list_${role}_${role === "TEACHER" ? userId : "all"}`;

    const cachedData = getCache(cacheKey);
    if (cachedData) {
      console.log(`[CACHE HIT] Serving modules list from memory for ${role} - ${userId}`);
      return res.status(200).json(cachedData);
    }

    let queryText = `
      SELECT 
        m.id, 
        m.code, 
        m.name, 
        m.department, 
        m.semester, 
        m.max_cat, 
        m.max_exam, 
        m.level, 
        m.created_by,
        COALESCE(stats.enrolled, 0)::integer as enrolled,
        COALESCE(stats.avg_attendance, 100.00)::numeric(5,2) as avg_attendance,
        COALESCE(stats.avg_grade, 0.00)::numeric(5,2) as avg_grade,
        COALESCE(stats.at_risk, 0)::integer as at_risk
      FROM modules m
      LEFT JOIN (
        SELECT 
          se.module_id,
          COUNT(DISTINCT s.id) as enrolled,
          AVG(s.attendance) as avg_attendance,
          AVG(s.avg_grade) as avg_grade,
          SUM(CASE WHEN s.risk_level = 'High' THEN 1 ELSE 0 END) as at_risk
        FROM student_enrollments se
        JOIN students s ON se.student_id = s.id
        GROUP BY se.module_id
      ) stats ON m.id = stats.module_id
      ORDER BY m.code ASC
    `;
    let queryParams = [];

    // Teachers can only view modules they created
    if (role === "TEACHER") {
      queryText = `
        SELECT 
          m.id, 
          m.code, 
          m.name, 
          m.department, 
          m.semester, 
          m.max_cat, 
          m.max_exam, 
          m.level, 
          m.created_by,
          COALESCE(stats.enrolled, 0)::integer as enrolled,
          COALESCE(stats.avg_attendance, 100.00)::numeric(5,2) as avg_attendance,
          COALESCE(stats.avg_grade, 0.00)::numeric(5,2) as avg_grade,
          COALESCE(stats.at_risk, 0)::integer as at_risk
        FROM modules m
        LEFT JOIN (
          SELECT 
            se.module_id,
            COUNT(DISTINCT s.id) as enrolled,
            AVG(s.attendance) as avg_attendance,
            AVG(s.avg_grade) as avg_grade,
            SUM(CASE WHEN s.risk_level = 'High' THEN 1 ELSE 0 END) as at_risk
          FROM student_enrollments se
          JOIN students s ON se.student_id = s.id
          GROUP BY se.module_id
        ) stats ON m.id = stats.module_id
        WHERE m.created_by = $1
        ORDER BY m.code ASC
      `;
      queryParams = [userId];
    } else if (role === "CAMPUS_ADMIN") {
      queryText = `
        SELECT 
          m.id, 
          m.code, 
          m.name, 
          m.department, 
          m.semester, 
          m.max_cat, 
          m.max_exam, 
          m.level, 
          m.created_by,
          COALESCE(stats.enrolled, 0)::integer as enrolled,
          COALESCE(stats.avg_attendance, 100.00)::numeric(5,2) as avg_attendance,
          COALESCE(stats.avg_grade, 0.00)::numeric(5,2) as avg_grade,
          COALESCE(stats.at_risk, 0)::integer as at_risk
        FROM modules m
        LEFT JOIN (
          SELECT 
            se.module_id,
            COUNT(DISTINCT s.id) as enrolled,
            AVG(s.attendance) as avg_attendance,
            AVG(s.avg_grade) as avg_grade,
            SUM(CASE WHEN s.risk_level = 'High' THEN 1 ELSE 0 END) as at_risk
          FROM student_enrollments se
          JOIN students s ON se.student_id = s.id
          GROUP BY se.module_id
        ) stats ON m.id = stats.module_id
        WHERE m.department IN (SELECT name FROM departments WHERE campus = $1)
        ORDER BY m.code ASC
      `;
      queryParams = [req.user.campus || "Nyagatare"];
    }

    const result = await query(queryText, queryParams);
    
    const payload = {
      success: true,
      count: result.rows.length,
      modules: result.rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        department: row.department,
        enrolled: parseInt(row.enrolled) || 0,
        avgAttendance: parseFloat(row.avg_attendance) || 100.00,
        avgGrade: parseFloat(row.avg_grade) || 0.00,
        atRisk: parseInt(row.at_risk) || 0,
        semester: row.semester,
        maxCat: parseFloat(row.max_cat) || 40.00,
        maxExam: parseFloat(row.max_exam) || 60.00,
        level: row.level || "Year 1",
        createdBy: row.created_by
      }))
    };

    setCache(cacheKey, payload);
    return res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single class/module details with assigned teacher, student roster, and interventions
 * @route   GET /api/modules/:id
 * @access  Private
 */
export const getModuleById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const modResult = await query(
      `SELECT m.*, u.id AS teacher_id, u.name AS teacher_name, u.email AS teacher_email, u.phone AS teacher_phone
       FROM modules m
       LEFT JOIN users u ON m.created_by = u.id
       WHERE m.id = $1`,
      [id]
    );
    const mod = modResult.rows[0];
    if (!mod) {
      return res.status(404).json({ success: false, message: "Class/Subject not found." });
    }

    if (req.user.role === "TEACHER" && mod.created_by !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "Access denied: This class/subject is outside your assigned responsibilities.",
      });
    }
    if (req.user.role === "CAMPUS_ADMIN") {
      const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [mod.department]);
      if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== req.user.campus) {
        return res.status(403).json({
          success: false,
          message: "Access denied: Class belongs to another campus.",
        });
      }
    }

    const studentsRes = await query(
      `SELECT DISTINCT s.id, s.name, s.email, s.reg_no, s.department, s.level,
              s.attendance, s.avg_grade, s.cat_mark, s.exam_mark, s.risk_level
       FROM students s
       LEFT JOIN student_enrollments se ON s.id = se.student_id
       WHERE se.module_id = $1 OR s.module_id = $1
       ORDER BY s.name ASC`,
      [id]
    );

    const students = studentsRes.rows.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      regNo: s.reg_no || null,
      department: s.department,
      level: s.level || mod.level || null,
      attendance: parseFloat(s.attendance) || 0,
      avgGrade: parseFloat(s.avg_grade) || 0,
      cat: parseFloat(s.cat_mark) || 0,
      exam: parseFloat(s.exam_mark) || 0,
      riskLevel: s.risk_level || "Low",
    }));

    const studentIds = students.map((s) => s.id);
    const interventionsRes = studentIds.length
      ? await query(
          `SELECT i.id, i.student_id, s.name AS student_name, i.type, i.note, i.status, i.date
           FROM interventions i
           JOIN students s ON i.student_id = s.id
           WHERE i.student_id = ANY($1)
           ORDER BY i.date DESC
           LIMIT 8`,
          [studentIds]
        )
      : { rows: [] };

    const riskDistribution = {
      high: students.filter((s) => s.riskLevel === "High").length,
      medium: students.filter((s) => s.riskLevel === "Medium").length,
      low: students.filter((s) => s.riskLevel !== "High" && s.riskLevel !== "Medium").length,
    };

    const avgAttendance = students.length
      ? Number((students.reduce((sum, s) => sum + s.attendance, 0) / students.length).toFixed(1))
      : 0;
    const avgGrade = students.length
      ? Number((students.reduce((sum, s) => sum + s.avgGrade, 0) / students.length).toFixed(1))
      : 0;

    return res.status(200).json({
      success: true,
      module: {
        id: mod.id,
        code: mod.code,
        name: mod.name,
        department: mod.department,
        level: mod.level || null,
        semester: mod.semester,
        maxCat: parseFloat(mod.max_cat) || 40,
        maxExam: parseFloat(mod.max_exam) || 60,
        teacherId: mod.teacher_id || mod.created_by || null,
        teacherName: mod.teacher_name || "Unassigned",
        teacherEmail: mod.teacher_email || null,
        teacherPhone: mod.teacher_phone || null,
        enrolled: students.length,
        avgAttendance,
        avgGrade,
        atRisk: riskDistribution.high,
        riskDistribution,
        attendanceRecordedCount: students.length,
        marksRecordedCount: students.length,
        recentSessions: [],
        recentInterventions: interventionsRes.rows.map((i) => ({
          id: i.id,
          studentId: i.student_id,
          studentName: i.student_name,
          type: i.type,
          note: i.note,
          status: i.status,
          date: i.date ? i.date.toISOString().split("T")[0] : "",
        })),
        students,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new module
 * @route   POST /api/modules
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN, TEACHER)
 */
export const createModule = async (req, res, next) => {
  try {
    const { code, name, department, enrolled, semester, maxCat, maxExam, level } = req.body;

    if (!code || !name || !department || !semester) {
      return res.status(400).json({
        success: false,
        message: "Please provide course code, name, department, and semester."
      });
    }

    if (req.user.role === "CAMPUS_ADMIN") {
      const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [department]);
      if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== req.user.campus) {
        return res.status(400).json({
          success: false,
          message: "You can only create modules for departments that belong to your campus."
        });
      }
    }

    // Check if code already exists
    const checkExists = await query("SELECT id FROM modules WHERE code = $1", [code.toUpperCase()]);
    if (checkExists.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: `A module with course code '${code.toUpperCase()}' already exists.`
      });
    }

    const newId = `m-${Date.now()}`;
    const result = await query(
      `INSERT INTO modules (id, code, name, department, enrolled, semester, max_cat, max_exam, level, created_by) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) 
       RETURNING *`,
      [
        newId,
        code.toUpperCase(),
        name,
        department,
        parseInt(enrolled) || 0,
        semester,
        parseFloat(maxCat) || 40.00,
        parseFloat(maxExam) || 60.00,
        level || "Year 1",
        req.user.id
      ]
    );

    const created = result.rows[0];
    const newModule = {
      id: created.id,
      code: created.code,
      name: created.name,
      department: created.department,
      enrolled: parseInt(created.enrolled) || 0,
      avgAttendance: parseFloat(created.avg_attendance) || 100.00,
      avgGrade: parseFloat(created.avg_grade) || 0.00,
      atRisk: parseInt(created.at_risk) || 0,
      semester: created.semester,
      maxCat: parseFloat(created.max_cat) || 40.00,
      maxExam: parseFloat(created.max_exam) || 60.00,
      level: created.level || "Year 1",
      createdBy: created.created_by
    };

    // Invalidate modules cache and cross-controller dependent teacher caches
    invalidateCache("modules_list");
    invalidateCache("teachers_list");
    invalidateCache("teacher_detail");

    // Emit real-time DB change event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "module_change", action: "create", data: newModule });
    }

    return res.status(201).json({
      success: true,
      message: "Module created successfully.",
      module: newModule
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a module configuration
 * @route   PUT /api/modules/:id
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN, TEACHER)
 */
export const updateModule = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { code, name, department, enrolled, semester, maxCat, maxExam, level } = req.body;

    // Check if module exists
    const checkExists = await query("SELECT id, created_by, department FROM modules WHERE id = $1", [id]);
    if (checkExists.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Module with ID '${id}' not found.`
      });
    }

    const moduleObj = checkExists.rows[0];

    // Teachers can only modify modules they created
    if (req.user.role === "TEACHER" && moduleObj.created_by !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify modules created by other lecturers."
      });
    }

    if (req.user.role === "CAMPUS_ADMIN") {
      const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [moduleObj.department]);
      if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== req.user.campus) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to update modules belonging to another campus."
        });
      }

      // If department is updated, check if new department belongs to the same campus
      if (department) {
        const targetDeptRes = await query("SELECT campus FROM departments WHERE name = $1", [department]);
        if (targetDeptRes.rows.length === 0 || targetDeptRes.rows[0].campus !== req.user.campus) {
          return res.status(400).json({
            success: false,
            message: "You can only update modules to departments belonging to your campus."
          });
        }
      }
    }

    // Check code unique constraints
    if (code) {
      const checkCode = await query("SELECT id FROM modules WHERE code = $1 AND id != $2", [code.toUpperCase(), id]);
      if (checkCode.rows.length > 0) {
        return res.status(400).json({
          success: false,
          message: `Another module with course code '${code.toUpperCase()}' already exists.`
        });
      }
    }

    const result = await query(
      `UPDATE modules 
       SET code = COALESCE($1, code), 
           name = COALESCE($2, name), 
           department = COALESCE($3, department), 
           enrolled = COALESCE($4, enrolled), 
           semester = COALESCE($5, semester), 
           max_cat = COALESCE($6, max_cat), 
           max_exam = COALESCE($7, max_exam),
           level = COALESCE($8, level),
           updated_at = CURRENT_TIMESTAMP 
       WHERE id = $9 
       RETURNING *`,
      [
        code ? code.toUpperCase() : null,
        name || null,
        department || null,
        enrolled !== undefined ? parseInt(enrolled) : null,
        semester || null,
        maxCat !== undefined ? parseFloat(maxCat) : null,
        maxExam !== undefined ? parseFloat(maxExam) : null,
        level || null,
        id
      ]
    );

    const updated = result.rows[0];
    const updatedModule = {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      department: updated.department,
      enrolled: parseInt(updated.enrolled) || 0,
      avgAttendance: parseFloat(updated.avg_attendance) || 100.00,
      avgGrade: parseFloat(updated.avg_grade) || 0.00,
      atRisk: parseInt(updated.at_risk) || 0,
      semester: updated.semester,
      maxCat: parseFloat(updated.max_cat) || 40.00,
      maxExam: parseFloat(updated.max_exam) || 60.00,
      level: updated.level || "Year 1",
      createdBy: updated.created_by
    };

    // Invalidate modules cache and cross-controller dependent teacher caches
    invalidateCache("modules_list");
    invalidateCache("teachers_list");
    invalidateCache("teacher_detail");

    // Emit real-time DB change event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "module_change", action: "update", data: updatedModule });
    }

    return res.status(200).json({
      success: true,
      message: "Module updated successfully.",
      module: updatedModule
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a module
 * @route   DELETE /api/modules/:id
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN)
 */
export const deleteModule = async (req, res, next) => {
  try {
    const { id } = req.params;

    const checkExists = await query("SELECT id, created_by, department FROM modules WHERE id = $1", [id]);
    if (checkExists.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Module with ID '${id}' not found.`
      });
    }

    const moduleObj = checkExists.rows[0];

    // Restrict teachers if they try to delete their own, or require campus/superadmin
    if (req.user.role === "TEACHER" && moduleObj.created_by !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete this module."
      });
    }

    if (req.user.role === "CAMPUS_ADMIN") {
      const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [moduleObj.department]);
      if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== req.user.campus) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to delete modules belonging to another campus."
        });
      }
    }

    await query("DELETE FROM modules WHERE id = $1", [id]);

    // Invalidate modules cache and cross-controller dependent teacher caches
    invalidateCache("modules_list");
    invalidateCache("teachers_list");
    invalidateCache("teacher_detail");

    // Emit real-time DB change event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "module_change", action: "delete", id });
    }

    return res.status(200).json({
      success: true,
      message: "Module deleted successfully."
    });
  } catch (error) {
    next(error);
  }
};
export const getMyModules = getAllModules; // alias just in case
