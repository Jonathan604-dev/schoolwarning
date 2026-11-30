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
      ('ann-1', 'End of Term Grade Review Schedule', 'Please ensure all secondary school teachers complete student grades entry and upload attendance records. This enables accurate early-warning assessment.', 'Super Admin', 'All', NOW() - INTERVAL '2 days'),
      ('ann-2', 'Term 2 Academic Audit Meeting', 'All Mathematics & Sciences teachers must attend a progress review meeting in the Staff Room on Wednesday at 10:00 AM.', 'Head Teacher', 'Nyagatare', NOW() - INTERVAL '1 day'),
      ('ann-3', 'Parent-Teacher Support Meetings', 'Parents and guardians in Nyagatare District are invited to review learner attendance and academic progress this Friday.', 'Head Teacher', 'Nyagatare', NOW() - INTERVAL '12 hours')
    `);
    console.log("Seeded announcements table with realistic G.S NYAGATARE data.");

    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
};

run();
