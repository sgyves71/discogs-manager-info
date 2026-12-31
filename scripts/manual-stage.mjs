import { applyStageMigrations } from './stage-migrations.mjs';
import { existsSync, readFileSync, renameSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { manualApiPort, manualDatabaseUrl, stageBackendConfig, stageHost } from './stage-safety.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const reset = args[0] === '--reset';
const lan = args[0] === '--lan';
if (args.length > 1 || (args.length && !reset && !lan)) throw new Error('Expected --reset or --lan.');

const config = {
  APP_ENV: 'stage',
  STAGE_DISCOGS_MODE: 'manual',
  DATABASE_URL: manualDatabaseUrl(root),
  HOST: stageHost,
  PORT: String(manualApiPort),
};
const { database } = stageBackendConfig(root, config);
console.log('Manual Stage database:', database);

// The OS releases this exclusive lock even if the launcher crashes.
const lock = createServer(socket => socket.destroy());
await new Promise((resolve, reject) => {
  lock.once('error', error => reject(error.code === 'EADDRINUSE'
    ? new Error('Manual Stage is running or port 3103 is busy. Stop it before starting or resetting.')
    : error));
  lock.listen({ host: stageHost, port: 3103, exclusive: true }, resolve);
});

if (reset) {
  try {
    if (existsSync(database)) {
      const db = new DatabaseSync(database);
      try {
        if (db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get().busy) throw new Error('Database is busy.');
      } finally {
        db.close();
      }
      if (['-wal', '-shm', '-journal'].some(suffix => existsSync(database + suffix))) {
        throw new Error('Close other database clients before resetting.');
      }
      const backup = database.replace(/\.db$/, '-' + Date.now() + '.db');
      renameSync(database, backup);
      console.log('Archived:', backup);
    }
    console.log('Next launch starts empty.');
  } finally {
    lock.close();
  }
} else {
  const envFile = path.join(root, 'backend/.env.stage');
  const settings = existsSync(envFile) ? dotenv.parse(readFileSync(envFile)) : {};
  if (!(settings.STAGE_DISCOGS_READ_TOKEN ?? process.env.STAGE_DISCOGS_READ_TOKEN)?.trim()) {
    throw new Error('Set STAGE_DISCOGS_READ_TOKEN in backend/.env.stage or your shell.');
  }
  if (Object.keys(config).some(key => key in settings)) throw new Error('Remove Stage overrides from backend/.env.stage.');
  const frontend = path.join(root, 'frontend');
  if (lan && !['lan-cert.pem', 'lan-key.pem'].every(file => existsSync(path.join(frontend, 'certs', file)))) {
    throw new Error('Phone access requires the HTTPS certificate and key in frontend/certs.');
  }

  Object.assign(process.env, config, {
    VITE_API_PROXY_TARGET: 'http://' + stageHost + ':' + manualApiPort,
    VITE_PORT: '5175',
  });
  applyStageMigrations(database);
  const vite = await import('vite');
  const server = await vite.createServer({
    root: frontend,
    server: { host: lan ? '0.0.0.0' : stageHost, strictPort: true },
  });
  await import('../backend/src/index.ts');
  await server.listen();
  server.printUrls();
}
