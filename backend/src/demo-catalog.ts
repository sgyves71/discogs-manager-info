import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { NormalizedDiscogsResult } from './discogs.js';

type Album = {
  id: number; artist: string; title: string; year: number; country: string;
  label: string; catalogNumber: string; genre: string; style: string; grade: number;
  vg: number; notes: string; profile: string; description: string; tracks: string[];
  sample?: string; duration?: string; format?: string;
};

export const demoDirectory = path.resolve('demo');
const grades = ['Mint (M)', 'Near Mint (NM or M-)', 'Very Good Plus (VG+)', 'Very Good (VG)',
  'Good Plus (G+)', 'Good (G)', 'Fair (F)', 'Poor (P)'];

function barcode(id: number) {
  const digits = '020000' + id;
  const sum = [...digits].reduce((n, digit, index) => n + Number(digit) * (index % 2 ? 3 : 1), 0);
  return digits + (10 - sum % 10) % 10;
}

function fixture(album: Album, index: number) {
  const cover = readFileSync(path.join(demoDirectory, 'fixtures', (index + 1) + '.jpg'));
  const image = 'data:image/jpeg;base64,' + cover.toString('base64');
  const release: NormalizedDiscogsResult = {
    id: album.id, artist: album.artist, title: album.title, year: album.year, country: album.country,
    label: album.label, catalogNumber: album.catalogNumber, format: album.format ?? 'CD, Album',
    barcode: barcode(album.id), uri: '/release/' + album.id, thumb: image, coverImage: image, lowestPrice: null,
  };
  const suggestions = [2.1, 1.7, 1.35, 1, 0.75, 0.5, 0.25, 0.1].map((factor, i) => ({
    condition: grades[i], value: Number((album.vg * factor).toFixed(2)), currency: 'USD',
  }));
  const tracks = album.tracks.map((title, i) => ({
    position: String(i + 1), title, duration: i === 0 && album.duration ? album.duration : (3 + i % 2) + ':24',
  }));
  return { ...album, release, cover, suggestions, tracks };
}

export const demoAlbums = process.env.APP_ENV === 'stage' && process.env.STAGE_DEMO_CATALOG === '1'
  ? (JSON.parse(readFileSync(path.join(demoDirectory, 'albums.json'), 'utf8')) as Album[]).map(fixture)
  : [];

export const demoAlbum = (id: number) => demoAlbums.find(album => album.id === id);
