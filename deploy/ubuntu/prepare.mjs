import { DatabaseSync, backup } from 'node:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, win32 } from 'node:path';

const database = '/app/backend/prisma/dev.db';
if (existsSync(database)) {
  const existing = new DatabaseSync(database, { readOnly: true });
  try {
    if (existing.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('Invalid catalog');
    mkdirSync('/app/backend/prisma/backups', { recursive: true });
    await backup(existing, '/app/backend/prisma/backups/catalog-' + Date.now() + '.db');
  } finally {
    existing.close();
  }
}
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'schema/schema.prisma'], {
  env: { ...process.env, DATABASE_URL: 'file:' + database }, stdio: 'inherit',
});

const db = new DatabaseSync(database);
try {
  const library = db.prepare('SELECT rootPath FROM MusicLibrary').get();
  if (library && win32.isAbsolute(library.rootPath) && library.rootPath.includes('\\')) {
    const translate = value => {
      const relative = win32.relative(library.rootPath, value);
      if (win32.isAbsolute(relative) || relative.split('\\').includes('..')) throw new Error('Path outside original library');
      return resolve('/music', relative.replaceAll('\\', '/'));
    };
    db.exec('BEGIN');
    try {
      for (const [table, column] of [['MusicLibraryTrack', 'filePath'], ['CdEntry', 'personalAlbumFolderPath']]) {
        const rows = db.prepare('SELECT id, ' + column + ' AS value FROM ' + table + ' WHERE ' + column + ' IS NOT NULL').all();
        const update = db.prepare('UPDATE ' + table + ' SET ' + column + '=? WHERE id=?');
        for (const row of rows) update.run(translate(row.value), row.id);
      }
      db.exec("UPDATE MusicLibrary SET rootPath='/music'");
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Invalid catalog links');
  console.log('Catalog entries:', db.prepare('SELECT count(*) AS total FROM CdEntry').get().total);
} finally {
  db.close();
}
