import { useEffect, useRef, useState } from 'react';
import { catalogContextApi } from '../../catalog/api/catalog-context-api';
import type { DiscogsSuggestions } from '../../catalog/controllers/useCatalogDetailController';
import type { DiscogsSearchController } from './useDiscogsSearchController';

type Search = Pick<DiscogsSearchController, 'selectedRelease' | 'detailsCache' | 'results' | 'loading'>;
type Prices = { stats: DiscogsSuggestions; pricingSourceId?: number; status: string };
type Scan = { checked: number; total: number; failures: number; running: boolean };

async function lookup(id: number, signal: AbortSignal): Promise<Prices> {
  const response = await catalogContextApi.suggestions(id, signal);
  const data = await response.json();
  if (!response.ok || !Array.isArray(data.suggestions)) throw new Error(data.error || 'Pricing unavailable.');
  return {
    stats: data.suggestions, pricingSourceId: data.pricingSourceId,
    status: data.suggestions.length ? '' : 'No pricing suggestions found',
  };
}

export function useSearchPricing({ selectedRelease, results, detailsCache, loading }: Search, enabled: boolean) {
  const id = selectedRelease?.id;
  const [dismissed, setDismissed] = useState(false);
  const [scan, setScan] = useState<Scan | null>(null);
  const [retry, setRetry] = useState(0);
  const [, setLoaded] = useState<Prices>();
  const [failure, setFailure] = useState<{ id: number; message: string }>();
  const batch = useRef<AbortController | null>(null);
  const cache = detailsCache.current;

  useEffect(() => {
    if (loading || !results.length || !enabled) {
      setDismissed(false);
      setScan(null);
      setFailure(undefined);
    }
    return () => { batch.current?.abort(); batch.current = null; };
  }, [loading, results.length, enabled]);

  useEffect(() => {
    if (!enabled || !id || loading || scan?.running || cache.get(id)?.suggestions) return;
    const controller = new AbortController();
    setFailure(undefined);
    void lookup(id, controller.signal).then(prices => {
      const entry = cache.get(id);
      if (!controller.signal.aborted && entry) {
        entry.suggestions = prices;
        setFailure(undefined);
        setLoaded(prices);
      }
    }).catch(error => {
      if (!controller.signal.aborted) setFailure({ id, message: error.message });
    });
    return () => controller.abort();
  }, [id, enabled, loading, retry, scan?.running, cache]);

  const current = enabled && id ? cache.get(id)?.suggestions : undefined;
  const failed = !current && failure?.id === id ? failure : undefined;
  const misses = new Set(results.filter(r => cache.get(r.id)?.suggestions?.stats.length === 0).map(r => r.id));
  const vgPrices = new Map<number, DiscogsSuggestions[number]>();
  for (const release of results) {
    const vg = cache.get(release.id)?.suggestions?.stats.find(price => price.condition === 'Very Good (VG)');
    if (vg) vgPrices.set(release.id, vg);
  }
  const remaining = results.filter(r => !cache.get(r.id)?.suggestions);

  async function checkRemaining() {
    setDismissed(true);
    const controller = new AbortController();
    batch.current = controller;
    const total = remaining.length;
    let checked = 0;
    let failures = 0;
    setScan({ checked, total, failures, running: true });
    // Await each response so the backend's shared Discogs scheduler controls the pace.
    for (const release of remaining) {
      if (controller.signal.aborted) break;
      try {
        const suggestions = await lookup(release.id, controller.signal);
        if (controller.signal.aborted) break;
        cache.set(release.id, { ...cache.get(release.id), release, suggestions });
      } catch {
        if (controller.signal.aborted) break;
        failures++;
      }
      checked++;
      setScan({ checked, total, failures, running: true });
    }
    if (batch.current === controller) {
      batch.current = null;
      setScan({ checked, total, failures, running: false });
    }
  }

  const priced = results.length - remaining.length - misses.size;
  const summary = priced + ' with prices, ' + misses.size + ' without';
  const progress = !scan ? '' : scan.running
    ? 'Checking prices for ' + (scan.checked + 1) + ' of ' + scan.total + ' remaining pressings...'
    : (scan.checked === scan.total ? 'Check complete. ' : 'Check stopped. ') + summary
      + (scan.failures ? '. ' + scan.failures + ' failed. Open those cards to retry.' : '.');
  return {
    pricing: {
      completed: Boolean(scan && !scan.running && scan.checked === scan.total),
      misses, vgPrices, remaining: remaining.length, offer: !dismissed && current?.stats.length === 0 && remaining.length > 0,
      failed: Boolean(failed), retry: () => setRetry(value => value + 1),
      dismiss: () => setDismissed(true), scan: checkRemaining, progress, scanning: scan?.running,
      stop: () => batch.current?.abort(),
    },
    pricingSourceId: current?.pricingSourceId,
    discogsSearchSuggestions: current?.stats ?? null,
    discogsSearchSuggestionsStatus: current?.status ?? failed?.message ?? (enabled && id ? 'Loading Discogs price suggestions...' : ''),
  };
}
