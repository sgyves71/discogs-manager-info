import type { Alternative } from '../controllers/useCatalogContextController';
import type { DiscogsSuggestions } from '../controllers/useCatalogDetailController';
import { formatDiscogsMarketPrice } from '../../../utils/catalog';

export function PriceList({ suggestions }: { suggestions: DiscogsSuggestions }) {
  return <>{suggestions.map(({ condition, value, currency }) => (
    <div key={condition} className={condition === 'Very Good (VG)' ? 'suggested-vg' : undefined}>{condition} <span>{formatDiscogsMarketPrice(value, currency)}</span></div>
  ))}</>;
}

type Props = {
  options: Alternative[];
  selectedId?: number;
  onUse: (id: number) => void;
  onSwitch: (option: Alternative) => void;
};

export function PriceOptions({ options, selectedId, onUse, onSwitch }: Props) {
  return <>
    {options.length > 1 && (
      <p className="hint">
        {options.length} similar pressings have prices. Closest matches among the pressings checked appear first.
        Use prices to keep your release, or switch if another pressing matches your copy.
      </p>
    )}
    {options.map(option => (
    <div key={option.id}>
      <a href={`https://www.discogs.com/release/${option.id}`} target="_blank" rel="noreferrer">
        #{option.id} {option.country} {option.year}
      </a>
      <div>Matches {option.evidence.join(', ')}</div>
      <button type="button" aria-pressed={selectedId === option.id} onClick={() => onUse(option.id)}>
        Use prices from #{option.id}
      </button>
      <button type="button" onClick={() => onSwitch(option)}>Switch to release #{option.id}</button>
      <PriceList suggestions={option.suggestions} />
    </div>
  ))}</>;
}
