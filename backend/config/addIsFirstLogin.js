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
    console.log("Connected to Neon PG! Adding is_first_login column...");
    
    // Add is_first_login column default to TRUE
    await client.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_first_login BOOLEAN DEFAULT TRUE;
    `);
    
    // Set is_first_login to FALSE for seeded admin/teacher accounts so they don't break existing demos
    await client.query(`
      UPDATE users SET is_first_login = FALSE WHERE id IN ('user-super', 'user-admin', 'user-alice', 'user-teacher', 'user-teacher-demo');
    `);
    
    console.log("Altered users table successfully! Added is_first_login column.");
  } catch (err) {
    console.error("Error executing alter statement:", err);
  } finally {
    await client.end();
  }
}

run();
