import { DiscogsConnection } from './components/shared/DiscogsConnection';
import { useEffect, useRef, useState } from 'react';
import { ArtistSummaryDialog } from './features/catalog/components/ArtistSummaryDialog';
import { CatalogDetailDialog } from './features/catalog/components/CatalogDetailDialog';
import { CatalogPage } from './features/catalog/components/CatalogPage';
import { CatalogStatisticsPage } from './features/catalog/components/CatalogStatisticsPage';
import { PersonalAlbumMappingDialog } from './features/catalog/components/PersonalAlbumMappingDialog';
import { PersonalMatchNotFoundDialog } from './features/catalog/components/PersonalMatchNotFoundDialog';
import { MusicLibraryPage } from './features/library/components/MusicLibraryPage';
import { SearchPage } from './features/search/components/SearchPage';
import { LocalAudioPlayer } from './components/shared/LocalAudioPlayer';
import { ModalDialog } from './components/shared/ModalDialog';
import { useCatalogController } from './features/catalog/controllers/useCatalogController';
import { useMusicLibraryController } from './features/library/controllers/useMusicLibraryController';
import { useDiscogsSearchController } from './features/search/controllers/useDiscogsSearchController';
import { useCatalogDetailController } from './features/catalog/controllers/useCatalogDetailController';
import { useBarcodeScanner } from './features/search/controllers/useBarcodeScanner';
import { usePlaybackController } from './features/library/controllers/usePlaybackController';
import { useCatalogEditorController } from './features/catalog/controllers/useCatalogEditorController';
import { useCatalogContextController } from './features/catalog/controllers/useCatalogContextController';
import { MEDIA_CONDITIONS, formatDiscogsMarketPrice, youtubeSearchUrl } from './utils/catalog';
import type { DiscogsResult } from './types';

export function DiscogsManagerApplication() {
  const [activePage, setActivePage] = useState<'search' | 'catalog' | 'library' | 'statistics'>('search');
  const [connection, setConnection] = useState<{ configured: boolean; editable: boolean }>();
  const [showConnection, setShowConnection] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/discogs/status', { signal: controller.signal }).then(async response => {
      if (!response.ok) return;
      const state = await response.json();
      if (!controller.signal.aborted) {
        setConnection(state);
        setShowConnection(!state.configured && state.editable);
      }
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  function requireDiscogs(action: () => void) {
    if (connection?.configured === false) setShowConnection(true);
    else action();
  }

  const libraryController = useMusicLibraryController(activePage);
  const catalog = useCatalogController(activePage, libraryController.scanning, libraryController.library?.lastScannedAt);
  const {
    items, setItems, search: collectionSearch, setSearch: setCollectionSearch,
    style: collectionStyle, setStyle: setCollectionStyle, styleOptions: collectionStyleOptions,
    sort: collectionSort, setSort: setCollectionSort, setPage: setCollectionPage,
    total: collectionTotal, setTotal: setCollectionTotal, loading: collectionLoading,
    status: collectionStatus,
    statistics: catalogStatistics, statisticsStatus: catalogStatisticsStatus,
    loadInFlightRef: collectionLoadInFlightRef, hasMoreItems: hasMoreCollectionItems,
  } = catalog;
  const search = useDiscogsSearchController(() => {
    if (connection?.editable) {
      setConnection({ configured: false, editable: true });
      setShowConnection(true);
    }
  });
  const {
    setBarcode: setSearchBarcode,
    setHasSearched, setCurrentPage, status,
    catalogInfoStatus: releaseCatalogInfoStatus,
    searchDiscogs, clear: clearSearchState, selectRelease,
  } = search;
  const { open: scannerOpen, captured: scannerCaptured, setOpen: setScannerOpen, status: scannerStatus, setStatus: setScannerStatus, videoRef: scannerVideoRef } = useBarcodeScanner((barcode) => {
    setSearchBarcode(barcode); setHasSearched(false); setCurrentPage(1); void searchDiscogs(barcode);
  });
  const detail = useCatalogDetailController();
  const {
    viewedEntry, setViewedEntry,
    localAudioPlayer, setLocalAudioPlayer, setPersonalMusicStatus,
    albumPlaybackNotFound, setAlbumPlaybackNotFound,
    personalTrackNotFoundPrompt, setPersonalTrackNotFoundPrompt,
    personalArtistFolders, personalBrowsableAlbumFolders,
    showPersonalFolderMapping, setShowPersonalFolderMapping,
    selectedPersonalArtistFolderPath, selectedPersonalAlbumFolderPath,
    personalAlbumValidation, personalAlbumMappingStatus,
  } = detail;
  const {
    library: musicLibrary, libraryPath: musicLibraryPath,
    setLibraryPath: setMusicLibraryPath, libraryStatus: musicLibraryStatus,
    savingLibrary: savingMusicLibrary,
    discogsCollectionSync,
    discogsCollectionSyncStatus,
    saveLibrary: saveMusicLibrary, scanLibrary: scanMusicLibrary,
    startDiscogsCollectionSync,
  } = libraryController;
  const playback = usePlaybackController(detail, { setItems });
  const { loadDetailImages, openTracklist, openTrackOnYouTube, findYouTubeMatches, chooseYouTubeMatch, findPersonalCopy, playLocalCopy, playAlbum, playNextLocalCopy, playPreviousLocalCopy, savePersonalAlbumFolder, beginManualPersonalAlbumMatch, browsePersonalAlbumFolders, validatePersonalAlbumFolder } = playback;
  const context = useCatalogContextController(search, detail);
  const editor = useCatalogEditorController({ catalog, detail, search, suggestions: context.discogsSearchSuggestions, pricingSourceId: context.pricingSourceId });
  const { title,setTitle,artist,setArtist,notes,setNotes,mediaCondition,setMediaCondition,estimatedValue,setEstimatedValueOverride,entryBeingCorrected,catalogSaveAction,catalogSaveError,setCatalogSaveError,handleSave,beginMatchCorrection,cancelMatchCorrection,openEbaySearch,removeCatalogEntry,beginCatalogDetailsEdit,saveCatalogDetails } = editor;
  const { discogsSearchSuggestions,discogsSearchSuggestionsStatus,releaseContext,setReleaseContext,releaseContextStatus,setReleaseContextStatus } = context;
  const [expandedArtistSummary, setExpandedArtistSummary] = useState<string | null>(null);
  const addCardRef = useRef<HTMLDivElement>(null);
  const selectedReleasePanelRef = useRef<HTMLElement>(null);

  function openSelectedReleaseEditor() {
    selectedReleasePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const handleSearch = () => requireDiscogs(() => void searchDiscogs());

  function clearSearch() {
    clearSearchState();
    setReleaseContext(null);
    setReleaseContextStatus('');
  }

  async function selectSearchResult(release: DiscogsResult) {
    setExpandedArtistSummary(null);
    await selectRelease(release);
  }

  const uiLockMessage = catalogSaveAction;
  const uiLockDetail = uiLockMessage
    ? 'Please wait while the update completes.'
    : '';

  return (
    <div className={`app-layout${localAudioPlayer ? ' has-local-audio-player' : ''}`} aria-busy={Boolean(uiLockMessage)} onKeyDownCapture={(event) => {
      if (uiLockMessage) { event.preventDefault(); event.stopPropagation(); }
    }}>
      {uiLockMessage ? <div className="catalog-save-overlay" role="status" aria-live="assertive"><div><strong>{uiLockMessage}</strong><span>{uiLockDetail}</span></div></div> : null}
      <aside className="app-nav" aria-label="Application navigation">
        <div className="app-brand">
          <img src="/disckeeper-wordmark.png" alt="DiscKeeper" width="170" height="57" />
          <small>Powered by Discogs data</small>
        </div>
        <div className="app-nav-links">
        <button type="button" className={activePage === 'search' ? 'active' : ''} onClick={() => setActivePage('search')}>Search &amp; Scan</button>
        <button type="button" className={activePage === 'catalog' ? 'active' : ''} onClick={() => setActivePage('catalog')}>Catalog</button>
        <button type="button" className={activePage === 'statistics' ? 'active' : ''} onClick={() => setActivePage('statistics')}>Catalog Statistics</button>
        <button type="button" className={activePage === 'library' ? 'active' : ''} onClick={() => setActivePage('library')}>Music Library</button>
        </div>
      </aside>
      {showConnection && <DiscogsConnection connected={Boolean(connection?.configured)}
        onBrowse={() => { setShowConnection(false); if (!connection?.configured) setActivePage('catalog'); }}
        onConnected={() => { setConnection({ configured: true, editable: true }); setShowConnection(false); }} />}
      <main className={`app-shell${activePage === 'catalog' ? ' catalog-shell' : ''}`}>
      {connection?.editable && <div className="discogs-connection">
        {!connection.configured && <span>Discogs disconnected</span>}
        <button className="secondary-button" onClick={() => setShowConnection(true)}>
          {connection.configured ? 'Discogs settings' : 'Connect Discogs'}
        </button>
      </div>}
      {activePage === 'statistics' && <CatalogStatisticsPage
        statistics={catalogStatistics}
        status={catalogStatisticsStatus}
        formatPrice={formatDiscogsMarketPrice}
        onSelectStyle={(style) => {
          collectionLoadInFlightRef.current = false;
          setCollectionStyle(style);
          setCollectionPage(1);
          setItems([]);
          setCollectionTotal(0);
          setActivePage('catalog');
        }}
      />}
      {activePage === 'library' && <MusicLibraryPage
        library={musicLibrary}
        libraryPath={musicLibraryPath}
        libraryStatus={musicLibraryStatus}
        savingLibrary={savingMusicLibrary}
        discogsCollectionSync={discogsCollectionSync}
        discogsCollectionSyncStatus={discogsCollectionSyncStatus}
        onLibraryPathChange={setMusicLibraryPath}
        onSaveLibrary={() => void saveMusicLibrary()}
        onScanLibrary={() => void scanMusicLibrary()}
        onSyncDiscogsCollection={() => void startDiscogsCollectionSync()}
      />}
      {(activePage === 'search' || entryBeingCorrected) ? <SearchPage
        controller={search}
        correction={entryBeingCorrected}
        workspaceRef={addCardRef}
        details={{
          releaseContext, releaseContextStatus, catalogInfoStatus: releaseCatalogInfoStatus,
          pricing: context.pricing,
          suggestions: discogsSearchSuggestions,
          suggestionsStatus: discogsSearchSuggestionsStatus,
        }}
        scanner={{
          open: scannerOpen, captured: scannerCaptured, status: scannerStatus, videoRef: scannerVideoRef,
          openScanner: () => requireDiscogs(() => { setScannerStatus('Opening camera...'); setScannerOpen(true); }),
          closeScanner: () => setScannerOpen(false),
        }}
        editor={{
          panelRef: selectedReleasePanelRef, title, artist, notes, mediaCondition,
          estimatedValue, status, saving: Boolean(catalogSaveAction),
          setTitle, setArtist, setNotes, setMediaCondition,
          setEstimatedValue: setEstimatedValueOverride,
          save: handleSave, cancelCorrection: cancelMatchCorrection,
        }}
        mediaConditions={MEDIA_CONDITIONS}
        actions={{
          search: () => void handleSearch(), clear: clearSearch,
          select: (release) => void selectSearchResult(release), editAndAdd: openSelectedReleaseEditor,
        }}
      /> : null}

      {activePage === 'catalog' && (
        <>
      <CatalogPage
        items={items}
        search={collectionSearch}
        style={collectionStyle}
        styleOptions={collectionStyleOptions}
        total={collectionTotal}
        isLoading={collectionLoading}
        hasMoreItems={hasMoreCollectionItems}
        status={collectionStatus}
        sort={collectionSort}
        selectedEntryId={viewedEntry?.id}
        localScan={libraryController.localScan}
        onScanLocalStorage={scanMusicLibrary}
        showPlaybackLinkStatus={Boolean(
          libraryController.library?.lastScannedAt
          && !libraryController.scanning,
        )}
        onSearchChange={(value) => { collectionLoadInFlightRef.current = false; setCollectionSearch(value); setCollectionPage(1); setItems([]); setCollectionTotal(0); }}
        onStyleChange={(value) => { collectionLoadInFlightRef.current = false; setCollectionStyle(value); setCollectionPage(1); setItems([]); setCollectionTotal(0); }}
        onSortChange={(value) => { collectionLoadInFlightRef.current = false; setCollectionSort(value); setCollectionPage(1); setItems([]); setCollectionTotal(0); }}
        onOpenDetail={setViewedEntry}
        onChangeAssociation={beginMatchCorrection}
        onSearchEbay={(item) => { void openEbaySearch(item); }}
        onRemove={(item) => { void removeCatalogEntry(item); }}
        onLoadMore={() => {
          if (!collectionLoading && hasMoreCollectionItems && !collectionLoadInFlightRef.current) {
            collectionLoadInFlightRef.current = true;
            setCollectionPage((current) => current + 1);
          }
        }}
      >
        {viewedEntry && !entryBeingCorrected ? <CatalogDetailDialog
          entry={viewedEntry}
          controller={detail}
          mediaConditions={MEDIA_CONDITIONS}
          saving={Boolean(catalogSaveAction)}
          actions={{
            requireDiscogs,
            close: () => setViewedEntry(null),
            searchEbay: (entry) => void openEbaySearch(entry),
            loadImages: () => requireDiscogs(() => void loadDetailImages()),
            openTracklist: () => requireDiscogs(() => void openTracklist()),
            playAlbum: () => void playAlbum(),
            beginDetailsEdit: beginCatalogDetailsEdit,
            correctMatch: (entry, option) => {
              if (connection?.configured === false) { setShowConnection(true); return; }
              beginMatchCorrection(entry);
              if (option) {
                context.switchPressing(option);
                search.setResults([option.release]);
                search.setCountryFilter('');
                search.setHasSearched(true);
                void selectSearchResult(option.release);
              }
            },
            remove: (entry) => void removeCatalogEntry(entry),
            saveDetails: saveCatalogDetails,
            expandSummary: setExpandedArtistSummary,
            chooseYouTubeMatch: (track, video) => void chooseYouTubeMatch(track, video),
            playSavedMatch: () => setLocalAudioPlayer(null),
            findPersonalCopy: (track) => void findPersonalCopy(track),
            playPersonalCopy: playLocalCopy,
            findYouTubeMatches: (track) => void findYouTubeMatches(track),
            searchYouTube: openTrackOnYouTube,
          }}
        /> : null}
      </CatalogPage>
      {expandedArtistSummary ? <ArtistSummaryDialog summary={expandedArtistSummary} onClose={() => setExpandedArtistSummary(null)} /> : null}
      {personalTrackNotFoundPrompt ? (
        <PersonalMatchNotFoundDialog
          title={personalTrackNotFoundPrompt.title}
          status={detail.personalMusicStatus}
          onManualMatch={beginManualPersonalAlbumMatch}
          onFindYouTubeMatches={() => {
            setPersonalTrackNotFoundPrompt(null);
            void findYouTubeMatches(personalTrackNotFoundPrompt);
          }}
          onSearchYouTube={() => openTrackOnYouTube(personalTrackNotFoundPrompt)}
          onClose={() => setPersonalTrackNotFoundPrompt(null)}
        />
      ) : null}
      {showPersonalFolderMapping ? <PersonalAlbumMappingDialog
        validation={personalAlbumValidation}
        artistFolders={personalArtistFolders}
        albumFolders={personalBrowsableAlbumFolders}
        artistPath={selectedPersonalArtistFolderPath}
        albumPath={selectedPersonalAlbumFolderPath}
        status={personalAlbumMappingStatus}
        onArtistChange={(path) => void browsePersonalAlbumFolders(path)}
        onAlbumChange={(path) => void validatePersonalAlbumFolder(path)}
        onSave={() => void savePersonalAlbumFolder(selectedPersonalAlbumFolderPath)}
        onClose={() => setShowPersonalFolderMapping(false)}
      /> : null}
        </>
      )}
      {catalogSaveError ? <ModalDialog label="Catalog save error" className="artist-summary-dialog catalog-save-error-dialog" onClose={() => setCatalogSaveError(null)}><div className="artist-summary-dialog-header"><h2>Cannot Save Catalog Entry</h2></div><p>{catalogSaveError}</p><div className="form-actions"><button type="button" autoFocus onClick={() => setCatalogSaveError(null)}>OK</button></div></ModalDialog> : null}
      {albumPlaybackNotFound && viewedEntry ? (
        <ModalDialog label="Local album playback unavailable" onClose={() => setAlbumPlaybackNotFound(false)}>
          <div className="artist-summary-dialog-header"><h2>Local playback unavailable</h2></div>
          <p>Could not play this album from your music library.</p>
          <div className="form-actions">
            <a href={youtubeSearchUrl(viewedEntry.artist, viewedEntry.title)} target="_blank" rel="noopener noreferrer">Search YouTube</a>
            <button type="button" autoFocus onClick={() => setAlbumPlaybackNotFound(false)}>Close</button>
          </div>
        </ModalDialog>
      ) : null}
      </main>
      {localAudioPlayer ? <LocalAudioPlayer {...localAudioPlayer} onEnded={() => void playNextLocalCopy()} onPrevious={() => void playPreviousLocalCopy()} onNext={() => void playNextLocalCopy()} onClose={() => setLocalAudioPlayer(null)} onError={setPersonalMusicStatus} /> : null}
    </div>
  );
}

