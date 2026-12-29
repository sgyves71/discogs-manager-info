import type { RefObject } from 'react';

type SearchField = 'artist' | 'albumTitle' | 'catalogNumber' | 'barcode';

type SearchScanControlsProps = {
  artist: string;
  albumTitle: string;
  catalogNumber: string;
  barcode: string;
  loading: boolean;
  scannerOpen: boolean;
  scannerCaptured: boolean;
  scannerStatus: string;
  scannerVideoRef: RefObject<HTMLVideoElement>;
  onFieldChange: (field: SearchField, value: string) => void;
  onSearch: () => void;
  onClear: () => void;
  onOpenScanner: () => void;
  onCloseScanner: () => void;
};

export function SearchScanControls({
  artist, albumTitle, catalogNumber, barcode, loading,
  scannerOpen, scannerCaptured, scannerStatus, scannerVideoRef, onFieldChange, onSearch, onClear,
  onOpenScanner, onCloseScanner,
}: SearchScanControlsProps) {
  const hasSearchCriteria = Boolean(artist.trim() || albumTitle.trim() || catalogNumber.trim() || barcode.trim());
  return <>
    <section className="scanner-section">
      <h3>Barcode scanner</h3>
      <p className="hint">Use your phone camera to fill the barcode search field automatically.</p>
      <button type="button" onClick={onOpenScanner}>Scan Barcode</button>
      {scannerOpen && <div className="scanner-dialog" role="dialog" aria-modal="true" aria-label="Barcode scanner">
      <button type="button" className="dialog-close-button scanner-close" aria-label="Close barcode scanner" title="Close" onClick={onCloseScanner}>×</button>
      <div className="scanner-viewfinder" data-captured={scannerCaptured}>
        <video ref={scannerVideoRef} className="scanner-video" muted playsInline />
        <div className="scanner-frame" aria-hidden="true"><span /></div>
      </div>
      <p role="status">{scannerStatus}</p>
      </div>}
    </section>
    <div className="search-section-divider" />
    <label>Search Discogs</label>
    <form className="search-form" onSubmit={(event) => { event.preventDefault(); onSearch(); }}>
      <div className="search-input-grid">
        <input value={artist} onChange={(event) => onFieldChange('artist', event.target.value)} placeholder="Artist" />
        <input value={albumTitle} onChange={(event) => onFieldChange('albumTitle', event.target.value)} placeholder="Album Title" />
        <input value={catalogNumber} onChange={(event) => onFieldChange('catalogNumber', event.target.value)} placeholder="Catalog Number" aria-label="Catalog Number" />
        <input value={barcode} onChange={(event) => onFieldChange('barcode', event.target.value)} placeholder="Barcode" />
      </div>
      <div className="search-actions">
        <button type="submit" disabled={loading || !hasSearchCriteria}>{loading ? 'Searching...' : 'Look Up'}</button>
        <button type="button" className="secondary-button" onClick={onClear} disabled={loading}>Clear</button>
      </div>
    </form>
  </>;
}
