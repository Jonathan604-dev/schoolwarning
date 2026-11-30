import bcrypt from "bcryptjs";
import { query } from "../config/db.js";
import { DEFAULT_ROLES_MATRIX } from "../routes/settingsRoutes.js";

const defaultPermsForRole = (role) => {
  const entry = DEFAULT_ROLES_MATRIX.find((r) => r.role === String(role || "").toUpperCase());
  return entry ? entry.permissions : [];
};

const parsePermissions = (raw, role) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // ignore parse fallback
    }
  }
  return defaultPermsForRole(role);
};

/**
 * @desc    Get all users in the system (with optional role filter)
 * @route   GET /api/users
 * @access  Private (Super Admin / Campus Admin)
 */
export const getAllUsers = async (req, res, next) => {
  try {
    const { role } = req.query;
    let sql = `
      SELECT id, name, email, role, campus, department, phone, avatar_url, is_first_login, status, permissions, created_at
      FROM users
    `;
    const params = [];

    if (role && String(role).toUpperCase() !== "ALL") {
      sql += " WHERE role = $1";
      params.push(role.toUpperCase());
    }

    sql += " ORDER BY created_at DESC";

    const result = await query(sql, params);
    res.status(200).json({
      success: true,
      count: result.rows.length,
      users: result.rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        campus: u.campus,
        department: u.department,
        phone: u.phone,
        avatar: u.avatar_url,
        status: u.status || "active",
        permissions: parsePermissions(u.permissions, u.role),
        isFirstLogin: u.is_first_login,
        createdAt: u.created_at ? u.created_at.toISOString().split("T")[0] : null
      }))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new user account (hashed password)
 * @route   POST /api/users
 * @access  Private (Super Admin only)
 */
export const createUser = async (req, res, next) => {
  try {
    const { name, email, phone, campus, department, role, password, status, permissions } = req.body;

    if (!name || !email || !role || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields: name, email, role, and password."
      });
    }

    const existing = await query("SELECT id FROM users WHERE LOWER(email) = LOWER($1)", [email]);
    if (existing.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "An account with this email address already exists."
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    const userId = "user-" + Math.random().toString(36).substring(2, 11);
    const normalizedRole = role.toUpperCase();
    const userPerms = Array.isArray(permissions) ? permissions : defaultPermsForRole(normalizedRole);

    const result = await query(
      `INSERT INTO users (id, name, email, password_hash, role, campus, department, phone, status, permissions, is_first_login)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE)
       RETURNING id, name, email, role, campus, department, phone, status, permissions, is_first_login, created_at`,
      [
        userId,
        name,
        email,
        passwordHash,
        normalizedRole,
        campus || "Nyagatare",
        department || null,
        phone || null,
        status || "active",
        JSON.stringify(userPerms)
      ]
    );

    const newUser = result.rows[0];

    res.status(201).json({
      success: true,
      message: `User account for "${name}" created successfully!`,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        campus: newUser.campus,
        department: newUser.department,
        phone: newUser.phone,
        status: newUser.status || "active",
        permissions: parsePermissions(newUser.permissions, newUser.role),
        isFirstLogin: newUser.is_first_login,
        createdAt: newUser.created_at ? newUser.created_at.toISOString().split("T")[0] : null
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a user profile administrative fields
 * @route   PUT /api/users/:id
 * @access  Private (Super Admin only)
 */
export const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, email, phone, campus, department, role, status, permissions } = req.body;

    const userResult = await query("SELECT * FROM users WHERE id = $1", [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User account not found."
      });
    }

    if (email) {
      const emailConflict = await query("SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND id != $2", [email, id]);
      if (emailConflict.rows.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Another user account is already using this email address."
        });
      }
    }

    const current = userResult.rows[0];
    const nextRole = role ? role.toUpperCase() : current.role;
    const nextPerms = Array.isArray(permissions) ? JSON.stringify(permissions) : current.permissions;

    const result = await query(
      `UPDATE users
       SET name = $1, email = $2, phone = $3, campus = $4, department = $5, role = $6, status = $7, permissions = $8
       WHERE id = $9
       RETURNING id, name, email, role, campus, department, phone, status, permissions, is_first_login, created_at`,
      [
        name || current.name,
        email || current.email,
        phone !== undefined ? phone : current.phone,
        campus !== undefined ? campus : current.campus,
        department !== undefined ? department : current.department,
        nextRole,
        status || current.status || "active",
        nextPerms,
        id
      ]
    );

    const updatedUser = result.rows[0];

    res.status(200).json({
      success: true,
      message: `User profile for "${updatedUser.name}" updated successfully!`,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        campus: updatedUser.campus,
        department: updatedUser.department,
        phone: updatedUser.phone,
        status: updatedUser.status || "active",
        permissions: parsePermissions(updatedUser.permissions, updatedUser.role),
        isFirstLogin: updatedUser.is_first_login,
        createdAt: updatedUser.created_at ? updatedUser.created_at.toISOString().split("T")[0] : null
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Activate or deactivate a user account
 * @route   PATCH /api/users/:id/status
 * @access  Private (Super Admin only)
 */
export const toggleUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    if (req.user.id === id) {
      return res.status(400).json({
        success: false,
        message: "You cannot deactivate your own System Administrator account."
      });
    }
    const nextStatus = status === "inactive" ? "inactive" : "active";
    const result = await query(
      `UPDATE users SET status = $1 WHERE id = $2 RETURNING id, name, status`,
      [nextStatus, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: "User account not found." });
    }
    res.status(200).json({
      success: true,
      message: `Account for "${result.rows[0].name}" is now ${nextStatus}.`,
      user: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a user account
 * @route   DELETE /api/users/:id
 * @access  Private (Super Admin only)
 */
export const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if user exists
    const userResult = await query("SELECT name FROM users WHERE id = $1", [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User account not found."
      });
    }

    const userName = userResult.rows[0].name;

    // Prevent deleting oneself
    if (req.user.id === id) {
      return res.status(400).json({
        success: false,
        message: "Security violation: You cannot delete your own Super Administrator account."
      });
    }

    await query("DELETE FROM users WHERE id = $1", [id]);

    res.status(200).json({
      success: true,
      message: `User account for "${userName}" was permanently removed from G.S NYAGATARE.`
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Administrative forced reset password
 * @route   POST /api/users/:id/reset-password
 * @access  Private (Super Admin only)
 */
export const resetUserPassword = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({
        success: false,
        message: "Please provide the new password."
      });
    }

    // Check if user exists
    const userResult = await query("SELECT name FROM users WHERE id = $1", [id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User account not found."
      });
    }

    const userName = userResult.rows[0].name;

    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Save with force reset enabled
    await query(
      "UPDATE users SET password_hash = $1, is_first_login = TRUE WHERE id = $2",
      [passwordHash, id]
    );

    res.status(200).json({
      success: true,
      message: `Password for "${userName}" successfully reset and forces a change-password prompt on their next login.`
    });
  } catch (error) {
    next(error);
  }
};
