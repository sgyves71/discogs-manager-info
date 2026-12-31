import path from 'node:path';
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { demoAlbums, demoDirectory } from '../backend/dist/demo-catalog.js';
import { stageBackendConfig } from './stage-safety.mjs';

const { database } = stageBackendConfig(process.cwd(), process.env);
if (!demoAlbums.length || !existsSync(database)) throw new Error('Start with a fresh demo database.');
const db = new DatabaseSync(database);
try {
  db.exec('BEGIN');
  if (db.prepare('SELECT count(*) AS total FROM CdEntry').get().total) throw new Error('Expected an empty catalog.');
  const root = path.join(demoDirectory, 'fixtures');
  const library = db.prepare(`INSERT INTO MusicLibrary (rootPath, lastScannedAt, updatedAt)
    VALUES (?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`).run(root);
  const insert = db.prepare(`INSERT INTO CdEntry (
    title, artist, artistSortName, year, country, label, format, genre, style, discogsId, discogsUri,
    catalogNumber, barcode, mediaCondition, estimatedValue, notes, coverImageData, coverImageMimeType,
    coverImageUpdatedAt, artistSummary, discogsNotes, discogsNotesSource, discogsContextUpdatedAt
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'image/jpeg', CURRENT_TIMESTAMP,
    ?, ?, 'release', CURRENT_TIMESTAMP)`);
  const price = db.prepare(`INSERT INTO DiscogsPriceSuggestion (
    discogsId, currency, mint, nearMint, veryGoodPlus, veryGood, goodPlus, good, fair, poor, checkedAt
  ) VALUES (?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`);
  const track = db.prepare(`INSERT INTO MusicLibraryTrack (
    libraryId, filePath, artist, album, title, trackNumber, format, normalizedArtist, normalizedAlbum, normalizedTitle
  ) VALUES (?, ?, ?, ?, ?, 1, 'mp3', ?, ?, ?)`);
  for (const album of demoAlbums) {
    const { release, suggestions, grade, tracks } = album;
    insert.run(album.title, album.artist, album.artist, album.year, album.country, album.label,
      release.format, album.genre, album.style, album.id, release.uri, album.catalogNumber, release.barcode,
      suggestions[grade].condition, suggestions[grade].value, album.notes, album.cover, album.profile, album.description);
    price.run(album.id, ...suggestions.map(item => item.value));
    if (album.sample) {
      const file = path.join(root, album.sample);
      if (!existsSync(file)) throw new Error('Missing demo audio: ' + album.sample);
      const title = tracks[0].title;
      const indexed = track.run(library.lastInsertRowid, file, album.artist, album.title, title,
        album.artist.toLowerCase(), album.title.toLowerCase(), title.toLowerCase());
      const entry = db.prepare('SELECT id FROM CdEntry WHERE discogsId = ?').get(album.id);
      db.prepare('INSERT INTO PersonalTrackMatch (cdEntryId, libraryTrackId, trackKey) VALUES (?, ?, ?)')
        .run(entry.id, indexed.lastInsertRowid, '1|' + title);
    }
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
} finally {
  db.close();
}
console.log('Seeded ' + demoAlbums.length + ' fictional releases.');
