import { useEffect, useState } from 'react';
import type { CdEntry } from '../../../types';
import { MEDIA_CONDITIONS } from '../../../utils/catalog';
import { catalogApi } from '../api/catalog-api';
import { catalogContextApi } from '../api/catalog-context-api';
import type { Alternative } from '../controllers/useCatalogContextController';
import type { DiscogsSuggestions } from '../controllers/useCatalogDetailController';
import { PriceList, PriceOptions } from './PriceOptions';

const grades = ['mint', 'nearMint', 'veryGoodPlus', 'veryGood', 'goodPlus', 'good', 'fair', 'poor'] as const;
type Snapshot = Record<typeof grades[number], number | null> & { currency: string | null; sourceDiscogsId: number | null };
type Props = { entry: CdEntry; requireDiscogs: (action: () => void) => void; onSwitch: (option: Alternative) => void };

function storedPrices(snapshot: Snapshot | null): DiscogsSuggestions {
  if (!snapshot) return [];
  return grades.flatMap((grade, index) => {
    const value = snapshot[grade];
    return value == null ? [] : [{ condition: MEDIA_CONDITIONS[index], value, currency: snapshot.currency }];
  });
}

async function read<T>(request: Promise<Response>): Promise<T> {
  const response = await request;
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || 'Pricing unavailable');
  }
  return response.json();
}

export function CatalogPricing({ entry, onSwitch, requireDiscogs }: Props) {
  const [saved, setSaved] = useState<Snapshot | null>(null);
  const [options, setOptions] = useState<Alternative[]>([]);
  const [status, setStatus] = useState('Loading saved pricing...');
  const [busy, setBusy] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const prices = storedPrices(saved);
  const id = entry.discogsId;

  useEffect(() => {
    let cancelled = false;
    read<Snapshot | null>(catalogApi.pricing(entry.id)).then(snapshot => {
      if (!cancelled) { setSaved(snapshot); setStatus(''); }
    }).catch(() => {
      if (!cancelled) { setLoadFailed(true); setStatus('Could not load saved pricing. Reopen this entry to retry.'); }
    }).finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; };
  }, [entry.id]);

  async function save(source: number) {
    if (!id) return;
    setBusy(true);
    setStatus('Saving price suggestions...');
    try {
      setSaved(await read<Snapshot>(catalogApi.savePricing(entry.id, id, source)));
      setOptions([]);
      setStatus('Pricing saved. Your estimate is unchanged.');
    } catch {
      setOptions([]);
      setStatus('Unable to save pricing. Check prices again.');
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    if (!id) return;
    setBusy(true);
    setOptions([]);
    setStatus('Checking this release for prices...');
    try {
      const direct = await read<{ suggestions: DiscogsSuggestions }>(catalogContextApi.suggestions(id));
      if (direct.suggestions.length) return await save(id);
      setStatus('Fetching value estimates of possible matches...');
      const result = await read<{ alternatives: Alternative[] }>(catalogContextApi.similarPrices(id));
      setOptions(result.alternatives);
      setStatus(result.alternatives.length
        ? 'No direct prices. Choose a pricing source or review a different pressing.'
        : 'No similar pressings with prices found.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not check prices. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="detail-section" aria-label="Discogs pricing" aria-busy={busy}>
    <strong>Discogs suggested selling prices</strong>
    {status && <p role="status">{status}</p>}
    {prices.length ? <>
      {saved?.sourceDiscogsId && <p>Prices from similar release #{saved.sourceDiscogsId}</p>}
      <PriceList suggestions={prices} />
      {id && !busy && !options.length && (
        <button type="button" onClick={() => requireDiscogs(() => void check())}>Refresh prices</button>
      )}
    </> : !loadFailed && !busy && <>
      <p>No pricing data set.</p>
      {id && !options.length && <button type="button" onClick={() => requireDiscogs(() => void check())}>Check prices for this release</button>}
    </>}
    {!busy && <PriceOptions options={options} onUse={save} onSwitch={onSwitch} />}
  </section>;
}
