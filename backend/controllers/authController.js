import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { query } from "../config/db.js";

/**
 * Sign JWT Token
 */
const generateToken = (payload) => {
  return jwt.sign(
    payload,
    process.env.JWT_SECRET || "uk_retention_intelligence_secret_key_2026",
    { expiresIn: "30d" }
  );
};

/**
 * @desc    Authenticate User & get token
 * @route   POST /api/auth/login
 * @access  Public
 */
export const loginUser = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide both email and password.",
      });
    }

    // Query user from live Neon PostgreSQL DB
    const result = await query("SELECT * FROM users WHERE LOWER(email) = LOWER($1)", [email]);
    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password credentials.",
      });
    }

    // Check password using bcrypt
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password credentials.",
      });
    }

    if (user.status && user.status.toLowerCase() !== "active") {
      return res.status(403).json({
        success: false,
        message: "Account deactivated. Please contact the System Administrator.",
      });
    }

    // Create payload
    const payload = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      campus: user.campus,
      department: user.department,
    };

    // Return JWT and profile info
    res.status(200).json({
      success: true,
      message: "Login successful",
      token: generateToken(payload),
      user: {
        ...payload,
        phone: user.phone,
        avatar: user.avatar_url,
        isFirstLogin: user.is_first_login,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get logged in user details
 * @route   GET /api/auth/me
 * @access  Private
 */
export const getMe = async (req, res, next) => {
  try {
    const result = await query(
      "SELECT id, name, email, role, campus, department, phone, avatar_url, is_first_login FROM users WHERE id = $1", 
      [req.user.id]
    );
    const user = result.rows[0];
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User profile not found in database.",
      });
    }

    res.status(200).json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        campus: user.campus,
        department: user.department,
        phone: user.phone,
        avatar: user.avatar_url,
        isFirstLogin: user.is_first_login,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update user profile details & avatar
 * @route   PUT /api/auth/profile
 * @access  Private
 */
export const updateProfile = async (req, res, next) => {
  try {
    const { name, phone, department, campus, avatar, removeAvatar } = req.body;

    if (!name || !phone) {
      return res.status(400).json({
        success: false,
        message: "Full name and phone fields are required.",
      });
    }

    let avatarUrl = null;

    // Check if new avatar base64 string is provided
    if (avatar && avatar.startsWith("data:image/")) {
      const base64Data = avatar.replace(/^data:image\/\w+;base64,/, "");
      const buffer = Buffer.from(base64Data, "base64");

      // Verify 10MB maximum file size limit
      if (buffer.length > 10 * 1024 * 1024) {
        return res.status(400).json({
          success: false,
          message: "Profile image size exceeds the 10MB maximum limit.",
        });
      }

      // Ensure upload directory exists
      const uploadDir = path.join(process.cwd(), "uploads");
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      // Generate clean filename
      const extension = avatar.split(";")[0].split("/")[1] || "png";
      const filename = `avatar-${req.user.id}-${Date.now()}.${extension}`;
      const filePath = path.join(uploadDir, filename);
      fs.writeFileSync(filePath, buffer);

      // Set avatarUrl to absolute host path dynamically
      const protocol = req.headers["x-forwarded-proto"] || req.protocol;
      const host = req.get("host");
      avatarUrl = `${protocol}://${host}/uploads/${filename}`;
    }

    // Update in database
    let queryText =
      "UPDATE users SET name = $1, phone = $2, department = COALESCE($3, department), campus = COALESCE($4, campus) WHERE id = $5 RETURNING *";
    let queryParams = [name, phone, department || null, campus || null, req.user.id];

    if (removeAvatar) {
      queryText =
        "UPDATE users SET name = $1, phone = $2, department = COALESCE($3, department), campus = COALESCE($4, campus), avatar_url = NULL WHERE id = $5 RETURNING *";
    } else if (avatarUrl) {
      queryText =
        "UPDATE users SET name = $1, phone = $2, department = COALESCE($3, department), campus = COALESCE($4, campus), avatar_url = $5 WHERE id = $6 RETURNING *";
      queryParams = [name, phone, department || null, campus || null, avatarUrl, req.user.id];
    }

    const result = await query(queryText, queryParams);
    const updatedUser = result.rows[0];

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "User profile not found in database.",
      });
    }

    res.status(200).json({
      success: true,
      message: "User profile updated successfully.",
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        campus: updatedUser.campus,
        department: updatedUser.department,
        phone: updatedUser.phone,
        avatar: updatedUser.avatar_url,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Change current user's password
 * @route   PUT /api/auth/change-password
 * @access  Private
 */
export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Please provide both your current and new password."
      });
    }

    // Retrieve full user record from database including password hash
    const result = await query("SELECT * FROM users WHERE id = $1", [req.user.id]);
    const user = result.rows[0];

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User profile not found."
      });
    }

    // Check if the current password is correct
    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Invalid current password credential."
      });
    }

    // Encrypt the new password
    const salt = await bcrypt.genSalt(10);
    const newPasswordHash = await bcrypt.hash(newPassword, salt);

    // Save back to Neon PG, setting is_first_login to FALSE
    await query(
      "UPDATE users SET password_hash = $1, is_first_login = FALSE WHERE id = $2",
      [newPasswordHash, req.user.id]
    );

    return res.status(200).json({
      success: true,
      message: "Password changed successfully."
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Log sign-out event
 * @route   POST /api/auth/logout
 * @access  Private
 */
export const logoutUser = async (_req, res) => {
  return res.status(200).json({
    success: true,
    message: "Signed out successfully.",
  });
};

