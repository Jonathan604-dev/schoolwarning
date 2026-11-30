import { query } from "../config/db.js";
import { getCache, setCache, invalidateCache } from "../utils/cache.js";

/**
 * @desc    Get all departments (Filtered by campus)
 * @route   GET /api/departments
 * @access  Private
 */
export const getDepartments = async (req, res, next) => {
  try {
    const role = req.user.role;
    const campus = req.user.campus || "all";
    const cacheKey = `departments_list_${role}_${campus}`;

    const cachedData = getCache(cacheKey);
    if (cachedData) {
      console.log(`[CACHE HIT] Serving departments list from memory for ${role} - ${campus}`);
      return res.status(200).json(cachedData);
    }

    let queryText = "SELECT * FROM departments ORDER BY name ASC";
    let queryParams = [];

    // Filter by campus if campus admin or teacher
    if (role === "CAMPUS_ADMIN" || role === "TEACHER") {
      queryText = "SELECT * FROM departments WHERE campus = $1 ORDER BY name ASC";
      queryParams = [req.user.campus || "Nyagatare"];
    }

    const result = await query(queryText, queryParams);
    
    const payload = {
      success: true,
      count: result.rows.length,
      departments: result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        head: row.head,
        campus: row.campus
      }))
    };

    setCache(cacheKey, payload);
    return res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new department
 * @route   POST /api/departments
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN)
 */
export const createDepartment = async (req, res, next) => {
  try {
    const { name, code, head } = req.body;

    if (!name || !code || !head) {
      return res.status(400).json({
        success: false,
        message: "Please provide department name, code, and head of department."
      });
    }

    // Check unique constraints for code
    const checkExists = await query("SELECT id FROM departments WHERE UPPER(code) = $1", [code.toUpperCase()]);
    if (checkExists.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: `A department with code '${code.toUpperCase()}' already exists.`
      });
    }

    const newId = `dept-${Date.now()}`;
    const campusName = req.user.role === "SUPER_ADMIN" ? (req.body.campus || "Nyagatare") : (req.user.campus || "Nyagatare");

    const result = await query(
      `INSERT INTO departments (id, name, code, head, campus) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING *`,
      [newId, name, code.toUpperCase(), head, campusName]
    );

    const created = result.rows[0];

    const newDept = {
      id: created.id,
      name: created.name,
      code: created.code,
      head: created.head,
      campus: created.campus
    };

    // Invalidate department cache
    invalidateCache("departments_list");

    // Emit Socket.io db_change event for real-time
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "department_change", action: "create", data: newDept });
    }

    return res.status(201).json({
      success: true,
      message: "Department created successfully.",
      department: newDept
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update department details
 * @route   PUT /api/departments/:id
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN)
 */
export const updateDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, code, head } = req.body;

    // Check if department exists
    const checkExists = await query("SELECT id, campus FROM departments WHERE id = $1", [id]);
    if (checkExists.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Department with ID '${id}' not found.`
      });
    }

    if (req.user.role === "CAMPUS_ADMIN" && checkExists.rows[0].campus !== req.user.campus) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to modify a department belonging to another campus."
      });
    }

    // Check unique constraints for code if updating
    if (code) {
      const checkCode = await query("SELECT id FROM departments WHERE UPPER(code) = $1 AND id != $2", [code.toUpperCase(), id]);
      if (checkCode.rows.length > 0) {
        return res.status(400).json({
          success: false,
          message: `Another department with code '${code.toUpperCase()}' already exists.`
        });
      }
    }

    const result = await query(
      `UPDATE departments 
       SET name = COALESCE($1, name), 
           code = COALESCE($2, code), 
           head = COALESCE($3, head),
           campus = COALESCE($4, campus)
       WHERE id = $5 
       RETURNING *`,
      [name || null, code ? code.toUpperCase() : null, head || null, req.body.campus || null, id]
    );

    const updated = result.rows[0];

    const updatedDept = {
      id: updated.id,
      name: updated.name,
      code: updated.code,
      head: updated.head,
      campus: updated.campus
    };

    // Invalidate department cache
    invalidateCache("departments_list");

    // Emit Socket.io db_change event for real-time
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "department_change", action: "update", data: updatedDept });
    }

    return res.status(200).json({
      success: true,
      message: "Department updated successfully.",
      department: updatedDept
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete department
 * @route   DELETE /api/departments/:id
 * @access  Private (CAMPUS_ADMIN, SUPER_ADMIN)
 */
export const deleteDepartment = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if department exists
    const checkExists = await query("SELECT id, campus FROM departments WHERE id = $1", [id]);
    if (checkExists.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Department with ID '${id}' not found.`
      });
    }

    if (req.user.role === "CAMPUS_ADMIN" && checkExists.rows[0].campus !== req.user.campus) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to delete a department belonging to another campus."
      });
    }

    await query("DELETE FROM departments WHERE id = $1", [id]);

    // Invalidate department cache
    invalidateCache("departments_list");

    // Emit Socket.io db_change event for real-time
    const io = req.app.get("io");
    if (io) {
      io.emit("db_change", { type: "department_change", action: "delete", id });
    }

    return res.status(200).json({
      success: true,
      message: "Department deleted successfully."
    });
  } catch (error) {
    next(error);
  }
};
