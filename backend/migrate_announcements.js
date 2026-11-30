import { query } from "./config/db.js";

const run = async () => {
  try {
    console.log("Connected to Neon PostgreSQL!");

    // 1. Create Table
    await query(`
      CREATE TABLE IF NOT EXISTS announcements (
        id VARCHAR(50) PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        sender VARCHAR(150) NOT NULL,
        campus VARCHAR(100) NOT NULL DEFAULT 'All', -- 'Nyagatare', 'Musanze', 'Rubavu', 'All'
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log("Created table 'announcements' successfully.");

    // 2. Clear & Seed default entries
    await query("DELETE FROM announcements");

    await query(`
      INSERT INTO announcements (id, title, message, sender, campus, created_at) VALUES
      ('ann-1', 'End of Term Grade Review Schedule', 'Please ensure all teachers complete student grades entry and upload attendance by May 25, 2026. This allows the AI algorithms to run final risk assessments accurately.', 'Super Admin (Dr. Jean-Paul)', 'All', NOW() - INTERVAL '2 days'),
      ('ann-2', 'Mid-Term Academic Audit Meeting', 'All Computer Science faculty members must attend a progress review meeting in Conference Hall B on Wednesday at 10:00 AM.', 'G.S NYAGATARE Admin', 'Nyagatare', NOW() - INTERVAL '1 day'),
      ('ann-3', 'Tuition Clearance Deadline Reminder', 'Students with outstanding tuition fees must clear accounts by Friday. AI predictive models have flagged 2 accounts under risk due to payment blocks.', 'G.S NYAGATARE Admin', 'Nyagatare', NOW() - INTERVAL '12 hours'),
      ('ann-4', 'Northern Campus Faculty Workshop', 'A workshop on integrating predictive tutoring strategies will be hosted in Room 4 on Thursday.', 'Musanze Campus Admin', 'Musanze', NOW() - INTERVAL '3 hours')
    `);
    console.log("Seeded announcements table with realistic G.S NYAGATARE data.");

    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
};

run();
