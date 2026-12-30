import { catalogApi } from '../api/catalog-api';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { CatalogController } from './useCatalogController';
import type { CatalogDetailController, DiscogsSuggestions } from './useCatalogDetailController';
import type { DiscogsSearchController } from '../../search/controllers/useDiscogsSearchController';
import type { CdEntry } from '../../../types';
import { cleanExternalSearchText } from '../../../utils/catalog';

type Dependencies = {
  catalog: Pick<CatalogController,
    | 'setItems'
    | 'setTotal'
    | 'setRefreshToken'
    | 'setStatus'
  >;
  detail: Pick<CatalogDetailController,
    | 'viewedEntry'
    | 'setViewedEntry'
    | 'setEditingCatalogDetails'
    | 'catalogDetailsForm'
    | 'setCatalogDetailsForm'
    | 'setCatalogDetailsStatus'
  >;
  search: Pick<DiscogsSearchController,
    | 'selectedRelease'
    | 'setSelectedRelease'
    | 'setResults'
    | 'setArtist'
    | 'setAlbumTitle'
    | 'setCatalogNumber'
    | 'setBarcode'
    | 'setCatalogInfoStatus'
    | 'setStatus'
    | 'setHasSearched'
    | 'setCurrentPage'
  >;
  pricingSourceId?: number;
  suggestions: DiscogsSuggestions | null;
};

export function useCatalogEditorController({ catalog, detail, search, suggestions, pricingSourceId }: Dependencies) {
  const { setItems, setTotal: setCollectionTotal, setRefreshToken: setCollectionRefresh, setStatus: setCollectionStatus } = catalog;
  const { selectedRelease, setSelectedRelease, setResults, setArtist: setSearchArtist, setAlbumTitle: setSearchAlbumTitle, setCatalogNumber: setSearchCatalogNumber, setBarcode: setSearchBarcode, setCatalogInfoStatus: setReleaseCatalogInfoStatus, setStatus, setHasSearched, setCurrentPage } = search;
  const { viewedEntry, setViewedEntry, setEditingCatalogDetails, catalogDetailsForm, setCatalogDetailsForm, setCatalogDetailsStatus } = detail;
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [notes, setNotes] = useState('');
  const [mediaCondition, setMediaCondition] = useState('Very Good (VG)');
  const [estimatedValueOverride, setEstimatedValueOverride] = useState<string | null>(null);
  const [entryBeingCorrected, setEntryBeingCorrected] = useState<CdEntry | null>(null);
  const [catalogSaveAction, setCatalogSaveAction] = useState<string | null>(null);
  const [catalogSaveError, setCatalogSaveError] = useState<string | null>(null);
  const catalogSaveInFlightRef = useRef(false);

  // A deliberate blank is an override too. Only a different pressing resets it.
  useEffect(() => {
    setEstimatedValueOverride(entryBeingCorrected?.estimatedValueIsManual
      ? String(entryBeingCorrected.estimatedValue ?? '') : null);
  }, [selectedRelease?.id, entryBeingCorrected]);

  const suggested = suggestions?.find(item => item.condition === mediaCondition);
  const estimatedValue = estimatedValueOverride ?? suggested?.value.toFixed(2) ?? '';

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (catalogSaveInFlightRef.current) return;
    if (entryBeingCorrected && selectedRelease?.id === entryBeingCorrected.discogsId) return;
    if (entryBeingCorrected && !selectedRelease) {
      setStatus('Select the correct Discogs release before applying this correction.');
      return;
    }

    const payload = {
      title: selectedRelease?.title || title,
      artist: selectedRelease?.artist || artist,
      year: selectedRelease?.year ?? null,
      country: selectedRelease?.country ?? null,
      label: selectedRelease?.label ?? null,
      format: selectedRelease?.format || null,
      discogsId: selectedRelease?.id ?? null,
      discogsUri: selectedRelease?.uri || null,
      catalogNumber: selectedRelease?.catalogNumber ?? null,
      barcode: selectedRelease?.barcode ?? null,
      mediaCondition: mediaCondition || null,
      pricingSourceId,
      estimatedValueOverride: estimatedValue.trim() ? Number(estimatedValue) : null,
      notes,
    };

    catalogSaveInFlightRef.current = true;
    setCatalogSaveAction('Saving catalog entry…');
    try {
      const res = await catalogApi.save(payload, entryBeingCorrected?.id);

      if (res.ok) {
        const created = await res.json();
        setItems((prev) => entryBeingCorrected
          ? prev.map((item) => item.id === created.id ? created : item)
          : [created, ...prev]);
        setTitle('');
        setArtist('');
        setNotes('');
        setMediaCondition('Very Good (VG)');
        setEstimatedValueOverride(null);
        setSearchArtist('');
        setSearchAlbumTitle('');
        setSearchCatalogNumber('');
        setSearchBarcode('');
        setResults([]);
        setSelectedRelease(null);
        setReleaseCatalogInfoStatus('');
        const wasCorrection = Boolean(entryBeingCorrected);
        if (wasCorrection) setViewedEntry(created);
        setEntryBeingCorrected(null);
        setCollectionRefresh((current) => current + 1);
        setStatus(wasCorrection
          ? (created.estimatedValue != null ? 'Discogs release changed with a refreshed value. Sync personal locations for the new tracklist.' : 'Discogs release changed. Sync personal locations for the new tracklist.')
          : (created.estimatedValue != null ? 'CD saved with a fresh Discogs value.' : 'CD saved locally.'));
      } else {
        const error = await res.json().catch(() => ({ error: 'Unable to save this CD.' }));
        const message = error.error || 'Unable to save this CD.';
        setStatus(message);
        setCatalogSaveError(message);
      }
    } catch {
      const message = 'Unable to save this CD. Please try again.';
      setStatus(message);
      setCatalogSaveError(message);
    } finally {
      catalogSaveInFlightRef.current = false;
      setCatalogSaveAction(null);
    }
  }

  function beginMatchCorrection(item: CdEntry) {
    setViewedEntry(item);
    setEntryBeingCorrected(item);
    setCatalogSaveError(null);
    setTitle(item.title);
    setArtist(item.artist);
    setNotes(item.notes || '');
    setMediaCondition(item.mediaCondition || 'Very Good (VG)');
    setEstimatedValueOverride(null);
    // Discogs can store several barcode descriptions in this field. Only search a single UPC/EAN.
    const storedBarcode = item.barcode?.trim() ?? '';
    const barcode = /^(?:[0-9]{8}|[0-9]{12,13})$/.test(storedBarcode) ? storedBarcode : '';
    setSearchBarcode(barcode);
    setSearchArtist(barcode ? '' : item.artist);
    setSearchAlbumTitle(barcode ? '' : item.title);
    setSearchCatalogNumber('');
    setResults([]);
    setSelectedRelease(null);
    setReleaseCatalogInfoStatus('');
    setHasSearched(false);
    setCurrentPage(1);
    setStatus('');
  }

  function cancelMatchCorrection() {
    setEntryBeingCorrected(null);
    setSelectedRelease(null);
    setReleaseCatalogInfoStatus('');
    setResults([]);
    setSearchArtist('');
    setSearchAlbumTitle('');
    setNotes('');
    setMediaCondition('Very Good (VG)');
    setStatus('');
  }

  function openEbaySearch(item: CdEntry) {
    const searchTerms = item.catalogNumber?.trim() ||
      [cleanExternalSearchText(item.artist), cleanExternalSearchText(item.title), 'CD'].filter(Boolean).join(' ');
    const searchUrl = new URL('https://www.ebay.com/sch/i.html');
    searchUrl.searchParams.set('_nkw', searchTerms);
    searchUrl.searchParams.set('_sacat', '176984');
    window.open(searchUrl.toString(), '_blank', 'noopener,noreferrer');
    setCollectionStatus(item.catalogNumber?.trim()
      ? 'Opened eBay using the catalog number match.'
      : 'Opened eBay using the artist and album fallback match.');
  }

  async function removeCatalogEntry(item: CdEntry) {
    const confirmed = window.confirm(`Remove “${item.artist} — ${item.title}” from your local catalog? This does not remove anything from Discogs.`);
    if (!confirmed) return;

    setCollectionStatus('Removing catalog entry...');
    try {
      const response = await catalogApi.remove(item.id);
      if (!response.ok) {
        const data = await response.json().catch(() => ({ error: 'Unable to remove this catalog entry.' }));
        throw new Error(data.error || 'Unable to remove this catalog entry.');
      }
      if (viewedEntry?.id === item.id) setViewedEntry(null);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setCollectionTotal((current) => Math.max(0, current - 1));
      setCollectionRefresh((current) => current + 1);
      setCollectionStatus('Catalog entry removed.');
    } catch (error) {
      setCollectionStatus(error instanceof Error ? error.message : 'Unable to remove this catalog entry.');
    }
  }

  function beginCatalogDetailsEdit() {
    if (!viewedEntry) return;
    setCatalogDetailsForm({
      title: viewedEntry.title,
      artist: viewedEntry.artist,
      year: viewedEntry.year != null ? String(viewedEntry.year) : '',
      country: viewedEntry.country || '',
      label: viewedEntry.label || '',
      format: viewedEntry.format || '',
      catalogNumber: viewedEntry.catalogNumber || '',
      barcode: viewedEntry.barcode || '',
      mediaCondition: viewedEntry.mediaCondition || '',
      estimatedValue: String(viewedEntry.estimatedValue ?? ''),
      notes: viewedEntry.notes || '',
    });
    setCatalogDetailsStatus('');
    setEditingCatalogDetails(true);
  }

  async function saveCatalogDetails(event: FormEvent) {
    event.preventDefault();
    if (!viewedEntry || !catalogDetailsForm || catalogSaveInFlightRef.current) return;
    const year = catalogDetailsForm.year.trim() ? Number(catalogDetailsForm.year) : null;
    if (year != null && (!Number.isInteger(year) || year < 1000 || year > 9999)) {
      setCatalogDetailsStatus('Enter a valid four-digit year, or leave it blank.');
      return;
    }
    catalogSaveInFlightRef.current = true;
    setCatalogDetailsStatus('Saving catalog details...');
    setCatalogSaveAction('Updating catalog details…');
    try {
      const raw = catalogDetailsForm.estimatedValue.trim();
      const estimate = raw === '' ? null : Number(raw);
      // Only send a changed estimate so ordinary metadata edits preserve its provenance.
      const response = await catalogApi.updateDetails(viewedEntry.id, {
        ...catalogDetailsForm, year,
        estimatedValue: estimate === viewedEntry.estimatedValue ? undefined : estimate,
      });
      const updated = await response.json() as CdEntry & { error?: string };
      if (!response.ok) throw new Error(updated.error || 'Unable to save catalog details.');
      setViewedEntry(updated);
      setItems((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
      setEditingCatalogDetails(false);
      setCatalogDetailsForm(null);
      setCatalogDetailsStatus('Catalog details saved.');
    } catch (error) {
      setCatalogDetailsStatus(error instanceof Error ? error.message : 'Unable to save catalog details.');
    } finally {
      catalogSaveInFlightRef.current = false;
      setCatalogSaveAction(null);
    }
  }


  return {
    title,setTitle,artist,setArtist,notes,setNotes,mediaCondition,setMediaCondition,
    estimatedValue,setEstimatedValueOverride,
    entryBeingCorrected,setEntryBeingCorrected,catalogSaveAction,setCatalogSaveAction,
    catalogSaveError,setCatalogSaveError,catalogSaveInFlightRef,
    handleSave,beginMatchCorrection,cancelMatchCorrection,openEbaySearch,removeCatalogEntry,
    beginCatalogDetailsEdit,saveCatalogDetails,
  };
}
