import type { NormalizedDiscogsResult } from './discogs.js';
import axios from 'axios';
import { authenticatedDiscogsHeaders, getDiscogsPriceSuggestions, requestDiscogs } from './discogs.js';

type Pressing = {
  title: string;
  uri: string;
  artists: { name: string }[];
  formats: { name: string; qty: string; descriptions?: string[] }[];
  images?: { uri: string; uri150?: string }[];
  master_id?: number;
  country?: string;
  year?: number;
  labels: { catno: string; name: string }[];

  identifiers: { type: string; value: string }[];
};
type Version = { id: number; country: string; catno: string; released: string };

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const catalogNumbers = (r: Pressing) => (r.labels ?? []).map(l => normalize(l.catno ?? '')).filter(s => s && s !== 'none');
const identifiers = (r: Pressing, type: string) => (r.identifiers ?? []).filter(i => i.type === type)
  .map(i => normalize(i.value ?? '')).filter(s => s && s !== 'none');
const discs = (r: Pressing) => (r.formats ?? []).filter(f => f.name === 'CD').reduce((n, f) => n + Number(f.qty), 0);
const overlaps = (a: string[], b: string[]) => a.some(s => b.includes(s));

export function matchPressing(selected: Pressing, candidate: Pressing) {
  if (!selected.master_id || selected.master_id !== candidate.master_id ||
      !discs(selected) || discs(selected) !== discs(candidate) ||
      !overlaps(catalogNumbers(selected), catalogNumbers(candidate))) return null;
  const barcode = overlaps(identifiers(selected, 'Barcode'), identifiers(candidate, 'Barcode'));
  const matrix = overlaps(identifiers(selected, 'Matrix / Runout'), identifiers(candidate, 'Matrix / Runout'));
  if (!barcode && !matrix) return null;
  const country = Boolean(selected.country && selected.country === candidate.country);
  const year = Boolean(selected.year && selected.year === candidate.year);
  return { score: Number(matrix) * 8 + Number(barcode) * 4 + Number(country) * 2 + Number(year),
    evidence: ['catalog number', barcode && 'barcode', matrix && 'matrix', country && 'country', year && 'year'].filter(Boolean) };
}

export async function similarPrices(id: number, token: string) {
  const read = async <T>(path: string) => (await requestDiscogs(() => axios.get<T>(
    'https://api.discogs.com/' + path, { headers: authenticatedDiscogsHeaders(token), timeout: 6000 },
  ))).data;
  const selected = await read<Pressing>('releases/' + id);
  if (!selected.master_id || !discs(selected)) return [];
  const { versions } = await read<{ versions: Version[] }>('masters/' + selected.master_id + '/versions?format=CD&per_page=100');
  const numbers = catalogNumbers(selected);
  const candidates = versions.filter(v => v.id !== id && overlaps(numbers, (v.catno ?? '').split(',').map(normalize)))
    .sort((a, b) => Number(b.country === selected.country) - Number(a.country === selected.country) ||
      Number(b.released?.startsWith(String(selected.year))) - Number(a.released?.startsWith(String(selected.year))));
  const alternatives = [];
  // Inspect at most four candidates. Never infer an exact pressing from its price.
  for (const candidate of candidates.slice(0, 4)) {
    const detail = await read<Pressing>('releases/' + candidate.id);
    const match = matchPressing(selected, detail);
    if (!match) continue;
    const prices = await getDiscogsPriceSuggestions(candidate.id, token);
    if (!prices.length) continue;
    const release: NormalizedDiscogsResult = {
      id: candidate.id, title: detail.title, uri: detail.uri,
      artist: detail.artists.map(a => a.name).join(', '),
      country: detail.country ?? null, year: detail.year ?? null,
      label: detail.labels.map(l => l.name).join(', '),
      catalogNumber: detail.labels.map(l => l.catno).join(', '),
      barcode: detail.identifiers.find(i => i.type === 'Barcode')?.value ?? null,
      format: detail.formats.map(f => [f.name, ...(f.descriptions ?? [])].join(', ')).join(', '),
      thumb: detail.images?.[0]?.uri150 ?? null, coverImage: detail.images?.[0]?.uri ?? null,
      lowestPrice: null,
    };
    alternatives.push({ id: candidate.id, ...match, country: detail.country, year: detail.year, release, suggestions: prices });
  }
  return alternatives.sort((a, b) => b.score - a.score);
}

type Alternative = Awaited<ReturnType<typeof similarPrices>>[number];
type Quote = Pick<Alternative, 'id' | 'suggestions'>;
const quotes = new Map<number, { expires: number; alternatives: Quote[] }>();

// Save only a quote this server offered for this exact pressing, never client-supplied prices.
export function rememberAlternatives(id: number, alternatives: Quote[]) {
  const now = Date.now();
  for (const [key, quote] of quotes) if (quote.expires <= now) quotes.delete(key);
  const expires = now + 30 * 60_000;
  quotes.set(id, { expires, alternatives });
  // A switched pressing uses its own quote, independent of the original selection.
  for (const option of alternatives) {
    quotes.set(option.id, { expires, alternatives: [option] });
  }
}

export function pricingSnapshot(id: number, source: number) {
  const quote = quotes.get(id);
  const chosen = quote && quote.expires > Date.now() ? quote.alternatives.find(a => a.id === source) : undefined;
  if (!chosen?.suggestions.length) return null;
  const price = (grade: string) => chosen.suggestions.find(s => s.condition === grade)?.value ?? null;
  return {
    sourceDiscogsId: id === source ? null : source, checkedAt: new Date(), currency: chosen.suggestions[0].currency,
    mint: price('Mint (M)'), nearMint: price('Near Mint (NM or M-)'),
    veryGoodPlus: price('Very Good Plus (VG+)'), veryGood: price('Very Good (VG)'),
    goodPlus: price('Good Plus (G+)'), good: price('Good (G)'), fair: price('Fair (F)'), poor: price('Poor (P)'),
  };
}
