import type { CdEntry, DiscogsReleaseTrack } from '../types';

export const MEDIA_CONDITIONS = ['Mint (M)', 'Near Mint (NM or M-)', 'Very Good Plus (VG+)', 'Very Good (VG)', 'Good Plus (G+)', 'Good (G)', 'Fair (F)', 'Poor (P)'];

export function formatDiscogsText(text: string): string {
  return text.replace(/(?:â€¢|Â·)/gu, ' - ').replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '$1').replace(/\[a=([^\]]+)\]/gi, '$1').replace(/\[r=?([0-9]+)\]/gi, 'Discogs release #$1').replace(/\[m=?([0-9]+)\]/gi, 'Discogs master #$1').replace(/\[l=?([0-9]+)\]/gi, 'Discogs label #$1').replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, '$2 ($1)').replace(/\[\/?(?:i|u|s|quote|list|\*)\]/gi, '').trim();
}

export function previewDiscogsText(text: string, wordLimit = 50): string {
  const words = text.trim().split(/\s+/u);
  return words.length > wordLimit ? `${words.slice(0, wordLimit).join(' ')}…` : text;
}

export function formatMusicBrainzGenre(value: string): string {
  return value.toLocaleLowerCase().replace(/(^|[\s/&-])(\p{L})/gu, (_match, prefix: string, letter: string) => `${prefix}${letter.toLocaleUpperCase()}`);
}

export function formatDiscogsMarketPrice(value: number | null | undefined, currency: string | null | undefined): string {
  if (value == null) return 'Not available';
  if (currency) { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value); } catch { /* fall through */ } }
  return `$${value.toFixed(2)}`;
}

export function formatDiscogsMarketDate(value: string | null | undefined): string {
  if (!value) return 'Not available';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleDateString();
}

export function catalogCoverUrl(entry: Pick<CdEntry, 'id' | 'coverImageUpdatedAt'>): string {
  return `/api/cds/${entry.id}/cover${entry.coverImageUpdatedAt ? `?updated=${encodeURIComponent(entry.coverImageUpdatedAt)}` : ''}`;
}

export function cleanExternalSearchText(value: string): string {
  return value.replace(/\s*\(\d+\)(?=\s*(?:=|$))/gu, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').replace(/\s*(?:=|\/|\||-)\s*$/u, '').trim();
}

export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function youtubeSearchUrl(...terms: string[]): string {
  const query = terms.join(' ')
    .replace(/\s*\(\d+\)(?=\s*(?:=|$))/gu, '')
    .replace(/\b([a-z]{1,3})\/([a-z]{1,3})\b/gi, '$1$2')
    .replace(/['\u2019]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

export const trackKey = (track: DiscogsReleaseTrack): string => `${track.position || ''}|${track.title}`;

export function sharedPhysicalTrackPosition(tracks: DiscogsReleaseTrack[], track: DiscogsReleaseTrack): string | null {
  const position = track.position?.trim() ?? '';
  const match = /^(.*\d)([a-z])$/iu.exec(position);
  if (!match?.[1]) return null;
  const stem = match[1].toLocaleLowerCase();
  const siblingCount = tracks.filter((candidate) => {
    const candidateMatch = /^(.*\d)([a-z])$/iu.exec(candidate.position?.trim() ?? '');
    return candidateMatch?.[1]?.toLocaleLowerCase() === stem;
  }).length;
  return siblingCount > 1 ? match[1] : null;
}

export function trackDurationSeconds(duration: string | null): number | null {
  if (!duration) return null;
  const parts = duration.split(':').map(Number);
  if (parts.some((part) => !Number.isFinite(part))) return null;
  return parts.reduce((seconds, part) => seconds * 60 + part, 0) || null;
}
