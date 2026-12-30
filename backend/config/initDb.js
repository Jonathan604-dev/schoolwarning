import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Load environment variables
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "../.env") });

const { Client } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("[INIT ERROR] DATABASE_URL is not defined in the environment variables!");
  process.exit(1);
}

const client = new Client({
  connectionString,
  ssl: {
    rejectUnauthorized: false, // Bypasses self-signed certificate checks typical of managed DBs like Neon
  },
});

const initializeDatabase = async () => {
  try {
    console.log("------------------------------------------------------------------");
    console.log("[DB INIT] Connecting to Neon PostgreSQL...");
    await client.connect();
    console.log("[DB INIT] Connection established! Executing schema setup...");

    // 1. Drop existing tables to ensure a clean state
    console.log("[DB INIT] Dropping existing tables if any...");
    await client.query(`
      DROP TABLE IF EXISTS student_enrollments CASCADE;
      DROP TABLE IF EXISTS interventions CASCADE;
      DROP TABLE IF EXISTS students CASCADE;
      DROP TABLE IF EXISTS users CASCADE;
      DROP TABLE IF EXISTS modules CASCADE;
      DROP TABLE IF EXISTS retention_monthly_trends CASCADE;
      DROP TABLE IF EXISTS departments CASCADE;
      DROP TABLE IF EXISTS campuses CASCADE;
    `);

    // 2. Create Users table
    console.log("[DB INIT] Creating table 'users'...");
    await client.query(`
      CREATE TABLE users (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(150) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL,
        campus VARCHAR(100) DEFAULT 'Nyagatare',
        department VARCHAR(100),
        phone VARCHAR(50) DEFAULT '+250 788 123 456',
        avatar_url VARCHAR(255) DEFAULT NULL,
        is_first_login BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 3. Create Modules table
    console.log("[DB INIT] Creating table 'modules'...");
    await client.query(`
      CREATE TABLE modules (
        id VARCHAR(50) PRIMARY KEY,
        code VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(150) NOT NULL,
        department VARCHAR(100) NOT NULL,
        enrolled INTEGER DEFAULT 0,
        avg_attendance NUMERIC(5, 2) DEFAULT 100.00,
        avg_grade NUMERIC(5, 2) DEFAULT 0.00,
        at_risk INTEGER DEFAULT 0,
        semester VARCHAR(50) NOT NULL,
        max_cat NUMERIC(5, 2) DEFAULT 40.00,
        max_exam NUMERIC(5, 2) DEFAULT 60.00,
        level VARCHAR(50) DEFAULT 'Year 1',
        created_by VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 4. Create Students table
    console.log("[DB INIT] Creating table 'students'...");
    await client.query(`
      CREATE TABLE students (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(150) UNIQUE NOT NULL,
        department VARCHAR(100) NOT NULL,
        attendance NUMERIC(5, 2) NOT NULL,
        avg_grade NUMERIC(5, 2) NOT NULL,
        risk_level VARCHAR(50) NOT NULL,
        confidence_score NUMERIC(5, 2) NOT NULL,
        module_id VARCHAR(50) REFERENCES modules(id) ON DELETE SET NULL,
        cat_mark NUMERIC(5, 2) DEFAULT 0.00,
        exam_mark NUMERIC(5, 2) DEFAULT 0.00,
        discipline VARCHAR(50) DEFAULT 'Good',
        level VARCHAR(50) DEFAULT 'Year 1',
        reg_no VARCHAR(50) UNIQUE DEFAULT NULL,
        ai_description TEXT DEFAULT NULL,
        ai_recommendations TEXT DEFAULT NULL,
        discipline_score INTEGER DEFAULT 82,
        fees_paid_percent INTEGER DEFAULT 60,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 4.5. Create Student Enrollments table (Many-to-Many relationship)
    console.log("[DB INIT] Creating table 'student_enrollments'...");
    await client.query(`
      CREATE TABLE student_enrollments (
        id VARCHAR(50) PRIMARY KEY,
        student_id VARCHAR(50) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        module_id VARCHAR(50) NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(student_id, module_id)
      );
    `);

    // 5. Create Interventions table
    console.log("[DB INIT] Creating table 'interventions'...");
    await client.query(`
      CREATE TABLE interventions (
        id VARCHAR(50) PRIMARY KEY,
        student_id VARCHAR(50) NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        type VARCHAR(100) NOT NULL,
        note TEXT,
        status VARCHAR(50) NOT NULL,
        date DATE NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 6. Create Monthly Trends table for graph aggregation
    console.log("[DB INIT] Creating table 'retention_monthly_trends'...");
    await client.query(`
      CREATE TABLE retention_monthly_trends (
        id SERIAL PRIMARY KEY,
        month VARCHAR(20) NOT NULL,
        retention_rate NUMERIC(5, 2) NOT NULL,
        high_risk_flags INTEGER NOT NULL
      );
    `);

    // 7. Create Departments table for campus administration
    console.log("[DB INIT] Creating table 'departments'...");
    await client.query(`
      CREATE TABLE departments (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        code VARCHAR(50) UNIQUE NOT NULL,
        head VARCHAR(150) NOT NULL,
        campus VARCHAR(100) DEFAULT 'Nyagatare',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 8. Create Campuses table
    console.log("[DB INIT] Creating table 'campuses'...");
    await client.query(`
      CREATE TABLE campuses (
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

    console.log("[DB INIT] Database tables created successfully!");

    // ==========================================================
    // ⚙️ FIRST ACCOUNT
    // ==========================================================

    const password = `Gsn-${randomBytes(9).toString("base64url")}`;
    await client.query(
      `INSERT INTO users (id, name, email, password_hash, role, campus, department, is_first_login)
       VALUES ('user-super', 'System Administrator', 'superadmin@gsnyagatare.rw', $1, 'SUPER_ADMIN', 'All Campuses', NULL, TRUE)`,
      [await bcrypt.hash(password, 10)]
    );
    console.log(`[DB SETUP] Sign in as superadmin@gsnyagatare.rw with the password ${password} and change it.`);

    console.log("------------------------------------------------------------------");
    console.log("[DB SUCCESS] Database schema initialized successfully!");
    console.log("------------------------------------------------------------------");

  } catch (error) {
    console.error(`[DB INIT ERROR] Failed to initialize database: ${error.message}`);
    console.error(error.stack);
  } finally {
    await client.end();
    console.log("[DB INIT] Disconnected from Neon PostgreSQL.");
  }
};

initializeDatabase();
