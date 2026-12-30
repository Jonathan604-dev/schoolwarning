import crypto from "crypto";

export const DEV_JWT_SECRET = "uk_retention_intelligence_secret_key_2026";

// Read lazily: dotenv may load after this module is first imported.
export const getSecret = () => process.env.JWT_SECRET || DEV_JWT_SECRET;

export const generatePin = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

/** Keyed hash, so a leaked database alone is not enough to recover PINs. */
export const hashPin = (studentId, pin) =>
  crypto.createHmac("sha256", getSecret()).update(`enrollment-pin:${studentId}:${pin}`).digest("hex");

export const pinMatches = (studentId, pin, storedHash) => {
  if (!storedHash || !/^\d{6}$/.test(String(pin || ""))) return false;
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashPin(studentId, String(pin)), "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

export const generatePassword = () => crypto.randomBytes(6).toString("base64url");
