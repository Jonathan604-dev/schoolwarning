import jwt from "jsonwebtoken";
import { getSecret } from "../utils/secret.js";

let findUserById = null;

/** Register how to load the current account ({ role, status, ... }) for a token. */
export const setUserLookup = (lookup) => {
  findUserById = lookup;
};

let findRefusal = null;

/** Register a check of every signed-in request: returns { status, message, code } to refuse it, or null. */
export const setRequestGate = (gate) => {
  findRefusal = gate;
};

// Parents may only use their own portal and basic session endpoints.
const PARENT_ALLOWED = /^\/api\/(parent-portal(\/|$)|auth\/(me|logout|refresh|change-password)$)/;

/**
 * Protect routes - verifies the JWT, then re-checks the live account so that
 * deactivated, deleted or re-assigned users lose access immediately.
 */
export const protect = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Not authorized to access this resource. No token provided.",
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getSecret());
  } catch {
    return res.status(401).json({
      success: false,
      message: "Not authorized. Token verification failed or expired.",
    });
  }

  try {
    const account = findUserById ? await findUserById(decoded.id) : null;
    if (findUserById && (!account || String(account.status || "active").toLowerCase() !== "active")) {
      return res.status(401).json({
        success: false,
        message: "This account is no longer active. Please contact the System Administrator.",
      });
    }
    req.user = account
      ? { ...decoded, name: account.name, role: account.role, campus: account.campus, department: account.department }
      : decoded;
  } catch (error) {
    return next(error);
  }

  const refusal = findRefusal?.(req);
  if (refusal) return res.status(refusal.status).json({ success: false, message: refusal.message, code: refusal.code });

  if (req.user.role === "PARENT" && !PARENT_ALLOWED.test(req.originalUrl.split("?")[0])) {
    return res.status(403).json({ success: false, message: "Parents can only access the parent portal." });
  }
  next();
};

/**
 * Restrict access to specific roles
 */
export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role '${req.user?.role || "unknown"}' is not authorized to access this route.`,
      });
    }
    next();
  };
};
