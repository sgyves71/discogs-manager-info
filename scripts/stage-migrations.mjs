import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function applyStageMigrations(stageDatabasePath) {
  const migrationsDirectory = path.join(path.dirname(stageDatabasePath), 'migrations');
  const database = new DatabaseSync(stageDatabasePath);
  try {
    database.exec(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "checksum" TEXT NOT NULL,
      "finished_at" DATETIME,
      "migration_name" TEXT NOT NULL,
      "logs" TEXT,
      "rolled_back_at" DATETIME,
      "started_at" DATETIME NOT NULL DEFAULT current_timestamp,
      "applied_steps_count" INTEGER UNSIGNED NOT NULL DEFAULT 0
    )`);

    const migrations = readdirSync(migrationsDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    const recordMigration = database.prepare(`INSERT INTO "_prisma_migrations"
      ("id", "checksum", "finished_at", "migration_name", "started_at", "applied_steps_count")
      VALUES (?, ?, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP, 1)`);

    const applied = database.prepare('SELECT migration_name, checksum FROM _prisma_migrations ORDER BY rowid').all();
    for (const [index, previous] of applied.entries()) {
      if (previous.migration_name !== migrations[index] ||
        previous.checksum !== createHash('sha256').update(readFileSync(path.join(migrationsDirectory, migrations[index], 'migration.sql'))).digest('hex')) {
        throw new Error('Migration history changed. Archive this manual database before switching schemas.');
      }
    }
    for (const migrationName of migrations.slice(applied.length)) {
      const migrationPath = path.join(migrationsDirectory, migrationName, 'migration.sql');
      const sql = readFileSync(migrationPath, 'utf8');
      // SQLite ignores foreign_keys changes inside a transaction. A table rebuild
      // must preserve child rows when it drops the old parent table.
      const rebuild = /PRAGMA foreign_keys\s*=\s*OFF/i.test(sql);
      if (rebuild) database.exec('PRAGMA foreign_keys=OFF');
      database.exec('BEGIN');
      try {
        database.exec(sql);
        if (rebuild && database.prepare('PRAGMA foreign_key_check').get()) {
          throw new Error('Migration would leave orphaned records.');
        }
        recordMigration.run(randomUUID(), createHash('sha256').update(sql).digest('hex'), migrationName);
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
  } finally {
    database.close();
  }
}
