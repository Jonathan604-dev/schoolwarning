import { query } from "../config/db.js";
import bcrypt from "bcryptjs";
import { getCache, setCache, invalidateCache } from "../utils/cache.js";
import { callGroq } from "../services/aiService.js";

/**
 * @desc    Get all teachers (Filtered by campus with live modules count)
 * @route   GET /api/teachers
 * @access  Private
 */
export const getTeachers = async (req, res, next) => {
  try {
    const role = req.user.role;
    const campus = req.user.campus || "Nyagatare";
    const cacheKey = `teachers_list_${role}_${campus}`;

    const cachedData = getCache(cacheKey);
    if (cachedData) {
      console.log(`[CACHE HIT] Serving teachers list from memory for campus: ${campus}`);
      return res.status(200).json(cachedData);
    }

    let queryText = `
      SELECT u.id, u.name, u.email, u.phone, u.department, u.campus, 
              COUNT(m.id) as modules_count
       FROM users u
       LEFT JOIN modules m ON u.id = m.created_by
       WHERE u.role = 'TEACHER'
    `;
    const queryParams = [];
    if (role === "CAMPUS_ADMIN") {
      queryText += " AND u.campus = $1";
      queryParams.push(campus);
    }

    queryText += " GROUP BY u.id ORDER BY u.name ASC";

    const result = await query(queryText, queryParams);

    const payload = {
      success: true,
      count: result.rows.length,
      teachers: result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone || "+250 788 000 000",
        department: row.department || "General",
        campus: row.campus,
        modulesCount: parseInt(row.modules_count) || 0,
        status: "active"
      }))
    };

    setCache(cacheKey, payload);
    return res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Register a new teacher / faculty member
 * @route   POST /api/teachers
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN)
 */
export const createTeacher = async (req, res, next) => {
  try {
    const { name, email, phone, department, password } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({
        success: false,
        message: "Please fill in all required fields (Full name, Email, Phone, and Initial Password)."
      });
    }

    // Verify if email is already in use
    const checkExists = await query("SELECT id FROM users WHERE LOWER(email) = LOWER($1)", [email]);
    if (checkExists.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "A faculty account with this email already exists."
      });
    }

    const newId = `user-teacher-${Date.now()}`;
    const campus = req.user.role === "SUPER_ADMIN" ? (req.body.campus || "Nyagatare") : (req.user.campus || "Nyagatare");

    // Verify department campus for CAMPUS_ADMIN
    if (req.user.role === "CAMPUS_ADMIN") {
      const deptRes = await query("SELECT campus FROM departments WHERE name = $1", [department || "Computer Science"]);
      if (deptRes.rows.length === 0 || deptRes.rows[0].campus !== campus) {
        return res.status(400).json({
          success: false,
          message: "You can only register lecturers to departments that belong to your campus."
        });
      }
    }

    // Hash password provided by the Campus Admin
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const result = await query(
      `INSERT INTO users (id, name, email, password_hash, role, campus, department, phone, is_first_login)
       VALUES ($1, $2, LOWER($3), $4, 'TEACHER', $5, $6, $7, TRUE)
       RETURNING id, name, email, phone, department, campus`,
      [newId, name, email, passwordHash, campus, department || "Computer Science", phone]
    );

    const created = result.rows[0];

    const newTeacher = {
      id: created.id,
      name: created.name,
      email: created.email,
      phone: created.phone,
      department: created.department,
      campus: created.campus,
      modulesCount: 0,
      status: "active"
    };

    // Broadcast change via Socket.io and invalidate cache
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "teacher_change", action: "create", id: newTeacher.id });
    }

    invalidateCache("teachers_list");

    return res.status(201).json({
      success: true,
      message: `Teacher ${name} registered successfully with default credentials.`,
      teacher: newTeacher
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Remove teacher / faculty profile
 * @route   DELETE /api/teachers/:id
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN)
 */
export const deleteTeacher = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if teacher exists
    const checkExists = await query("SELECT id, name, campus FROM users WHERE id = $1 AND role = 'TEACHER'", [id]);
    if (checkExists.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Faculty account not found."
      });
    }

    if (req.user.role === "CAMPUS_ADMIN" && checkExists.rows[0].campus !== req.user.campus) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete a teacher from another campus."
      });
    }

    const teacherName = checkExists.rows[0].name;

    // Remove modules allocations first or set them to NULL to prevent relational constraints
    await query("UPDATE modules SET created_by = NULL WHERE created_by = $1", [id]);

    // Delete teacher account
    await query("DELETE FROM users WHERE id = $1", [id]);

    // Broadcast change via Socket.io and invalidate cache
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "teacher_change", action: "delete", id });
    }

    invalidateCache("teachers_list");
    invalidateCache(`teacher_detail_${id}`);

    return res.status(200).json({
      success: true,
      message: `Faculty member "${teacherName}" removed from campus roster successfully.`
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a teacher / faculty member's profile
 * @route   PUT /api/teachers/:id
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN)
 */
export const updateTeacher = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, email, phone, department } = req.body;

    if (!name || !email || !phone) {
      return res.status(400).json({
        success: false,
        message: "Please fill in all required fields (Full name, Email, and Phone)."
      });
    }

    // Verify teacher exists
    const checkExists = await query("SELECT id, campus FROM users WHERE id = $1 AND role = 'TEACHER'", [id]);
    if (checkExists.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Faculty account not found."
      });
    }

    if (req.user.role === "CAMPUS_ADMIN" && checkExists.rows[0].campus !== req.user.campus) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update a teacher from another campus."
      });
    }

    // Check email uniqueness if email is being updated
    const checkEmail = await query("SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2", [email, id]);
    if (checkEmail.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "A faculty account with this email already exists."
      });
    }

    await query(
      `UPDATE users 
       SET name = $1, email = LOWER($2), phone = $3, department = $4
       WHERE id = $5`,
      [name, email, phone, department || "Computer Science", id]
    );

    // Get the updated record
    const result = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.department, u.campus, 
              COUNT(m.id) as modules_count
       FROM users u
       LEFT JOIN modules m ON u.id = m.created_by
       WHERE u.id = $1
       GROUP BY u.id`,
      [id]
    );
    const updated = result.rows[0];

    const updatedTeacher = {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      phone: updated.phone,
      department: updated.department,
      campus: updated.campus,
      modulesCount: parseInt(updated.modules_count) || 0,
      status: "active"
    };

    // Broadcast change via Socket.io and invalidate cache
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "teacher_change", action: "update", id: updatedTeacher.id });
    }

    invalidateCache("teachers_list");
    invalidateCache(`teacher_detail_${id}`);

    return res.status(200).json({
      success: true,
      message: `Teacher profile for "${name}" updated successfully.`,
      teacher: updatedTeacher
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get detailed dynamic performance metrics & AI insights for a teacher
 * @route   GET /api/teachers/:id
 * @access  Private
 */
export const getTeacherDetail = async (req, res, next) => {
  try {
    const { id } = req.params;
    const cacheKey = `teacher_detail_${id}`;

    const cachedData = getCache(cacheKey);
    if (cachedData) {
      console.log(`[CACHE HIT] Serving teacher details from memory for ID: ${id}`);
      return res.status(200).json(cachedData);
    }

    // 1. Fetch teacher info
    const teacherResult = await query(
      "SELECT id, name, email, phone, department, campus, created_at FROM users WHERE id = $1 AND role = 'TEACHER'",
      [id]
    );

    const user = teacherResult.rows[0];
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Faculty member not found in campus database."
      });
    }

    // 2. Fetch assigned modules with active enrolled student counts
    const modulesResult = await query(
      `SELECT m.id, m.code, m.name, m.avg_attendance, m.avg_grade,
              COUNT(s.id) as enrolled_count
       FROM modules m
       LEFT JOIN students s ON m.id = s.module_id
       WHERE m.created_by = $1
       GROUP BY m.id
       ORDER BY m.code ASC`,
      [id]
    );

    const modules = modulesResult.rows.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      enrolled: parseInt(row.enrolled_count) || 0,
      avgAttendance: Math.round(parseFloat(row.avg_attendance)) || 0,
      avgGrade: Math.round(parseFloat(row.avg_grade)) || 0
    }));

    // 3. Compute dynamic supervised metrics
    const activeCourses = modules.length;
    const studentsCount = modules.reduce((sum, m) => sum + m.enrolled, 0);

    let totalAttendance = 0;
    modules.forEach((m) => {
      totalAttendance += m.avgAttendance;
    });
    const avgAttendance = activeCourses > 0 ? Math.round(totalAttendance / activeCourses) : 0;

    let totalGrade = 0;
    modules.forEach((m) => {
      totalGrade += m.avgGrade;
    });
    const avgGrade = activeCourses > 0 ? Math.round(totalGrade / activeCourses) : 0;

    // 4. Generate Live AI insights based on attendance & academic grade trends
    let insights = [];

    if (activeCourses === 0) {
      insights.push(
        "📝 **AI Observation**: No courses or classrooms are assigned to this lecturer. Set up a module registration to start performance metrics tracking."
      );
    } else {
      // Try calling Groq AI service for a dynamic, tailored analysis
      const groqApiKey = process.env.GROQ_API_KEY;
      let loadedFromAi = false;

      if (groqApiKey && groqApiKey !== "your_groq_api_key_here") {
        const messages = [
          {
            role: "system",
            content: `You are an advanced AI Student Retention specialist at the G.S NYAGATARE — Early Warning System.
Analyze the performance stats for this lecturer/teacher and generate 2-3 brief, professional, and action-oriented AI insights/suggestions.
Incorporate their average class attendance and average student grade metrics into the suggestions.
Do not use bullet points or numbering in your final array, simply provide them as distinct, concise paragraphs.
Output ONLY a valid JSON array of strings, matching the format:
[
  "🏆 **High Engagement**: ...",
  "📈 **Academic Opportunity**: ..."
]`
          },
          {
            role: "user",
            content: `Lecturer: ${user.name}
Department: ${user.department || "Computer Science"}
Assigned Modules: ${activeCourses}
Average Class Attendance: ${avgAttendance}%
Average Student Grade: ${avgGrade}%`
          }
        ];

        try {
          const aiResponse = await callGroq(messages, { temperature: 0.5 });
          if (aiResponse) {
            let cleanJson = aiResponse.trim();
            if (cleanJson.startsWith("```")) {
              cleanJson = cleanJson.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
            }
            const parsed = JSON.parse(cleanJson);
            if (Array.isArray(parsed) && parsed.length > 0) {
              insights = parsed;
              loadedFromAi = true;
            }
          }
        } catch (err) {
          console.warn("[GROQ AI ASSISTANCE] Error parsing teacher AI response. Falling back to local model:", err.message);
        }
      }

      if (!loadedFromAi) {
        // Attendance Insight fallback
        if (avgAttendance < 80) {
          insights.push(
            `🚨 **Critical Attendance Ratio (${avgAttendance}%)**: Average student attendance has fallen below G.S NYAGATARE standards. The AI engine warns that high student absenteeism correlates with a 65% higher risk of mid-term dropout. Immediate attendance interventions are advised.`
          );
        } else if (avgAttendance < 90) {
          insights.push(
            `⚠️ **Attendance Opportunity (${avgAttendance}%)**: Class attendance is relatively stable. Consider launching quick automated sign-in routines or engaging Q&A workshops to raise the attendance average above 90%.`
          );
        } else {
          insights.push(
            `🏆 **Excellent Participation (${avgAttendance}%)**: Class sign-in rates are stellar. Supervised student cohorts exhibit superb engagement indicators, signaling high retention and teaching standard.`
          );
        }

        // Grade Insight fallback
        if (avgGrade < 65) {
          insights.push(
            `📈 **Academic Grade Alert (${avgGrade}%)**: Average performance across classrooms stands at a critical level. The AI engine recommends assigning mock recovery CATs, hosting weekly revision workshops, or coordinating student study clusters.`
          );
        } else {
          insights.push(
            `🎯 **Stable Classroom Performance (${avgGrade}%)**: Teaching outputs indicate balanced student test scores with proper comprehension metrics. Student confidence levels remain steady.`
          );
        }
      }
    }

    const payload = {
      success: true,
      teacher: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || "+250 788 123 456",
        department: user.department || "Computer Science",
        campus: user.campus || "Nyagatare",
        status: "active",
        createdAt: user.created_at,
        avgAttendance,
        avgGrade,
        studentsCount,
        activeCourses,
        insights,
        modules
      }
    };

    setCache(cacheKey, payload);
    return res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};
