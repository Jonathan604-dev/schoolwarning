import { query } from "../config/db.js";
import { getCache, setCache, invalidateCache } from "../utils/cache.js";

/**
 * @desc    Get all campuses
 * @route   GET /api/campuses
 * @access  Private
 */
export const getAllCampuses = async (req, res, next) => {
  try {
    const cacheKey = "campuses_list_all";

    const cachedData = getCache(cacheKey);
    if (cachedData) {
      console.log(`[CACHE HIT] Serving campuses list from memory`);
      return res.status(200).json(cachedData);
    }

    const result = await query(
      "SELECT id, name, code, location, phone, email, website, description, status, admin_id, established, created_at, updated_at FROM campuses ORDER BY name ASC"
    );

    const campuses = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code,
      location: row.location,
      phone: row.phone,
      email: row.email,
      website: row.website,
      description: row.description,
      status: row.status,
      adminId: row.admin_id,
      established: row.established ? row.established.toISOString().split("T")[0] : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));

    const payload = {
      success: true,
      count: campuses.length,
      campuses
    };

    setCache(cacheKey, payload);
    return res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get campus by ID
 * @route   GET /api/campuses/:id
 * @access  Private
 */
export const getCampusById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const result = await query(
      "SELECT * FROM campuses WHERE id = $1",
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Campus with ID '${id}' not found.`
      });
    }

    const row = result.rows[0];
    const campus = {
      id: row.id,
      name: row.name,
      code: row.code,
      location: row.location,
      phone: row.phone,
      email: row.email,
      website: row.website,
      description: row.description,
      status: row.status,
      adminId: row.admin_id,
      established: row.established ? row.established.toISOString().split("T")[0] : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };

    return res.status(200).json({
      success: true,
      campus
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new campus
 * @route   POST /api/campuses
 * @access  Private (SUPER_ADMIN only)
 */
export const createCampus = async (req, res, next) => {
  try {
    const { name, code, location, phone, email, website, description, status, adminId, established } = req.body;

    // Validate required fields
    if (!name || !code || !location || !phone || !email) {
      return res.status(400).json({
        success: false,
        message: "Please provide name, code, location, phone, and email for the campus."
      });
    }

    // Check for duplicate campus code
    const checkCode = await query(
      "SELECT id FROM campuses WHERE UPPER(code) = $1",
      [code.toUpperCase()]
    );
    if (checkCode.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: `A campus with code '${code.toUpperCase()}' already exists.`
      });
    }

    // Check if admin exists (if provided)
    if (adminId) {
      const checkAdmin = await query("SELECT id FROM users WHERE id = $1", [adminId]);
      if (checkAdmin.rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: `User with ID '${adminId}' not found.`
        });
      }
    }

    const newId = `c${Date.now()}`;
    const campusStatus = status || "active";
    const websiteUrl = website || "https://gsnyagatare.rw";
    const establishedDate = established ? new Date(established) : new Date();

    const result = await query(
      `INSERT INTO campuses (id, name, code, location, phone, email, website, description, status, admin_id, established)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        newId,
        name,
        code.toUpperCase(),
        location,
        phone,
        email,
        websiteUrl,
        description || null,
        campusStatus,
        adminId || null,
        establishedDate
      ]
    );

    const created = result.rows[0];
    const newCampus = {
      id: created.id,
      name: created.name,
      code: created.code,
      location: created.location,
      phone: created.phone,
      email: created.email,
      website: created.website,
      description: created.description,
      status: created.status,
      adminId: created.admin_id,
      established: created.established ? created.established.toISOString().split("T")[0] : null,
      createdAt: created.created_at,
      updatedAt: created.updated_at
    };

    // Invalidate campus cache
    invalidateCache("campuses_list");

    // Emit Socket.io db_change event for real-time
    const io = req.app.get("io");
    io.emit("db_change", {
      entity: "campus",
      action: "create",
      data: newCampus
    });

    return res.status(201).json({
      success: true,
      message: `Campus '${name}' created successfully.`,
      campus: newCampus
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a campus
 * @route   PUT /api/campuses/:id
 * @access  Private (SUPER_ADMIN only)
 */
export const updateCampus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, code, location, phone, email, website, description, status, adminId } = req.body;

    // Check if campus exists
    const existing = await query("SELECT * FROM campuses WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Campus with ID '${id}' not found.`
      });
    }

    // Check for duplicate code (excluding this campus)
    if (code && code.toUpperCase() !== existing.rows[0].code) {
      const checkCode = await query(
        "SELECT id FROM campuses WHERE UPPER(code) = $1 AND id != $2",
        [code.toUpperCase(), id]
      );
      if (checkCode.rows.length > 0) {
        return res.status(400).json({
          success: false,
          message: `A campus with code '${code.toUpperCase()}' already exists.`
        });
      }
    }

    // Check if admin exists (if provided)
    if (adminId && adminId !== null) {
      const checkAdmin = await query("SELECT id FROM users WHERE id = $1", [adminId]);
      if (checkAdmin.rows.length === 0) {
        return res.status(400).json({
          success: false,
          message: `User with ID '${adminId}' not found.`
        });
      }
    }

    const updatedName = name || existing.rows[0].name;
    const updatedCode = code ? code.toUpperCase() : existing.rows[0].code;
    const updatedLocation = location || existing.rows[0].location;
    const updatedPhone = phone || existing.rows[0].phone;
    const updatedEmail = email || existing.rows[0].email;
    const updatedWebsite = website || existing.rows[0].website;
    const updatedDescription = description !== undefined ? description : existing.rows[0].description;
    const updatedStatus = status || existing.rows[0].status;
    const updatedAdminId = adminId !== undefined ? adminId : existing.rows[0].admin_id;

    const result = await query(
      `UPDATE campuses
       SET name = $1, code = $2, location = $3, phone = $4, email = $5, website = $6, description = $7, status = $8, admin_id = $9, updated_at = NOW()
       WHERE id = $10
       RETURNING *`,
      [
        updatedName,
        updatedCode,
        updatedLocation,
        updatedPhone,
        updatedEmail,
        updatedWebsite,
        updatedDescription,
        updatedStatus,
        updatedAdminId,
        id
      ]
    );

    const updated = result.rows[0];
    const updatedCampus = {
      id: updated.id,
      name: updated.name,
      code: updated.code,
      location: updated.location,
      phone: updated.phone,
      email: updated.email,
      website: updated.website,
      description: updated.description,
      status: updated.status,
      adminId: updated.admin_id,
      established: updated.established ? updated.established.toISOString().split("T")[0] : null,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at
    };

    // Invalidate campus cache
    invalidateCache("campuses_list");

    // Emit Socket.io db_change event for real-time
    const io = req.app.get("io");
    io.emit("db_change", {
      entity: "campus",
      action: "update",
      data: updatedCampus
    });

    return res.status(200).json({
      success: true,
      message: `Campus '${updatedName}' updated successfully.`,
      campus: updatedCampus
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a campus
 * @route   DELETE /api/campuses/:id
 * @access  Private (SUPER_ADMIN only)
 */
export const deleteCampus = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if campus exists
    const existing = await query("SELECT name FROM campuses WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Campus with ID '${id}' not found.`
      });
    }

    const campusName = existing.rows[0].name;

    // Delete the campus
    await query("DELETE FROM campuses WHERE id = $1", [id]);

    // Invalidate campus cache
    invalidateCache("campuses_list");

    // Emit Socket.io db_change event for real-time
    const io = req.app.get("io");
    io.emit("db_change", {
      entity: "campus",
      action: "delete",
      id
    });

    return res.status(200).json({
      success: true,
      message: `Campus '${campusName}' deleted successfully.`
    });
  } catch (error) {
    next(error);
  }
};
