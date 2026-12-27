import { musicLibraryApi } from '../api/music-library-api';
import { useEffect, useRef, useState } from 'react';
import type { DiscogsCollectionSync, DiscogsCollectionSyncInfo, MarketStatsBackfill, MusicLibraryInfo } from '../../../types';

type ActivePage = 'search' | 'catalog' | 'library' | 'statistics';
const DEFAULT_LIBRARY_PATH = 'H:\\Music\\Rips';

export function useMusicLibraryController(activePage: ActivePage) {
  const [library, setLibrary] = useState<MusicLibraryInfo | null>(null);
  const [libraryPath, setLibraryPath] = useState(DEFAULT_LIBRARY_PATH);
  const [libraryStatus, setLibraryStatus] = useState('');
  const [startingScan, setStartingScan] = useState(false);
  const [scanError, setScanError] = useState('');
  const libraryRequest = useRef(0);
  const [savingLibrary, setSavingLibrary] = useState(false);
  const [marketStatsBackfill, setMarketStatsBackfill] = useState<MarketStatsBackfill | null>(null);
  const [marketStatsBackfillStatus, setMarketStatsBackfillStatus] = useState('');
  const [discogsCollectionSync, setDiscogsCollectionSync] = useState<DiscogsCollectionSyncInfo | null>(null);
  const [discogsCollectionSyncStatus, setDiscogsCollectionSyncStatus] = useState('');

  useEffect(() => {
    if (activePage !== 'library' && activePage !== 'catalog') return;
    let cancelled = false;
    const loadLibrary = async () => {
      const requestId = ++libraryRequest.current;
      try {
        const response = await musicLibraryApi.get();
        const data = await response.json() as MusicLibraryInfo;
        if (!cancelled && requestId === libraryRequest.current) {
          setLibrary(data);
          setLibraryPath((current) => current === DEFAULT_LIBRARY_PATH && data.rootPath ? data.rootPath : current);
        }
      } catch {
        if (!cancelled) setLibraryStatus('Unable to load the local music-library settings.');
      }
    };
    const loadMarketStatsBackfill = async () => {
      try {
        const response = await musicLibraryApi.getValuationProgress();
        const data = await response.json() as MarketStatsBackfill;
        if (!cancelled) setMarketStatsBackfill(data);
      } catch {
        if (!cancelled) setMarketStatsBackfillStatus('Unable to load valuation-update progress.');
      }
    };
    const loadDiscogsCollectionSync = async () => {
      try {
        const response = await musicLibraryApi.getCollectionSync();
        const data = await response.json() as DiscogsCollectionSyncInfo;
        if (!cancelled) setDiscogsCollectionSync(data);
      } catch {
        if (!cancelled) setDiscogsCollectionSyncStatus('Unable to load Discogs collection-sync status.');
      }
    };
    const loadAll = () => {
      void loadLibrary();
      if (activePage === 'library') { void loadMarketStatsBackfill(); void loadDiscogsCollectionSync(); }
    };
    loadAll();
    const interval = window.setInterval(loadAll, 1500);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [activePage]);

  const saveLibrary = async () => {
    setSavingLibrary(true); setLibraryStatus('Saving music-library folder...');
    try {
      const response = await musicLibraryApi.setRoot(libraryPath);
      const data = await response.json() as { rootPath?: string; error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to save the music-library folder.');
      setLibrary((current) => current ? { ...current, rootPath: data.rootPath ?? null, lastScannedAt: null, trackCount: 0 } : current);
      setLibraryStatus('Music-library folder saved. Scan it to make your tracks available.');
    } catch (error) { setLibraryStatus(error instanceof Error ? error.message : 'Unable to save the music-library folder.'); }
    finally { setSavingLibrary(false); }
  };

  const matching = library?.catalogLocationScan.status === 'scanning';
  const scanning = startingScan || library?.scan.status === 'scanning' || matching;
  let scanStatus = scanError || library?.scan.error || library?.catalogLocationScan.error || '';
  if (library && !library.rootPath) {
    scanStatus = 'Choose a folder in Music Library to scan local storage.';
  } else if (matching && library) {
    const { processed, total } = library.catalogLocationScan;
    scanStatus = `Matching albums: ${processed} of ${total}`;
  } else if (scanning) {
    scanStatus = `Checking local files: ${library?.scan.scannedFiles ?? 0}`;
  } else if (!scanStatus && library?.catalogLocationScan.status === 'complete') {
    const { matched, alreadyMapped, unmatched } = library.catalogLocationScan;
    scanStatus = `Scan complete. ${matched} new album links, ${alreadyMapped} already linked, ${unmatched} unmatched.`;
  }

  const localScan = {
    disabled: !library?.rootPath || scanning,
    label: matching ? 'Matching Catalog...' : scanning ? 'Scanning...' : 'Scan Local Storage',
    status: scanStatus,
  };

  const scanLibrary = async () => {
    if (localScan.disabled) return;
    setStartingScan(true);
    setScanError('');
    setLibraryStatus('Starting music-library scan...');
    try {
      const response = await musicLibraryApi.startScan();
      const data = await response.json() as { scan?: MusicLibraryInfo['scan']; error?: string };
      if (!response.ok || !data.scan) throw new Error(data.error || 'Unable to start the music-library scan.');
      // Ignore any poll that started before the server accepted the scan.
      libraryRequest.current++;
      const scan = data.scan;
      setLibrary(current => current ? { ...current, scan } : current);
      setLibraryStatus('Scanning tagged music files, then matching the complete catalog to your playback collection. You can leave this page while it runs.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to start the music-library scan.';
      setScanError(message);
      setLibraryStatus(message);
    } finally {
      setStartingScan(false);
    }
  };

  const startMarketStatsBackfill = async () => {
    if (!window.confirm('Update valuations visits each cataloged Discogs release page one at a time. It may take around 30 minutes for a full collection, but you can keep using the app while it runs. Start the update now?')) return;
    setMarketStatsBackfillStatus('Starting valuation update...');
    try {
      const response = await musicLibraryApi.startValuation();
      const data = await response.json() as MarketStatsBackfill & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to start the valuation update.');
      setMarketStatsBackfill(data); setMarketStatsBackfillStatus('Valuation update started. You can leave this page while it runs.');
    } catch (error) { setMarketStatsBackfillStatus(error instanceof Error ? error.message : 'Unable to start the valuation update.'); }
  };

  const startDiscogsCollectionSync = async () => {
    if (!discogsCollectionSync) return;
    if (!window.confirm(`Sync your catalog to Discogs? The app will check your Discogs Collection first, then add only missing releases. It will never remove anything from Discogs. Up to ${discogsCollectionSync.pending.toLocaleString()} release${discogsCollectionSync.pending === 1 ? '' : 's'} may be added.`)) return;
    setDiscogsCollectionSyncStatus('Starting Discogs collection sync...');
    try {
      const response = await musicLibraryApi.startCollectionSync();
      const data = await response.json() as DiscogsCollectionSync & { error?: string };
      if (!response.ok) throw new Error(data.error || 'Unable to start the Discogs collection sync.');
      setDiscogsCollectionSync((current) => current ? { ...current, sync: data } : current);
      setDiscogsCollectionSyncStatus('Discogs collection sync started. You can leave this page while it runs.');
    } catch (error) { setDiscogsCollectionSyncStatus(error instanceof Error ? error.message : 'Unable to start the Discogs collection sync.'); }
  };

  return {
    library, setLibrary, libraryPath, setLibraryPath, libraryStatus, setLibraryStatus,
    savingLibrary, setSavingLibrary, marketStatsBackfill, setMarketStatsBackfill,
    marketStatsBackfillStatus, setMarketStatsBackfillStatus, discogsCollectionSync,
    setDiscogsCollectionSync, discogsCollectionSyncStatus, setDiscogsCollectionSyncStatus,
    saveLibrary, scanLibrary, localScan, scanning, startMarketStatsBackfill, startDiscogsCollectionSync,
  };
}
