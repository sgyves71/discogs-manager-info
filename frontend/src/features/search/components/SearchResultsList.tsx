import { PriceList, PriceOptions } from '../../catalog/components/PriceOptions';
import { useState } from 'react';

import type { DiscogsResult as SearchRelease } from '../../../types';

const savedPricingLabels = {
  direct: 'Prices saved',
  similar: 'Prices from a similar pressing',
  empty: 'No prices at last check',
};
type ReleaseContext = { description: string | null; descriptionSource: 'release' | 'album' | 'artist' | null; genre: string | null; style: string | null };
import type { DiscogsSuggestions } from '../../catalog/controllers/useCatalogDetailController';

type SearchResultsListProps = Pick<ReturnType<typeof import('../../catalog/controllers/useCatalogContextController').useCatalogContextController>, 'pricing' | 'switchPressing' | 'findSimilar' | 'chooseSource'> & {
  releases: SearchRelease[];
  selectedRelease: SearchRelease | null;
  coverImages: Record<number, string | null>;
  releaseContext: ReleaseContext | null;
  releaseContextStatus: string;
  releaseCatalogInfoStatus: string;
  includeDiscogsSuggestions: boolean;
  discogsSuggestions: DiscogsSuggestions | null;
  discogsSuggestionsStatus: string;
  onSelect: (release: SearchRelease) => void;
  onEditAndAdd: () => void;
  formatDiscogsText: (text: string) => string;
  formatPrice: (value: number | null | undefined, currency: string | null | undefined) => string;
};

export function SearchResultsList({
  pricing, switchPressing, findSimilar, chooseSource, releases, selectedRelease, coverImages, releaseContext, releaseContextStatus, releaseCatalogInfoStatus,
  includeDiscogsSuggestions, discogsSuggestions, discogsSuggestionsStatus,
  onSelect, onEditAndAdd, formatDiscogsText,
}: SearchResultsListProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  return <div className="results-list">
    {releases.map((release) => {
      const isSelected = selectedRelease?.id === release.id && expandedId === release.id;
      const coverArt = release.coverImage || coverImages[release.id] || release.thumb;
      const detailsId = `release-details-${release.id}`;
      return <article key={release.id} className={`result-card${isSelected ? ' selected' : ''}`}>
        <button type="button" className="result-summary" aria-expanded={isSelected}
          aria-controls={isSelected ? detailsId : undefined}
          onClick={() => {
            setExpandedId(isSelected ? null : release.id);
            if (!isSelected) onSelect(release);
          }}>
          {coverArt ? <img className="cover-thumbnail" src={coverArt} alt="" /> : <span className="cover-placeholder" aria-hidden="true">No cover</span>}
          <span className="result-content">
            <span className="result-artist">{release.artist || 'Unknown artist'}</span>
            <strong className="result-title">{release.title || 'Untitled release'}</strong>
            <span className="result-meta">
              {release.year ?? 'Year unknown'} &middot; {release.country || 'Country unknown'}
              {release.catalogNumber && <> &middot; {release.catalogNumber}</>}
            </span>
            {includeDiscogsSuggestions && release.savedPricing && (
              <span className="result-pricing">{savedPricingLabels[release.savedPricing]}</span>
            )}
          </span>
          <span className="result-chevron" aria-hidden="true" />
        </button>
        {isSelected && <div id={detailsId} className="result-expanded">
          <div className="result-details">
            <div><strong>Catalog Number:</strong> {release.catalogNumber ?? 'Not listed'}</div>
            <div><strong>Release Label:</strong> {release.label ?? 'Unknown'}</div>
            {release.barcode ? <div><strong>Barcode:</strong> {release.barcode}</div> : null}
            <div><strong>Format:</strong> {release.format || 'Unknown'}</div>
            {releaseContext?.genre ? <div><strong>Genre:</strong> {releaseContext.genre}</div> : null}
            {releaseContext?.style ? <div><strong>Style:</strong> {releaseContext.style}</div> : null}
          </div>
          {releaseCatalogInfoStatus ? <p className="hint">{releaseCatalogInfoStatus}</p> : null}
          {includeDiscogsSuggestions && (
            <div className="price-suggestions" aria-live="polite">
              <strong>Discogs suggested selling prices</strong>
              {discogsSuggestions?.length === 0 && !pricing?.alternatives.length && (
                <button type="button" disabled={pricing?.status === 'Fetching value estimates of possible matches...'} onClick={findSimilar}>
                  Find similar pressings with prices
                </button>
              )}
              {pricing?.status && <p>{pricing.status}</p>}
              <PriceOptions options={pricing?.alternatives ?? []} selectedId={pricing?.sourceId}
                onUse={chooseSource} onSwitch={option => {
                  setExpandedId(option.id);
                  switchPressing(option);
                }} />
              {discogsSuggestionsStatus && <div>{discogsSuggestionsStatus}</div>}
              {!pricing?.sourceId && discogsSuggestions && <PriceList suggestions={discogsSuggestions} />}
            </div>
          )}
          <div className="release-context-card" aria-live="polite">{releaseContextStatus ? <p>{releaseContextStatus}</p> : null}{releaseContext && releaseContext.descriptionSource !== 'artist' ? <div><strong>{releaseContext.descriptionSource === 'release' ? 'Release Notes' : releaseContext.descriptionSource === 'album' ? 'Album Notes' : 'Discogs Information'}</strong><p>{releaseContext.description ? formatDiscogsText(releaseContext.description) : 'Discogs does not provide release or album notes for this selection.'}</p></div> : null}</div>
          <button type="button" className="edit-add-button" onClick={onEditAndAdd}>Edit &amp; Add</button>
        </div>}
      </article>;
    })}
  </div>;
}
