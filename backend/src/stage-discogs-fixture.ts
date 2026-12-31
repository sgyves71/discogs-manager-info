import type { DiscogsReleaseCatalogInfo, DiscogsReleaseContext, DiscogsReleaseImage, DiscogsReleaseTrack, NormalizedDiscogsResult } from './discogs.js';

import { demoAlbum, demoAlbums } from './demo-catalog.js';

export const STAGE_DISCOGS_RELEASE_ID = 900101;
const coverImage = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300"%3E%3Crect width="300" height="300" fill="%231f2933"/%3E%3Ccircle cx="150" cy="150" r="92" fill="%235aa6d1"/%3E%3Ccircle cx="150" cy="150" r="28" fill="%231f2933"/%3E%3Ctext x="150" y="268" fill="white" font-family="Arial" font-size="22" text-anchor="middle"%3EStage Mock%3C/text%3E%3C/svg%3E';

const primaryResult: NormalizedDiscogsResult = {
  id: STAGE_DISCOGS_RELEASE_ID,
  artist: 'Stage Mock Artist',
  title: 'Mocked CD Album',
  year: 1988,
  country: 'US',
  label: 'Search Result Label',
  format: 'CD, Album',
  uri: `/release/${STAGE_DISCOGS_RELEASE_ID}`,
  thumb: coverImage,
  coverImage,
  catalogNumber: 'SEARCH-PLACEHOLDER',
  barcode: null,
  lowestPrice: 12.5,
};

const alternateResult: NormalizedDiscogsResult = {
  ...primaryResult,
  id: 900102,
  title: 'Mocked CD Album (Reissue)',
  year: 1998,
  country: 'UK',
  catalogNumber: 'MOCK-CD-002',
};

const reviewerBarcode = '0200000001018';
const reviewerPressings: NormalizedDiscogsResult[] = [
  {
    id: 900121, artist: 'Harbor Signals', title: 'Night Crossing', year: 1994, country: 'US',
    label: 'Breakwater Records', format: 'CD, Album', uri: '/release/900121',
    thumb: null, coverImage: null, catalogNumber: 'BWCD-014', barcode: reviewerBarcode, lowestPrice: null,
  },
  {
    id: 900122, artist: 'Harbor Signals', title: 'Night Crossing', year: 2004, country: 'UK',
    label: 'Breakwater Archive', format: 'CD, Album, Reissue', uri: '/release/900122',
    thumb: null, coverImage: null, catalogNumber: 'BWA-CD-014', barcode: reviewerBarcode, lowestPrice: null,
  },
  {
    id: 900141, artist: 'Quiet Meridian', title: 'Tidal Maps', year: 1994, country: 'US',
    label: 'Breakwater Records', format: 'CD, Album', uri: '/release/900141',
    thumb: null, coverImage: null, catalogNumber: 'BWCD-041', barcode: '0200000001049', lowestPrice: null,
  },
  {
    id: 900142, artist: 'Quiet Meridian', title: 'Tidal Maps', year: 2004, country: 'UK',
    label: 'Breakwater Archive', format: 'CD, Album, Reissue', uri: '/release/900142',
    thumb: null, coverImage: null, catalogNumber: 'BWA-CD-041', barcode: '0200000001049', lowestPrice: null,
  },
  {
    id: 900123, artist: 'Harbor Signals', title: 'Low Tide Sessions', year: 1996, country: 'US',
    label: 'Breakwater Records', format: 'CD, EP', uri: '/release/900123',
    thumb: null, coverImage: null, catalogNumber: 'BWCD-021', barcode: null, lowestPrice: null,
  },
];

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export function searchStageDiscogsReleases(criteria: { query: string; artist: string; title: string; catalogNumber: string; barcode: string }): NormalizedDiscogsResult[] {
  const values = [criteria.query, criteria.artist, criteria.title, criteria.catalogNumber, criteria.barcode].map(normalized).filter(Boolean);
  if (!values.length) return [];
  const candidates = demoAlbums.length ? demoAlbums.map(album => album.release) : reviewerPressings;
  const reviewerMatches = candidates.filter((release) => {
    const { query, artist, title, catalogNumber, barcode } = criteria;
    return (!query.trim() || normalized(`${release.artist} ${release.title}`).includes(normalized(query))) &&
      (!artist.trim() || normalized(release.artist).includes(normalized(artist))) &&
      (!title.trim() || normalized(release.title).includes(normalized(title))) &&
      (!catalogNumber.trim() || normalized(release.catalogNumber ?? '') === normalized(catalogNumber)) &&
      (!barcode.trim() || release.barcode === barcode.trim());
  });
  if (demoAlbums.length || reviewerMatches.length) return reviewerMatches;
  const knownSearch = values.some((value) => ['stage mock', 'mocked cd', 'mock-cd-001', '0123456789012'].some((term) => value.includes(term)));
  return knownSearch ? [primaryResult, alternateResult] : [];
}

export function getStageDiscogsCatalogInfo(releaseId: number): DiscogsReleaseCatalogInfo | null {
  const pressing = demoAlbum(releaseId)?.release ?? reviewerPressings.find((release) => release.id === releaseId);
  if (pressing) {
    return { label: pressing.label, catalogNumber: pressing.catalogNumber, barcode: pressing.barcode };
  }
  if (releaseId !== STAGE_DISCOGS_RELEASE_ID) return null;
  return { label: 'Mock Records', catalogNumber: 'MOCK-CD-001', barcode: 'Text: 0 123456 789012 · Scanned: 0123456789012' };
}

export function getStageDiscogsContext(releaseId: number): DiscogsReleaseContext | null {
  const album = demoAlbum(releaseId);
  if (album) return {
    artistProfile: album.profile, description: album.description, descriptionSource: 'release',
    genre: album.genre, style: album.style,
  };
  if (releaseId !== STAGE_DISCOGS_RELEASE_ID) return null;
  return {
    artistProfile: 'Stage Mock Artist is a synthetic artist used only for repeatable automated testing.',
    description: 'This synthetic CD release supplies stable label, barcode, tracklist, and context data for Stage tests.',
    descriptionSource: 'release',
    genre: 'Rock',
    style: 'Hard Rock',
  };
}

export function getStageDiscogsCover(releaseId: number): string | null {
  const album = demoAlbum(releaseId);
  if (album) return album.release.coverImage;
  return releaseId === STAGE_DISCOGS_RELEASE_ID || releaseId === 900102 ? coverImage : null;
}

export function getStageDiscogsImages(releaseId: number): DiscogsReleaseImage[] | null {
  const cover = getStageDiscogsCover(releaseId);
  return cover ? [{ url: cover, thumbnailUrl: cover }] : null;
}

export function getStageDiscogsTracklist(releaseId: number): DiscogsReleaseTrack[] | null {
  const album = demoAlbum(releaseId);
  if (album) return album.tracks;
  if (releaseId !== STAGE_DISCOGS_RELEASE_ID) return null;
  return [
    { position: '1', title: 'Stage Song One', duration: '3:21' },
    { position: '2', title: 'Stage Song Two', duration: '4:05' },
  ];
}

export function stageSimilarPrices(id: number) {
  return id === 900122 ? [{
    release: reviewerPressings[0], id: 900121, score: 4, country: 'US', year: 1994, evidence: ['barcode'],
    suggestions: [
      ['Mint (M)', 20], ['Near Mint (NM or M-)', 17], ['Very Good Plus (VG+)', 13],
      ['Very Good (VG)', 9.25], ['Good Plus (G+)', 6], ['Good (G)', 4], ['Fair (F)', 2], ['Poor (P)', 1],
    ].map(([condition, value]) => ({ condition: String(condition), value: Number(value), currency: 'USD' })),
  }] : [];
}
