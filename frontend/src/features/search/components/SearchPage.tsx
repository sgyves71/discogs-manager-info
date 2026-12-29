import { ModalDialog } from '../../../components/shared/ModalDialog';
import { useEffect, useRef } from 'react';
import type { FormEventHandler, RefObject } from 'react';
import type { DiscogsSearchController } from '../controllers/useDiscogsSearchController';
import type { DiscogsSuggestions, DiscogsReleaseContext } from '../../catalog/controllers/useCatalogDetailController';
import type { CdEntry, DiscogsResult } from '../../../types';
import { formatDiscogsText } from '../../../utils/catalog';
import { SearchResultsList } from './SearchResultsList';
import { SearchScanControls } from './SearchScanControls';
import { SelectedReleaseEditor } from './SelectedReleaseEditor';

type Details = Pick<ReturnType<typeof import('../../catalog/controllers/useCatalogContextController').useCatalogContextController>, 'pricing'> & { releaseContext: DiscogsReleaseContext | null; releaseContextStatus: string; catalogInfoStatus: string; suggestions: DiscogsSuggestions | null; suggestionsStatus: string;  };
type Scanner = { open: boolean; captured: boolean; status: string; videoRef: RefObject<HTMLVideoElement>; openScanner: () => void; closeScanner: () => void };
type Editor = { panelRef: RefObject<HTMLElement>; title: string; artist: string; notes: string; mediaCondition: string; estimatedValue: string; status: string; saving: boolean; setTitle: (value: string) => void; setArtist: (value: string) => void; setNotes: (value: string) => void; setMediaCondition: (value: string) => void; setEstimatedValue: (value: string) => void; save: FormEventHandler; cancelCorrection: () => void };
type Actions = { search: () => void; clear: () => void; select: (release: DiscogsResult) => void; editAndAdd: () => void;   };
type Props = { controller: DiscogsSearchController; correction: CdEntry | null; workspaceRef: RefObject<HTMLDivElement>; details: Details; scanner: Scanner; editor: Editor; mediaConditions: string[]; actions: Actions };

export function SearchPage({ controller: s, correction, workspaceRef, details, scanner, editor, mediaConditions, actions }: Props) {
  const showAll = details.pricing.completed;
  const initialLookup = useRef(false);
  useEffect(() => {
    if (!correction || initialLookup.current) return;
    initialLookup.current = true;
    if (!s.results.length) void s.searchDiscogs(undefined, !s.barcode);
  }, [correction, s.searchDiscogs, s.barcode, s.results.length]);
  const { setCountryFilter, setCurrentPage } = s;
  useEffect(() => {
    if (showAll) {
      setCountryFilter('');
      setCurrentPage(1);
    }
  }, [showAll, setCountryFilter, setCurrentPage]);

  const changeField = (field: 'artist' | 'albumTitle' | 'catalogNumber' | 'barcode', value: string) => {
    if (field === 'artist') s.setArtist(value);
    if (field === 'albumTitle') s.setAlbumTitle(value);
    if (field === 'catalogNumber') s.setCatalogNumber(value);
    if (field === 'barcode') s.setBarcode(value);
    s.setHasSearched(false); s.setCurrentPage(1);
  };
  const results = <>
    {correction && <p className="hint">
      <strong>{correction.artist} &mdash; {correction.title}</strong><br />
      Current release #{correction.discogsId ?? 'unknown'}. Choose a different pressing to update this album.
      Your notes and condition stay with it. Changing the release clears saved track matches.
      {correction.estimatedValueIsManual && ' Your manual estimate will be kept.'}
    </p>}
    {!correction && <SearchScanControls artist={s.artist} albumTitle={s.albumTitle} catalogNumber={s.catalogNumber} barcode={s.barcode} loading={s.loading} scannerOpen={scanner.open} scannerCaptured={scanner.captured} scannerStatus={scanner.status} scannerVideoRef={scanner.videoRef} onFieldChange={changeField} onSearch={actions.search} onClear={actions.clear} onOpenScanner={scanner.openScanner} onCloseScanner={scanner.closeScanner} />}
    <p className="hint">{s.summary}</p>
    {correction && !s.results.length && <>
      <p role="status">{s.status}</p>
      {!s.loading && <button type="button" onClick={() => void s.searchDiscogs(undefined, !s.barcode)}>
        Retry lookup
      </button>}
    </>}
    {s.results.length ? <>
      <div className="result-filter"><label>Country<select aria-label="Filter search results by country" value={s.countryFilter} disabled={s.availableCountries.length < 2} onChange={(event) => { s.setCountryFilter(event.target.value); s.setCurrentPage(1); }}><option value="">All countries</option>{s.availableCountries.map((country) => <option key={country} value={country}>{country}</option>)}</select></label></div>
      <SearchResultsList currentReleaseId={correction?.discogsId} correcting={Boolean(correction)} pricing={details.pricing} releases={showAll && !s.countryFilter ? s.results : s.visibleResults} selectedRelease={s.selectedRelease} coverImages={s.coverImages} releaseContext={details.releaseContext} releaseContextStatus={details.releaseContextStatus} releaseCatalogInfoStatus={details.catalogInfoStatus} discogsSuggestions={details.suggestions} discogsSuggestionsStatus={details.suggestionsStatus} onSelect={(release) => actions.select(release as DiscogsResult)} onEditAndAdd={actions.editAndAdd} onApply={editor.save} saving={editor.saving} formatDiscogsText={formatDiscogsText} />
    </> : null}
    {s.totalPages > 1 && (!showAll || s.countryFilter) ? <nav className="pagination" aria-label="Discogs search result pages"><button type="button" onClick={() => s.setCurrentPage((page) => page - 1)} disabled={s.currentPage === 1}>Previous</button><span>Page {s.currentPage} of {s.totalPages}</span><button type="button" onClick={() => s.setCurrentPage((page) => page + 1)} disabled={s.currentPage === s.totalPages}>Next</button></nav> : null}
  </>;
  const editorPanel = <SelectedReleaseEditor suggestions={details.suggestions} panelRef={editor.panelRef} release={s.selectedRelease} context={details.releaseContext} title={editor.title} artist={editor.artist} notes={editor.notes} mediaCondition={editor.mediaCondition} estimatedValue={editor.estimatedValue} mediaConditions={mediaConditions} status={editor.status} saving={editor.saving} onTitleChange={editor.setTitle} onArtistChange={editor.setArtist} onNotesChange={editor.setNotes} onMediaConditionChange={editor.setMediaCondition} onEstimatedValueChange={editor.setEstimatedValue} onSave={editor.save} />;
  if (correction) return <ModalDialog label="Change Discogs Release" className="artist-summary-dialog correction-dialog"
    onClose={editor.cancelCorrection}>
    <div className="artist-summary-dialog-header"><h2>Change Discogs Release</h2></div>
    <div ref={workspaceRef}>{results}</div>
    <button type="button" className="secondary-button" onClick={editor.cancelCorrection}>Cancel</button>
  </ModalDialog>;
  return <>
    <h1>Search &amp; Scan</h1>
    <p>Look up a CD, scan its barcode, select the version you own, and add it to your catalog.</p>
    <div className="search-workspace" ref={workspaceRef}>
      <section className="card search-panel">
        <h2>Add a CD</h2>
        {results}
      </section>
      {(s.results.length > 0 || s.selectedRelease) && editorPanel}
    </div>
  </>;
}
