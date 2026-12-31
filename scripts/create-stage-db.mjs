import { applyStageMigrations } from './stage-migrations.mjs';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stageDatabasePath as resolveStageDatabase } from './stage-safety.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stageDatabasePath = resolveStageDatabase(root);

if (process.argv.includes('--reset')) {
  for (const suffix of ['', '-journal', '-shm', '-wal']) {
    const databaseFile = `${stageDatabasePath}${suffix}`;
    if (existsSync(databaseFile)) rmSync(databaseFile);
  }
}

if (existsSync(stageDatabasePath)) {
  throw new Error(`Stage database already exists at ${stageDatabasePath}. Run npm run stage:reset to replace only the disposable Stage database.`);
}

applyStageMigrations(stageDatabasePath);
console.log(`Created isolated Stage database at ${stageDatabasePath}.`);
