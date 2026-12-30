/**
 * Move school data between a JSON file and PostgreSQL (DATABASE_URL).
 *   npm run db:import -- [file] [--replace]
 *   npm run db:export -- [file]
 */
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { pool } from "../config/db.js";
import { createStateTables } from "../services/documentStore.js";

const [action, ...args] = process.argv.slice(2);
const replace = args.includes("--replace");
const fileArg = args.find((a) => !a.startsWith("--"));

const importData = async () => {
  const file = fileArg || ".local-db.json";
  const text = fs.readFileSync(file, "utf8");
  const db = JSON.parse(text);
  if (!Array.isArray(db.users) || !db.users.length || !Array.isArray(db.students)) {
    throw new Error(`${file} does not look like a school data file.`);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query("SELECT 1 FROM app_state WHERE id = 1 FOR UPDATE");
    if (existing.rows.length && !replace) {
      throw new Error("The database already has school data. Nothing was changed. Add --replace to overwrite it (a backup is kept).");
    }
    await client.query("INSERT INTO app_state_backups (reason, data) SELECT 'before import', data FROM app_state WHERE id = 1");
    await client.query(
      `INSERT INTO app_state (id, data) VALUES (1, $1)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, version = app_state.version + 1, updated_at = now()`,
      [JSON.stringify(db)]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  console.log(`Imported ${db.students.length} students, ${db.users.length} users and ${(db.modules || []).length} classes.`);

  const weak = db.users.filter((u) =>
    ["Admin@123", "Teach@123"].some((p) => u.password_hash && bcrypt.compareSync(p, u.password_hash))
  );
  if (weak.length) {
    console.warn(`WARNING: these accounts still use a public default password. Change them now: ${weak.map((u) => u.email).join(", ")}`);
  }
};

const exportData = async () => {
  const file = fileArg || `.local-db.export-${new Date().toISOString().slice(0, 10)}.json`;
  const { rows } = await pool.query("SELECT data::text AS data FROM app_state WHERE id = 1");
  if (!rows.length) throw new Error("The database has no school data yet.");
  fs.writeFileSync(file, JSON.stringify(JSON.parse(rows[0].data), null, 2), { flag: "wx" });
  console.log(`Saved to ${file}. It contains student data, so keep it private.`);
};

try {
  if (!pool) throw new Error("DATABASE_URL is not set.");
  if (!["import", "export"].includes(action)) throw new Error("Use: import or export");
  await createStateTables(pool);
  await (action === "import" ? importData() : exportData());
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
