import { formatDiscogsMarketPrice } from '../../../utils/catalog';
import { PriceList } from '../../catalog/components/PriceOptions';
import { useEffect, useState } from 'react';

import type { DiscogsResult as SearchRelease } from '../../../types';

type ReleaseContext = { description: string | null; descriptionSource: 'release' | 'album' | 'artist' | null; genre: string | null; style: string | null };
import type { DiscogsSuggestions } from '../../catalog/controllers/useCatalogDetailController';

type SearchResultsListProps = Pick<ReturnType<typeof import('../../catalog/controllers/useCatalogContextController').useCatalogContextController>, 'pricing'> & {
  releases: SearchRelease[];
  selectedRelease: SearchRelease | null;
  coverImages: Record<number, string | null>;
  releaseContext: ReleaseContext | null;
  releaseContextStatus: string;
  releaseCatalogInfoStatus: string;
  discogsSuggestions: DiscogsSuggestions | null;
  discogsSuggestionsStatus: string;
  onSelect: (release: SearchRelease) => void;
  onEditAndAdd: () => void;
  onApply: import('react').FormEventHandler;
  correcting: boolean;
  currentReleaseId?: number | null;
  saving: boolean;
  formatDiscogsText: (text: string) => string;
};

export function SearchResultsList({
  pricing, releases, selectedRelease, coverImages, releaseContext, releaseContextStatus, releaseCatalogInfoStatus,
  discogsSuggestions, discogsSuggestionsStatus,
  onSelect, onEditAndAdd, formatDiscogsText, currentReleaseId, correcting, onApply, saving,
}: SearchResultsListProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  useEffect(() => {
    if (pricing.completed) setExpandedId(null);
  }, [pricing.completed]);

  const album = releases[0];
  const sharedAlbum = releases.length > 1 && releases.every(release =>
    release.artist === album.artist && release.title === album.title);
  return <div className="results-list">
    {sharedAlbum && <header className="result-album">
      <h2>{album.title}</h2>
      <span>{album.artist}</span>
    </header>}
    {pricing.progress && <p role="status">
      {pricing.progress}
      {pricing.scanning && <button type="button" onClick={pricing.stop}>Stop checking</button>}
    </p>}
    {releases.map((release) => {
      const vg = pricing.vgPrices.get(release.id);
      const isSelected = selectedRelease?.id === release.id && expandedId === release.id;
      const coverArt = release.coverImage || coverImages[release.id] || release.thumb;
      const detailsId = `release-details-${release.id}`;
      return <article key={release.id} className={`result-card${isSelected ? ' selected' : ''}`}>
        <button type="button" className="result-summary" aria-expanded={isSelected}
          aria-controls={isSelected ? detailsId : undefined}
          disabled={pricing.scanning}
          onClick={() => {
            setExpandedId(isSelected ? null : release.id);
            if (!isSelected) onSelect(release);
          }}>
          {coverArt ? <img className="cover-thumbnail" src={coverArt} alt="" /> : <span className="cover-placeholder" aria-hidden="true">No cover</span>}
          <span className="result-content">
            {!sharedAlbum && <span className="result-artist">{release.artist || 'Unknown artist'}</span>}
            <strong className="result-title">{sharedAlbum ? release.format : release.title || 'Untitled release'}</strong>
            {correcting && release.id === currentReleaseId && <span className="result-pricing">Current release</span>}
            <span className="result-meta">
              {release.year ?? 'Year unknown'} &middot; {release.country || 'Country unknown'}
              {release.catalogNumber && <> &middot; {release.catalogNumber}</>}
            </span>
            {!isSelected && vg && (
              <span className="result-pricing result-vg">VG Value: {formatDiscogsMarketPrice(vg.value, vg.currency)}</span>
            )}
            {!isSelected && pricing.misses.has(release.id) && (
              <span className="result-pricing">No pricing suggestions</span>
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
          <div className="price-suggestions" aria-live="polite">
              <strong>Discogs suggested selling prices</strong>
              {discogsSuggestionsStatus && <div>{discogsSuggestionsStatus}</div>}
              {pricing.failed && <button type="button" onClick={pricing.retry}>Retry</button>}
              {pricing.offer && <>
                <p>Check {pricing.remaining} remaining {pricing.remaining === 1 ? "pressing" : "pressings"}? Discogs limits request speed. This may take about {pricing.remaining * 2} seconds or longer.</p>
                <button type="button" onClick={pricing.scan}>Check remaining pressings</button>
                <button type="button" className="secondary-button" onClick={pricing.dismiss}>Choose manually</button>
              </>}
              {discogsSuggestions && <PriceList suggestions={discogsSuggestions} />}
            </div>
          <div className="release-context-card" aria-live="polite">{releaseContextStatus ? <p>{releaseContextStatus}</p> : null}{releaseContext && releaseContext.descriptionSource !== 'artist' ? <div><strong>{releaseContext.descriptionSource === 'release' ? 'Release Notes' : releaseContext.descriptionSource === 'album' ? 'Album Notes' : 'Discogs Information'}</strong><p>{releaseContext.description ? formatDiscogsText(releaseContext.description) : 'Discogs does not provide release or album notes for this selection.'}</p></div> : null}</div>
          {correcting ? (
            <form onSubmit={onApply}>
              <button type="submit" className="edit-add-button" disabled={saving || release.id === currentReleaseId}>
                {release.id === currentReleaseId ? 'Current release' : 'Use this release'}
              </button>
            </form>
          ) : <button type="button" className="edit-add-button" onClick={onEditAndAdd}>Edit &amp; Add</button>}
        </div>}
      </article>;
    })}
  </div>;
}
