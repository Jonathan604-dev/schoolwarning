import fs from "fs";

const KEEP_DAILY_BACKUPS = 14;
const RECHECK_MS = 10_000;

const CREATE_TABLES = `
  CREATE TABLE IF NOT EXISTS app_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data JSON NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS app_state_backups (
    id SERIAL PRIMARY KEY,
    reason TEXT NOT NULL,
    data JSON NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;

export const createStateTables = (pool) => pool.query(CREATE_TABLES);

/** Local development: one JSON file. */
export const createFileStore = (file) => ({
  kind: "file",
  read: () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null),
  write(text) {
    // Write then rename, so a crash cannot leave a half-written file.
    fs.writeFileSync(`${file}.tmp`, text);
    fs.renameSync(`${file}.tmp`, file);
  },
  flush: async () => {},
  refresh: async () => false,
});

/**
 * Production: the same document in one PostgreSQL row, with a copy in memory.
 * Writers must run one at a time, and must await flush() before reporting success.
 */
export const createPostgresStore = async (pool, { now = Date.now } = {}) => {
  await createStateTables(pool);

  let saved = null; // last text known to be in the database
  let current = null; // what readers see
  let version = 0;
  let checkedAt = 0;
  let backupDay = "";
  let flushing = null;

  const load = async () => {
    const { rows } = await pool.query("SELECT data::text AS data, version FROM app_state WHERE id = 1");
    saved = rows[0]?.data ?? null;
    version = rows[0]?.version ?? 0;
    current = saved;
    checkedAt = now();
  };

  const backupOncePerDay = async () => {
    const day = new Date(now()).toISOString().slice(0, 10);
    if (day === backupDay || version === 0) return;
    await pool.query(`
      INSERT INTO app_state_backups (reason, data)
      SELECT 'daily', data FROM app_state
      WHERE id = 1 AND NOT EXISTS (
        SELECT 1 FROM app_state_backups WHERE reason = 'daily' AND created_at::date = now()::date
      )`);
    await pool.query(
      `DELETE FROM app_state_backups WHERE reason = 'daily' AND id NOT IN (
         SELECT id FROM app_state_backups WHERE reason = 'daily' ORDER BY id DESC LIMIT $1)`,
      [KEEP_DAILY_BACKUPS]
    );
    backupDay = day;
  };

  const save = async () => {
    const text = current;
    try {
      await backupOncePerDay();
      const { rows } =
        version === 0
          ? await pool.query(
              "INSERT INTO app_state (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING RETURNING version",
              [text]
            )
          : await pool.query(
              "UPDATE app_state SET data = $1, version = version + 1, updated_at = now() WHERE id = 1 AND version = $2 RETURNING version",
              [text, version]
            );
      if (!rows.length) {
        throw Object.assign(new Error("The data was changed by another copy of the server."), { code: "STALE" });
      }
      saved = text;
      version = rows[0].version;
      checkedAt = now();
    } catch (error) {
      // Never keep showing data that was not saved.
      current = saved;
      checkedAt = 0;
      await load().catch(() => {});
      throw error;
    }
  };

  await load();

  return {
    kind: "postgres",
    read: () => current,
    write(text) {
      current = text;
    },
    async flush() {
      while (flushing) await flushing.catch(() => {});
      if (current === saved) return;
      flushing = save();
      try {
        await flushing;
      } finally {
        flushing = null;
      }
    },
    /** Picks up changes made by another copy of the server. Returns true when data changed. */
    async refresh({ force = false } = {}) {
      if (current !== saved || flushing || (!force && now() - checkedAt < RECHECK_MS)) return false;
      const { rows } = await pool.query("SELECT version FROM app_state WHERE id = 1");
      checkedAt = now();
      if (current !== saved || (rows[0]?.version ?? 0) === version) return false;
      await load();
      return true;
    },
  };
};
