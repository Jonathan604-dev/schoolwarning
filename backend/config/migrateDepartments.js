import pg from "pg";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "../.env") });

const { Client } = pg;
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL not found!");
  process.exit(1);
}

const client = new Client({
  connectionString,
  ssl: { rejectUnauthorized: false }
});

async function run() {
  try {
    await client.connect();
    console.log("Connected to Neon PG! Creating departments table...");
    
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
    
    // Check if seeded data exists
    const check = await client.query("SELECT COUNT(*) FROM departments");
    const count = parseInt(check.rows[0].count);
    
    if (count === 0) {
      console.log("Seeding departments...");
      await client.query(`
        INSERT INTO departments (id, name, code, head, campus) VALUES
        ('dept-1', 'Computer Science', 'CS', 'Patrick Mugisha', 'Nyagatare'),
        ('dept-2', 'Business Administration', 'BA', 'Dr. Diane Umuhoza', 'Nyagatare'),
        ('dept-3', 'Information Technology', 'IT', 'Aimable Nshuti', 'Nyagatare');
      `);
      console.log("Departments seeded successfully!");
    } else {
      console.log("Departments table already seeded.");
    }
  } catch (err) {
    console.error("Migration error:", err);
  } finally {
    await client.end();
  }
}

run();
