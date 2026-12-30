import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

export let isDbReady = false;

export const pool = connectionString
  ? new Pool({
      connectionString,
      connectionTimeoutMillis: 15000,
      query_timeout: 30000,
      ssl: connectionString.includes("localhost")
        ? false
        : { rejectUnauthorized: false },
    })
  : null;

if (pool) {
  pool.on("error", (err) => {
    console.error("[DATABASE ERROR] Unexpected error on idle client:", err.message);
  });
}

/**
 * Standard query execution helper
 */
export const query = (text, params) => {
  if (!pool) {
    throw new Error("PostgreSQL DATABASE_URL is not configured.");
  }
  return pool.query(text, params);
};

/**
 * Establish and test connection pool
 */
export const connectDB = async () => {
  if (!pool) {
    console.warn("[DATABASE] DATABASE_URL not set — activating G.S NYAGATARE local JSON store fallback.");
    isDbReady = false;
    return false;
  }

  try {
    const host = connectionString.split("@")[1]?.split("/")[0] || "PostgreSQL";
    console.log("------------------------------------------------------------------");
    console.log(`[DATABASE] Checking pool connection...`);
    
    const client = await pool.connect();
    console.log(`[DATABASE] Successfully connected to live PostgreSQL at ${host.split(":")[0]}`);
    
    // Auto-migrate: Create campuses table if it doesn't exist
    console.log(`[DATABASE] Checking if campuses table exists...`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS campuses (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        code VARCHAR(50) UNIQUE NOT NULL,
        location VARCHAR(200) NOT NULL,
        phone VARCHAR(50) NOT NULL,
        email VARCHAR(150) NOT NULL,
        website VARCHAR(255),
        description TEXT,
        status VARCHAR(50) DEFAULT 'active',
        admin_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
        established DATE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log(`[DATABASE] Campuses table ready!`);

    // Auto-migrate: Create departments table if it doesn't exist
    console.log(`[DATABASE] Checking if departments table exists...`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS departments (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        code VARCHAR(50) UNIQUE NOT NULL,
        head VARCHAR(150) NOT NULL,
        campus VARCHAR(100) DEFAULT 'Nyagatare',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    // Ensure the campus column exists (for databases created before this column was added)
    await client.query(`
      ALTER TABLE departments ADD COLUMN IF NOT EXISTS campus VARCHAR(100) DEFAULT 'Nyagatare';
    `);
    console.log(`[DATABASE] Departments table ready!`);
    
    // Auto-migrate students table columns if they do not exist
    console.log(`[DATABASE] Checking table migrations for AI Insights...`);
    await client.query(`
      ALTER TABLE students ADD COLUMN IF NOT EXISTS ai_description TEXT DEFAULT NULL;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS ai_recommendations TEXT DEFAULT NULL;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS discipline_score INTEGER DEFAULT 82;
      ALTER TABLE students ADD COLUMN IF NOT EXISTS fees_paid_percent INTEGER DEFAULT 60;
    `);

    // Auto-migrate: Create sessions and attendance_records tables
    console.log(`[DATABASE] Checking if sessions & attendance_records tables exist...`);
    await client.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id VARCHAR(50) PRIMARY KEY,
        module_id VARCHAR(50) NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
        name VARCHAR(150) NOT NULL,
        date DATE NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS attendance_records (
        id VARCHAR(50) PRIMARY KEY,
        session_id VARCHAR(50) NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        student_id VARCHAR(50) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        status VARCHAR(20) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(session_id, student_id)
      );
    `);
    console.log(`[DATABASE] Sessions & Attendance Records tables ready!`);

    // Auto-migrate users status/permissions, system_settings, and audit_logs
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'active';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions TEXT DEFAULT '[]';

      CREATE TABLE IF NOT EXISTS system_settings (
        key VARCHAR(100) PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id VARCHAR(60) PRIMARY KEY,
        actor_name VARCHAR(150) NOT NULL,
        actor_role VARCHAR(50) NOT NULL,
        action TEXT NOT NULL,
        category VARCHAR(50) DEFAULT 'SYSTEM',
        severity VARCHAR(20) DEFAULT 'info',
        ip_address VARCHAR(60) DEFAULT '127.0.0.1',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS enrollment_pins (
        student_id VARCHAR(50) PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
        pin_hash VARCHAR(64) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS announcements (
        id VARCHAR(50) PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        sender VARCHAR(150) NOT NULL,
        campus VARCHAR(100) NOT NULL DEFAULT 'All',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS parents (
        id VARCHAR(60) PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        phone VARCHAR(50) NOT NULL,
        email VARCHAR(150),
        relationship VARCHAR(50) DEFAULT 'Parent',
        residence VARCHAR(150) DEFAULT 'Nyagatare Sector',
        preferred_language VARCHAR(20) DEFAULT 'RW',
        student_id VARCHAR(60),
        student_name VARCHAR(150),
        engagement_status VARCHAR(50) DEFAULT 'Pending Reply',
        sms_sent_count INTEGER DEFAULT 0,
        last_contacted TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log(`[DATABASE] Table migrations completed successfully!`);
    console.log("[DATABASE] Connection pool active. Direct Neon queries enabled!");
    console.log("------------------------------------------------------------------");
    
    client.release();
    isDbReady = true;
    return true;
  } catch (error) {
    console.warn(`[DATABASE] PostgreSQL connection unavailable (${error.message}) — falling back to local JSON store.`);
    isDbReady = false;
    return false;
  }
};

