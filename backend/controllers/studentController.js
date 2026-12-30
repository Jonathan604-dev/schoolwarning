import { calculateStudentRisk } from "../services/riskAnalysisService.js";
import { query } from "../config/db.js";
import { generatePin, hashPin, pinMatches } from "../utils/secret.js";
import { getCache, setCache, invalidateCache } from "../utils/cache.js";

/**
 * @desc    Get all students (with search, risk filters, and module join)
 * @route   GET /api/students
 * @access  Private (Teacher, Campus Admin, Super Admin)
 */
export const getAllStudents = async (req, res, next) => {
  try {
    const { search, riskLevel, department, moduleId } = req.query;

    // Construct serialized key for students list cache
    // Construct serialized key for students list cache (scoped by role and user ID for strict security)
    const cacheKey = `students_list_${req.user.role}_${req.user.id}_${search || "none"}_${riskLevel || "all"}_${department || "all"}_${moduleId || "all"}`;

    const cachedData = getCache(cacheKey);
    if (cachedData) {
      console.log(`[CACHE HIT] Serving students list from memory with filters.`);
      return res.status(200).json(cachedData);
    }

    // Joint query to retrieve student enrollment status (supporting dynamic many-to-many enrollments)
    let queryText = `
      SELECT 
        s.id, s.name, s.email, s.department, s.attendance, s.avg_grade, s.risk_level, 
        s.confidence_score, s.module_id, s.cat_mark, s.exam_mark, s.discipline, 
        s.level, s.reg_no, s.discipline_score, s.fees_paid_percent, s.ai_description, 
        s.ai_recommendations, s.created_at, s.updated_at,
        string_agg(DISTINCT m.name, ', ') AS course_name, 
        string_agg(DISTINCT m.code, ', ') AS course_code,
        MAX(m.created_by) AS teacher_id,
        MAX(u.name) AS teacher_name,
        MAX(d.campus) as campus
      FROM students s 
      LEFT JOIN student_enrollments se ON s.id = se.student_id
      LEFT JOIN modules m ON se.module_id = m.id
      LEFT JOIN users u ON m.created_by = u.id
      LEFT JOIN departments d ON LOWER(s.department) = LOWER(d.name)
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    // Strict security tenancy: teachers can ONLY see students registered in modules they teach
    if (req.user.role === "TEACHER") {
      queryText += ` AND m.created_by = $${paramIndex}`;
      params.push(req.user.id);
      paramIndex++;
    }

    // Strict multi-campus isolation: campus admins can ONLY see students in their campus's departments
    if (req.user.role === "CAMPUS_ADMIN") {
      queryText += ` AND s.department IN (SELECT name FROM departments WHERE campus = $${paramIndex})`;
      params.push(req.user.campus || "Nyagatare");
      paramIndex++;
    }

    if (search) {
      queryText += ` AND (LOWER(s.name) LIKE LOWER($${paramIndex}) OR LOWER(s.email) LIKE LOWER($${paramIndex}) OR LOWER(s.reg_no) LIKE LOWER($${paramIndex}))`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    if (riskLevel && riskLevel !== "all") {
      queryText += ` AND LOWER(s.risk_level) = LOWER($${paramIndex})`;
      params.push(riskLevel);
      paramIndex++;
    }

    if (department && department !== "all") {
      queryText += ` AND LOWER(s.department) = LOWER($${paramIndex})`;
      params.push(department);
      paramIndex++;
    }

    if (moduleId && moduleId !== "all") {
      queryText += ` AND se.module_id = $${paramIndex}`;
      params.push(moduleId);
      paramIndex++;
    }

    queryText += " GROUP BY s.id ORDER BY s.created_at DESC";

    const result = await query(queryText, params);

    // Map DB columns to camelCase expected by the React frontend
    const students = result.rows.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      department: s.department,
      attendance: parseFloat(s.attendance) || 0.00,
      avgGrade: parseFloat(s.avg_grade) || 0.00,
      grade: parseFloat(s.avg_grade) || 0.00, // alias for standard listings
      riskLevel: s.risk_level,
      confidenceScore: parseFloat(s.confidence_score) || 100.00,
      moduleId: s.module_id,
      courseName: s.course_name,
      courseCode: s.course_code,
      teacherId: s.teacher_id || null,
      teacherName: s.teacher_name || "Unassigned",
      course: s.course_code ? `${s.course_code} - ${s.course_name}` : "Not Enrolled",
      cat: parseFloat(s.cat_mark) || 0.00,
      exam: parseFloat(s.exam_mark) || 0.00,
      discipline: s.discipline || "Good",
      level: s.level || "Year 1",
      regNo: s.reg_no,
      campus: s.campus || "Unknown"
    }));

    const payload = {
      success: true,
      count: students.length,
      students,
    };

    setCache(cacheKey, payload);
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get a single student by ID with dynamic risk profile and logs
 * @route   GET /api/students/:id
 * @access  Private
 */
export const getStudentById = async (req, res, next) => {
  try {
    const studentId = req.params.id;
    const cacheKey = `student_detail_${studentId}`;

    const cachedData = getCache(cacheKey);
    if (cachedData) {
      console.log(`[CACHE HIT] Serving student details from memory for ID: ${studentId}`);
      return res.status(200).json(cachedData);
    }

    const studentResult = await query(
      `SELECT s.*, m.name AS course_name, m.code AS course_code, m.created_by AS module_created_by,
              m.max_cat AS max_cat, m.max_exam AS max_exam, u.name AS teacher_name
       FROM students s 
       LEFT JOIN modules m ON s.module_id = m.id 
       LEFT JOIN users u ON m.created_by = u.id
       WHERE s.id = $1`,
      [studentId]
    );
    const s = studentResult.rows[0];

    if (!s) {
      return res.status(404).json({
        success: false,
        message: `Student with ID ${studentId} not found.`,
      });
    }

    // Strict multi-tenancy verification
    if (req.user.role === "TEACHER" && s.module_created_by !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view student details for other modules."
      });
    }

    if (req.user.role === "CAMPUS_ADMIN") {
      const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [s.department]);
      if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== req.user.campus) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view student details for another campus."
        });
      }
    }

    // Query historical interventions and all enrolled modules for this student
    const [intResult, enrolledModsRes] = await Promise.all([
      query("SELECT * FROM interventions WHERE student_id = $1 ORDER BY date DESC", [studentId]),
      query(
        `SELECT em.id, em.code, em.name, em.department, em.level, em.semester,
                em.max_cat, em.max_exam, em.created_by AS teacher_id, eu.name AS teacher_name
         FROM student_enrollments se
         JOIN modules em ON se.module_id = em.id
         LEFT JOIN users eu ON em.created_by = eu.id
         WHERE se.student_id = $1`,
        [studentId]
      ),
    ]);

    // Dynamic database caching logic for AI insights
    let aiDescription = s.ai_description;
    let aiRecommendations = s.ai_recommendations ? JSON.parse(s.ai_recommendations) : null;
    const disciplineScore =
      s.discipline_score !== null && s.discipline_score !== undefined ? parseInt(s.discipline_score, 10) : null;
    const feesPaidPercent =
      s.fees_paid_percent !== null && s.fees_paid_percent !== undefined ? parseInt(s.fees_paid_percent, 10) : null;

    let riskLevel = s.risk_level;
    let confidenceScore = parseFloat(s.confidence_score) || 0;

    if (!aiDescription || !aiRecommendations) {
      console.log(`[AI INSIGHTS CACHE MISS] Generating initial AI insights for student ID: ${studentId}...`);

      const riskAnalysis = await calculateStudentRisk(
        parseFloat(s.attendance) || 0.00,
        parseFloat(s.avg_grade) || 0.00,
        {
          lmsActivityCount: parseFloat(s.attendance) > 90 ? 48 : 14,
          discipline: s.discipline || "Good",
          level: s.level || "Year 1"
        }
      );

      aiDescription = riskAnalysis.analysis.description;
      aiRecommendations = riskAnalysis.analysis.recommendations;
      riskLevel = riskAnalysis.riskLevel;
      confidenceScore = riskAnalysis.confidenceScore;

      // Update student table with initial cached AI insights
      await query(
        `UPDATE students 
         SET risk_level = $1, 
             confidence_score = $2, 
             ai_description = $3, 
             ai_recommendations = $4,
             discipline_score = $5,
             fees_paid_percent = $6
         WHERE id = $7`,
        [
          riskLevel,
          confidenceScore,
          aiDescription,
          JSON.stringify(aiRecommendations),
          disciplineScore,
          feesPaidPercent,
          studentId
        ]
      );
    }

    // Format DB student profile
    const enrolledModules = enrolledModsRes.rows.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      department: m.department,
      level: m.level,
      semester: m.semester,
      teacherId: m.teacher_id || null,
      teacherName: m.teacher_name || "Unassigned",
      maxCat: parseFloat(m.max_cat) || 40,
      maxExam: parseFloat(m.max_exam) || 60,
      attendance: parseFloat(s.attendance) || 0,
      avgGrade: parseFloat(s.avg_grade) || 0,
      riskLevel,
    }));
    if (s.module_id && s.course_code && !enrolledModules.some((m) => m.id === s.module_id)) {
      enrolledModules.unshift({
        id: s.module_id,
        code: s.course_code,
        name: s.course_name,
        department: s.department,
        level: s.level,
        teacherId: s.module_created_by || null,
        teacherName: s.teacher_name || "Unassigned",
        maxCat: parseFloat(s.max_cat) || 40,
        maxExam: parseFloat(s.max_exam) || 60,
        attendance: parseFloat(s.attendance) || 0,
        avgGrade: parseFloat(s.avg_grade) || 0,
        riskLevel,
      });
    }

    const student = {
      id: s.id,
      regNo: s.reg_no || null,
      name: s.name,
      email: s.email,
      department: s.department,
      level: s.level || null,
      attendance: parseFloat(s.attendance) || 0.00,
      avgGrade: parseFloat(s.avg_grade) || 0.00,
      riskLevel: riskLevel,
      confidenceScore: confidenceScore,
      moduleId: s.module_id,
      courseName: s.course_name,
      courseCode: s.course_code,
      teacherId: s.module_created_by || null,
      teacherName: s.teacher_name || "Unassigned",
      maxCat: parseFloat(s.max_cat) || 40,
      maxExam: parseFloat(s.max_exam) || 60,
      course: s.course_code ? `${s.course_code} - ${s.course_name}` : "Not Enrolled",
      createdAt: s.created_at,
      cat: parseFloat(s.cat_mark) || 0.00,
      exam: parseFloat(s.exam_mark) || 0.00,
      discipline: s.discipline || "Good",
      disciplineScore,
      feesPaidPercent,
      aiDescription,
      aiRecommendations,
      enrolledModules,
      interventions: intResult.rows.map((i) => ({
        id: i.id,
        type: i.type,
        note: i.note,
        status: i.status,
        date: i.date.toISOString().split("T")[0],
      })),
    };

    const payload = {
      success: true,
      student,
      riskDetails: {
        confidenceScore,
        riskLevel,
        evaluatedAt: new Date().toISOString(),
        analysis: {
          description: aiDescription,
          recommendations: aiRecommendations,
          factors: {
            attendanceRisk: parseFloat(s.attendance) < 80 ? "Critical factor" : "Normal",
            gradeRisk: parseFloat(s.avg_grade) < 60 ? "Critical factor" : "Normal",
          }
        }
      },
    };

    setCache(cacheKey, payload);
    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

export const createStudent = async (req, res, next) => {
  try {
    const { id, name, email, department, attendance, avgGrade, moduleId, cat, exam, discipline, level, regNo } = req.body;

    if (!id || !name || !email) {
      return res.status(400).json({
        success: false,
        message: "Please include Student ID, name, and email for registration.",
      });
    }

    // Verify department campus for CAMPUS_ADMIN and TEACHER
    if (req.user.role === "CAMPUS_ADMIN" || req.user.role === "TEACHER") {
      const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [department || "Computer Science"]);
      if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== req.user.campus) {
        return res.status(400).json({
          success: false,
          message: "You can only register students to departments that belong to your campus."
        });
      }
    }

    // Check duplicate ID
    const idCheck = await query("SELECT id FROM students WHERE LOWER(id) = LOWER($1)", [id.trim()]);
    if (idCheck.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: `A student with the ID "${id.trim()}" already exists.`,
      });
    }

    // Check duplicate email
    const duplicateCheck = await query("SELECT id FROM students WHERE LOWER(email) = LOWER($1)", [email]);
    if (duplicateCheck.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "A student with this email address already exists.",
      });
    }

    const attendanceNum = isNaN(parseFloat(attendance)) ? 0.00 : parseFloat(attendance);
    const catNum = isNaN(parseFloat(cat)) ? 0.00 : parseFloat(cat);
    const examNum = isNaN(parseFloat(exam)) ? 0.00 : parseFloat(exam);
    const gradeNum = isNaN(parseFloat(avgGrade)) ? (catNum + examNum) : parseFloat(avgGrade);
    const finalDiscipline = discipline || "Good";
    const finalLevel = level || "Year 1";
    const finalRegNo = regNo ? regNo.trim() : `REG/2026/${Math.floor(100 + Math.random() * 900)}`;

    // Dynamic risk index evaluation via service
    const riskReport = await calculateStudentRisk(attendanceNum, gradeNum);
    const finalId = id.trim();

    // Insert student profile into Neon Postgres
    await query(
      `INSERT INTO students (id, name, email, department, attendance, avg_grade, risk_level, confidence_score, module_id, cat_mark, exam_mark, discipline, level, reg_no)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        finalId,
        name,
        email,
        department || "Computer Science",
        attendanceNum,
        gradeNum,
        riskReport.riskLevel,
        riskReport.confidenceScore,
        moduleId || null,
        catNum,
        examNum,
        finalDiscipline,
        finalLevel,
        finalRegNo
      ]
    );

    // Sync student_enrollments table if moduleId is set
    if (moduleId) {
      const enrollmentId = `se-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      await query(
        "INSERT INTO student_enrollments (id, student_id, module_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [enrollmentId, finalId, moduleId]
      );

      // Update module's enrolled student count dynamically
      const countRes = await query("SELECT COUNT(*) FROM student_enrollments WHERE module_id = $1", [moduleId]);
      const count = parseInt(countRes.rows[0].count) || 0;
      await query("UPDATE modules SET enrolled = $1 WHERE id = $2", [count, moduleId]);
    }

    // Fetch newly created student with module data to return it
    const createdResult = await query(
      `SELECT s.*, m.name AS course_name, m.code AS course_code 
       FROM students s 
       LEFT JOIN modules m ON s.module_id = m.id 
       WHERE s.id = $1`,
      [finalId]
    );
    const created = createdResult.rows[0];

    const newStudent = {
      id: created.id,
      name: created.name,
      email: created.email,
      department: created.department,
      attendance: isNaN(parseFloat(created.attendance)) ? 0.00 : parseFloat(created.attendance),
      avgGrade: isNaN(parseFloat(created.avg_grade)) ? 0.00 : parseFloat(created.avg_grade),
      grade: isNaN(parseFloat(created.avg_grade)) ? 0.00 : parseFloat(created.avg_grade),
      riskLevel: created.risk_level,
      confidenceScore: isNaN(parseFloat(created.confidence_score)) ? 100.00 : parseFloat(created.confidence_score),
      moduleId: created.module_id,
      courseName: created.course_name,
      courseCode: created.course_code,
      course: created.course_code ? `${created.course_code} - ${created.course_name}` : "Not Enrolled",
      createdAt: created.created_at,
      cat: parseFloat(created.cat_mark) || 0.00,
      exam: parseFloat(created.exam_mark) || 0.00,
      discipline: created.discipline || "Good",
      level: created.level || "Year 1",
      regNo: created.reg_no,
      interventions: [],
    };

    // Invalidate students cache and dependent teacher/module queries
    invalidateCache("students_list");
    invalidateCache("teachers_list");
    invalidateCache("teacher_detail");
    invalidateCache("modules_list");

    // Emit real-time DB change event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "student_change", action: "create", id: newStudent.id });
    }

    res.status(201).json({
      success: true,
      message: `Student registration successful. Dynamic risk level calculated: ${riskReport.riskLevel}`,
      student: newStudent,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update student grades, attendance, or details
 * @route   PUT /api/students/:id
 * @access  Private (Teacher, Campus Admin, Super Admin)
 */
export const updateStudent = async (req, res, next) => {
  try {
    const studentId = req.params.id;
    const studentResult = await query("SELECT * FROM students WHERE id = $1", [studentId]);
    const s = studentResult.rows[0];

    if (!s) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found.",
      });
    }

    // Strict multi-campus verification
    if (req.user.role === "CAMPUS_ADMIN" || req.user.role === "TEACHER") {
      let isAuthorized = false;

      // Teachers are authorized if they teach one of the student's enrolled modules
      if (req.user.role === "TEACHER") {
        const teachRes = await query(`
          SELECT 1 FROM student_enrollments se
          JOIN modules m ON se.module_id = m.id
          WHERE se.student_id = $1 AND m.created_by = $2
        `, [studentId, req.user.id]);

        if (teachRes.rows.length > 0) {
          isAuthorized = true;
        }
      }

      if (!isAuthorized) {
        const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [s.department]);
        if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== req.user.campus) {
          return res.status(403).json({
            success: false,
            message: "You are not authorized to update students belonging to another campus."
          });
        }
      }

      // If updating department, check if new department belongs to the same campus
      if (req.body.department) {
        const targetDeptRes = await query("SELECT campus FROM departments WHERE name = $1", [req.body.department]);
        if (targetDeptRes.rows.length === 0 || targetDeptRes.rows[0].campus !== req.user.campus) {
          return res.status(400).json({
            success: false,
            message: "You can only update students to departments belonging to your campus."
          });
        }
      }
    }

    const { name, email, department, attendance, avgGrade, moduleId, cat, exam, discipline } = req.body;

    const finalName = name || s.name;
    const finalEmail = email || s.email;
    const finalDepartment = department || s.department;
    const finalAttendance = attendance !== undefined ? parseFloat(attendance) : parseFloat(s.attendance);
    const finalCat = cat !== undefined ? parseFloat(cat) : parseFloat(s.cat_mark);
    const finalExam = exam !== undefined ? parseFloat(exam) : parseFloat(s.exam_mark);
    const finalGrade = avgGrade !== undefined ? parseFloat(avgGrade) : (cat !== undefined || exam !== undefined ? (finalCat + finalExam) : parseFloat(s.avg_grade));
    const finalDiscipline = discipline !== undefined ? discipline : s.discipline;

    // Standardize module selection - empty strings become null
    const finalModuleId = moduleId === "" ? null : (moduleId || s.module_id);

    // Re-evaluate retention danger indices if grades or presence values shifted
    const riskReport = await calculateStudentRisk(finalAttendance, finalGrade);

    // Save changes to database
    await query(
      `UPDATE students 
       SET name = $1, 
           email = $2, 
           department = $3, 
           attendance = $4, 
           avg_grade = $5, 
           risk_level = $6, 
           confidence_score = $7, 
           module_id = $8,
           cat_mark = $9,
           exam_mark = $10,
           discipline = $11,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $12`,
      [
        finalName,
        finalEmail,
        finalDepartment,
        finalAttendance,
        finalGrade,
        riskReport.riskLevel,
        riskReport.confidenceScore,
        finalModuleId,
        finalCat,
        finalExam,
        finalDiscipline,
        studentId,
      ]
    );

    // Sync student_enrollments table if moduleId is provided in request body
    if (moduleId !== undefined) {
      // Delete existing enrollments
      await query("DELETE FROM student_enrollments WHERE student_id = $1", [studentId]);

      // Insert new enrollment if selected module is valid
      if (finalModuleId) {
        const enrollmentId = `se-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        await query(
          "INSERT INTO student_enrollments (id, student_id, module_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
          [enrollmentId, studentId, finalModuleId]
        );
      }

      // Update enrolled counts for all modules that might have changed
      const modulesToUpdate = [];
      if (s.module_id) modulesToUpdate.push(s.module_id);
      if (finalModuleId && finalModuleId !== s.module_id) modulesToUpdate.push(finalModuleId);

      for (const mId of modulesToUpdate) {
        const countRes = await query("SELECT COUNT(*) FROM student_enrollments WHERE module_id = $1", [mId]);
        const count = parseInt(countRes.rows[0].count) || 0;
        await query("UPDATE modules SET enrolled = $1 WHERE id = $2", [count, mId]);
      }
    }

    // Fetch student with updated details and modules
    const updatedResult = await query(
      `SELECT s.*, m.name AS course_name, m.code AS course_code 
       FROM students s 
       LEFT JOIN modules m ON s.module_id = m.id 
       WHERE s.id = $1`,
      [studentId]
    );
    const updated = updatedResult.rows[0];

    const updatedStudent = {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      department: updated.department,
      attendance: isNaN(parseFloat(updated.attendance)) ? 0.00 : parseFloat(updated.attendance),
      avgGrade: isNaN(parseFloat(updated.avg_grade)) ? 0.00 : parseFloat(updated.avg_grade),
      grade: isNaN(parseFloat(updated.avg_grade)) ? 0.00 : parseFloat(updated.avg_grade),
      riskLevel: updated.risk_level,
      confidenceScore: isNaN(parseFloat(updated.confidence_score)) ? 100.00 : parseFloat(updated.confidence_score),
      moduleId: updated.module_id,
      courseName: updated.course_name,
      courseCode: updated.course_code,
      course: updated.course_code ? `${updated.course_code} - ${updated.course_name}` : "Not Enrolled",
      createdAt: updated.created_at,
      cat: parseFloat(updated.cat_mark) || 0.00,
      exam: parseFloat(updated.exam_mark) || 0.00,
      discipline: updated.discipline || "Good"
    };

    // Evict cache queries
    invalidateCache("students_list");
    invalidateCache(`student_detail_${studentId}`);
    invalidateCache("teachers_list");
    invalidateCache("teacher_detail");
    invalidateCache("modules_list");

    // Emit real-time DB change event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "student_change", action: "update", id: updatedStudent.id });
    }

    res.status(200).json({
      success: true,
      message: "Student records updated successfully.",
      student: updatedStudent,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete student profile
 * @route   DELETE /api/students/:id
 * @access  Private (Campus Admin, Super Admin)
 */
export const deleteStudent = async (req, res, next) => {
  try {
    const studentId = req.params.id;
    const studentResult = await query("SELECT name, department FROM students WHERE id = $1", [studentId]);
    const s = studentResult.rows[0];

    if (!s) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found.",
      });
    }

    if (req.user.role === "CAMPUS_ADMIN") {
      const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [s.department]);
      if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== req.user.campus) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to delete students belonging to another campus."
        });
      }
    }

    await query("DELETE FROM students WHERE id = $1", [studentId]);

    // Evict cache
    invalidateCache("students_list");
    invalidateCache(`student_detail_${studentId}`);
    invalidateCache("teachers_list");
    invalidateCache("teacher_detail");
    invalidateCache("modules_list");

    // Emit real-time DB change event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "student_change", action: "delete", id: studentId });
    }

    res.status(200).json({
      success: true,
      message: `Student profile for ${s.name} deleted successfully.`,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Trigger counseling / counseling log for student
 * @route   POST /api/students/:id/intervene
 * @access  Private
 */
export const triggerIntervention = async (req, res, next) => {
  try {
    const studentId = req.params.id;
    const studentResult = await query("SELECT name FROM students WHERE id = $1", [studentId]);
    const s = studentResult.rows[0];

    if (!s) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found.",
      });
    }

    const { type, note } = req.body;
    const intId = `int-${Date.now()}`;
    const dateStr = new Date().toISOString().split("T")[0];

    // Insert intervention log
    await query(
      `INSERT INTO interventions (id, student_id, type, note, status, date)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        intId,
        studentId,
        type || "Counselling Advisory Dispatch",
        note || "Pre-emptive action scheduled automatically via dropout alarm criteria.",
        "Scheduled",
        dateStr,
      ]
    );

    // Evict cached student profile details to update list history
    invalidateCache(`student_detail_${studentId}`);

    res.status(200).json({
      success: true,
      message: `Counselling and intervention dispatch successfully scheduled for ${s.name}.`,
      intervention: {
        id: intId,
        type: type || "Counselling Advisory Dispatch",
        note: note || "Pre-emptive action scheduled automatically via dropout alarm criteria.",
        status: "Scheduled",
        date: dateStr,
      },
    });
  } catch (error) {
    next(error);
  }
};

const PIN_ERROR = "Registration number or PIN is incorrect. Ask your class teacher or the school office for your PIN.";

const hasValidPin = async (studentId, pin) => {
  const result = await query("SELECT pin_hash FROM enrollment_pins WHERE student_id = $1", [studentId]);
  return pinMatches(studentId, pin, result.rows[0]?.pin_hash);
};

/**
 * @desc    Generate enrollment PINs (returned once, stored hashed)
 * @route   POST /api/students/enrollment-pins
 * @access  Private (Admins only)
 */
export const generateEnrollmentPins = async (req, res, next) => {
  try {
    const { resetAll, studentIds } = req.body || {};
    const only = Array.isArray(studentIds) ? studentIds : null;
    const result = await query(
      `SELECT s.id, s.name, s.reg_no, s.level FROM students s
       LEFT JOIN enrollment_pins p ON p.student_id = s.id
       WHERE (CASE WHEN $1::text[] IS NOT NULL THEN s.id = ANY($1) ELSE $2 OR p.student_id IS NULL END)
         AND ($3::text IS NULL OR s.department IN (SELECT name FROM departments WHERE campus = $3))
       ORDER BY s.level, s.name`,
      [only, resetAll === true, req.user.role === "CAMPUS_ADMIN" ? req.user.campus : null]
    );
    const pins = result.rows.map((s) => ({ studentId: s.id, name: s.name, regNo: s.reg_no, level: s.level, pin: generatePin() }));
    if (pins.length) {
      await query(
        `INSERT INTO enrollment_pins (student_id, pin_hash)
         SELECT * FROM UNNEST($1::text[], $2::text[])
         ON CONFLICT (student_id) DO UPDATE SET pin_hash = EXCLUDED.pin_hash, created_at = CURRENT_TIMESTAMP`,
        [pins.map((p) => p.studentId), pins.map((p) => hashPin(p.studentId, p.pin))]
      );
    }
    res.status(200).json({ success: true, count: pins.length, pins });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Verify student ID/Reg No and return eligible modules of their Year/Level
 * @route   POST /api/students/verify-enrollment
 * @access  Public
 */
export const verifyEnrollment = async (req, res, next) => {
  try {
    const { regNo, studentId, pin } = req.body || {};
    const lookup = String(regNo || studentId || "").trim();
    if (!lookup) {
      return res.status(400).json({
        success: false,
        message: "Registration Number or Student ID is required."
      });
    }

    // Match by reg_no or id
    const studentResult = await query(
      "SELECT * FROM students WHERE LOWER(reg_no) = LOWER($1) OR LOWER(id) = LOWER($1)",
      [lookup]
    );
    const s = studentResult.rows[0];

    if (!s || !(await hasValidPin(s.id, pin))) {
      return res.status(403).json({ success: false, message: PIN_ERROR });
    }

    // Backfill reg_no if missing so every student has a Registration Number
    let effectiveRegNo = s.reg_no;
    if (!effectiveRegNo) {
      effectiveRegNo = `GSN-${new Date().getFullYear()}-${String(s.id).replace(/[^a-zA-Z0-9]/g, "").slice(-4).toUpperCase()}`;
      await query("UPDATE students SET reg_no = $1 WHERE id = $2", [effectiveRegNo, s.id]);
    }

    // Query modules (prefer same level, or all active modules if level matches none)
    let modulesResult = await query(
      "SELECT m.*, u.name AS teacher_name FROM modules m LEFT JOIN users u ON m.created_by = u.id WHERE LOWER(m.level) = LOWER($1)",
      [s.level]
    );
    if (modulesResult.rows.length === 0) {
      modulesResult = await query(
        "SELECT m.*, u.name AS teacher_name FROM modules m LEFT JOIN users u ON m.created_by = u.id ORDER BY m.code ASC"
      );
    }

    // Query current enrolled module IDs for this student
    const currentEnrolledResult = await query(
      "SELECT module_id FROM student_enrollments WHERE student_id = $1",
      [s.id]
    );
    const enrolledModuleIds = currentEnrolledResult.rows.map((r) => r.module_id);
    if (s.module_id && !enrolledModuleIds.includes(s.module_id)) {
      enrolledModuleIds.push(s.module_id);
    }

    const mappedModules = modulesResult.rows.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      department: m.department,
      level: m.level,
      teacherName: m.teacher_name || "Class Teacher"
    }));
    const enrolledModules = mappedModules.filter((m) => enrolledModuleIds.includes(m.id));

    res.status(200).json({
      success: true,
      student: {
        id: s.id,
        name: s.name,
        department: s.department,
        level: s.level,
        regNo: effectiveRegNo,
        campus: "Nyagatare",
        enrolledModules,
      },
      enrolledModuleIds,
      modules: mappedModules
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Submit student multi-module self-enrollment choices
 * @route   POST /api/students/enroll
 * @access  Public
 */
export const enrollStudent = async (req, res, next) => {
  try {
    const { studentId, moduleIds, pin } = req.body;
    if (!studentId || !Array.isArray(moduleIds)) {
      return res.status(400).json({
        success: false,
        message: "Student ID and target modules array are required."
      });
    }

    // Verify student exists
    const studentResult = await query("SELECT * FROM students WHERE id = $1", [studentId]);
    const s = studentResult.rows[0];
    if (!s || !(await hasValidPin(s.id, pin))) {
      return res.status(403).json({ success: false, message: PIN_ERROR });
    }

    // Reject unknown modules before touching existing enrollments
    const uniqueModuleIds = [...new Set(moduleIds)];
    const validRes = await query("SELECT id FROM modules WHERE id = ANY($1)", [uniqueModuleIds]);
    if (validRes.rows.length !== uniqueModuleIds.length) {
      return res.status(400).json({
        success: false,
        message: "One or more selected subjects do not exist."
      });
    }

    // 1. Delete all previous enrollments for this student
    await query("DELETE FROM student_enrollments WHERE student_id = $1", [studentId]);

    // 2. Insert new enrollments
    if (uniqueModuleIds.length > 0) {
      const insertPromises = uniqueModuleIds.map((modId) => {
        const enrollmentId = `se-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        return query(
          "INSERT INTO student_enrollments (id, student_id, module_id) VALUES ($1, $2, $3)",
          [enrollmentId, studentId, modId]
        );
      });
      await Promise.all(insertPromises);

      // Link one of the modules as the default primary module_id in the students table to avoid breaking legacy queries
      await query("UPDATE students SET module_id = $1 WHERE id = $2", [uniqueModuleIds[0], studentId]);
    } else {
      await query("UPDATE students SET module_id = NULL WHERE id = $2", [studentId]);
    }

    // 3. Update enrolled student count dynamically in all modules table
    const allModulesResult = await query("SELECT id FROM modules");
    const updateCountPromises = allModulesResult.rows.map(async (m) => {
      const countRes = await query("SELECT COUNT(*) FROM student_enrollments WHERE module_id = $1", [m.id]);
      const count = parseInt(countRes.rows[0].count) || 0;
      return query("UPDATE modules SET enrolled = $1 WHERE id = $2", [count, m.id]);
    });
    await Promise.all(updateCountPromises);

    // Evict all caches globally to load real time changes
    invalidateCache("students_list");
    invalidateCache("modules_list");
    invalidateCache("teachers_list");
    invalidateCache(`student_detail_${studentId}`);

    // Emit real-time DB change event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "student_change", action: "update", id: studentId });
    }

    res.status(200).json({
      success: true,
      message: "Congratulations! Your self-enrollment was processed successfully."
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get recent interventions
 * @route   GET /api/students/interventions/recent
 * @access  Private
 */
export const getRecentInterventions = async (req, res, next) => {
  try {
    let queryText = `
      SELECT DISTINCT i.id, i.student_id, i.type, i.note, i.status, i.date, i.created_at,
             s.name as student_name, s.department as student_department
      FROM interventions i
      JOIN students s ON i.student_id = s.id
    `;
    const params = [];

    if (req.user.role === "CAMPUS_ADMIN") {
      queryText += ` WHERE s.department IN (SELECT name FROM departments WHERE campus = $1)`;
      params.push(req.user.campus || "Nyagatare");
    } else if (req.user.role === "TEACHER") {
      queryText += ` LEFT JOIN student_enrollments se ON s.id = se.student_id
                     LEFT JOIN modules m ON se.module_id = m.id
                     WHERE m.created_by = $1`;
      params.push(req.user.id);
    }

    queryText += ` ORDER BY i.created_at DESC LIMIT 5`;

    const result = await query(queryText, params);

    const interventions = result.rows.map((i) => ({
      id: i.id,
      studentId: i.student_id,
      studentName: i.student_name,
      studentDepartment: i.student_department,
      type: i.type,
      note: i.note,
      status: i.status,
      date: i.date ? new Date(i.date).toISOString().split("T")[0] : new Date().toISOString().split("T")[0]
    }));

    res.status(200).json({
      success: true,
      interventions
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Re-run dynamic AI risk analyzer for a student with optional sliders override
 * @route   POST /api/students/:id/re-run-analyzer
 * @access  Private
 */
export const rerunStudentAnalyzer = async (req, res, next) => {
  try {
    const studentId = req.params.id;
    const { disciplineScore, feesPaidPercent } = req.body;

    const studentResult = await query("SELECT * FROM students WHERE id = $1", [studentId]);
    const s = studentResult.rows[0];

    if (!s) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found in campus database.",
      });
    }

    const attendanceNum = parseFloat(s.attendance) || 0.00;
    const gradeNum = parseFloat(s.avg_grade) || 0.00;

    // Use requested slider overrides, or fallback to database values
    const finalDisciplineScore = disciplineScore !== undefined ? parseInt(disciplineScore) : (s.discipline_score || 82);
    const finalFeesPaidPercent = feesPaidPercent !== undefined ? parseInt(feesPaidPercent) : (s.fees_paid_percent || 60);

    // Dynamic risk index evaluation via AI service
    console.log(`[AI ANALYZER RE-RUN] Querying GROQ AI service for student: ${s.name} (Attendance: ${attendanceNum}%, Grade: ${gradeNum}%, Discipline: ${finalDisciplineScore}, Fees Paid: ${finalFeesPaidPercent}%)`);

    const riskAnalysis = await calculateStudentRisk(attendanceNum, gradeNum, {
      lmsActivityCount: attendanceNum > 90 ? 48 : 14,
      discipline: finalDisciplineScore >= 85 ? "Excellent" : finalDisciplineScore >= 70 ? "Good" : "Fair",
      level: s.level || "Year 1"
    });

    const updatedRiskLevel = riskAnalysis.riskLevel;
    const updatedConfidenceScore = riskAnalysis.confidenceScore;
    const updatedAiDescription = riskAnalysis.analysis.description;
    const updatedAiRecommendations = riskAnalysis.analysis.recommendations;

    // Update database record with fresh AI insights and slider values
    await query(
      `UPDATE students 
       SET risk_level = $1, 
           confidence_score = $2, 
           ai_description = $3, 
           ai_recommendations = $4,
           discipline_score = $5,
           fees_paid_percent = $6
       WHERE id = $7`,
      [
        updatedRiskLevel,
        updatedConfidenceScore,
        updatedAiDescription,
        JSON.stringify(updatedAiRecommendations),
        finalDisciplineScore,
        finalFeesPaidPercent,
        studentId
      ]
    );

    // Evict cache to ensure fresh fetch
    invalidateCache("students_list");
    invalidateCache(`student_detail_${studentId}`);

    // Emit real-time update event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "student_change", action: "update", id: studentId });
    }

    res.status(200).json({
      success: true,
      message: "AI Predictive Analytics successfully regenerated and saved in the G.S NYAGATARE database!",
      student: {
        id: s.id,
        name: s.name,
        riskLevel: updatedRiskLevel,
        confidenceScore: updatedConfidenceScore,
        disciplineScore: finalDisciplineScore,
        feesPaidPercent: finalFeesPaidPercent,
        aiDescription: updatedAiDescription,
        aiRecommendations: updatedAiRecommendations
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Re-run AI risk analysis for all students in the database
 * @route   POST /api/students/re-analyze-all
 * @access  Private (Admins only)
 */
export const reanalyzeAllStudents = async (req, res, next) => {
  try {
    console.log(`[CENTRAL AI COMPILATION] Running Groq risk engine for campus rosters...`);

    // Fetch students
    let queryText = "SELECT * FROM students";
    const params = [];
    if (req.user.role === "CAMPUS_ADMIN") {
      queryText += " WHERE department IN (SELECT name FROM departments WHERE campus = $1)";
      params.push(req.user.campus || "Nyagatare");
    }
    const studentsResult = await query(queryText, params);
    const students = studentsResult.rows;

    const updatedStudents = [];

    // Map over all students and run the calculateStudentRisk service
    for (const s of students) {
      const attendanceNum = parseFloat(s.attendance) || 0.00;
      const gradeNum = parseFloat(s.avg_grade) || 0.00;
      const disciplineScore = s.discipline_score !== null && s.discipline_score !== undefined ? parseInt(s.discipline_score) : 82;
      const feesPaidPercent = s.fees_paid_percent !== null && s.fees_paid_percent !== undefined ? parseInt(s.fees_paid_percent) : 60;

      // Run risk analysis (this will check the Groq API key and execute the real Groq completion or fallback)
      const riskAnalysis = await calculateStudentRisk(attendanceNum, gradeNum, {
        lmsActivityCount: attendanceNum > 90 ? 48 : 14,
        disciplineScore,
        feesPaidPercent,
        level: s.level || "Year 1"
      });

      const updatedRiskLevel = riskAnalysis.riskLevel;
      const updatedConfidenceScore = riskAnalysis.confidenceScore;
      const updatedAiDescription = riskAnalysis.analysis.description;
      const updatedAiRecommendations = riskAnalysis.analysis.recommendations;

      // Persist the freshly generated risk levels and descriptions in the students table
      await query(
        `UPDATE students 
         SET risk_level = $1, 
             confidence_score = $2, 
             ai_description = $3, 
             ai_recommendations = $4
         WHERE id = $5`,
        [
          updatedRiskLevel,
          updatedConfidenceScore,
          updatedAiDescription,
          JSON.stringify(updatedAiRecommendations),
          s.id
        ]
      );

      updatedStudents.push({
        id: s.id,
        name: s.name,
        riskLevel: updatedRiskLevel,
        confidenceScore: updatedConfidenceScore
      });
    }

    // Evict all related cache elements
    invalidateCache("students_list");

    // Evict individual detail caches
    for (const s of students) {
      invalidateCache(`student_detail_${s.id}`);
    }

    // Emit real-time reload event via Socket.io
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "student_change", action: "reanalyze_all" });
    }

    res.status(200).json({
      success: true,
      message: `AI Retention predictive compiling finished successfully! Recalculated ${students.length} students.`,
      count: students.length
    });
  } catch (error) {
    next(error);
  }
};


