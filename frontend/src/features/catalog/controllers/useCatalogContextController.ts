import { catalogContextApi } from '../api/catalog-context-api';
import { useEffect, useRef, useState } from 'react';
import type { CatalogDetailController, DiscogsSuggestions, DiscogsReleaseContext, MusicBrainzCatalogContext } from './useCatalogDetailController';
import type { DiscogsSearchController } from '../../search/controllers/useDiscogsSearchController';
import type { DiscogsResult, SavedYouTubeTrackMatch } from '../../../types';
import { catalogCoverUrl } from '../../../utils/catalog';

export type Alternative = { release: DiscogsResult; id: number; country?: string; year?: number; evidence: string[]; suggestions: DiscogsSuggestions };
type SimilarPrices = { id: number; alternatives: Alternative[]; status: string; sourceId?: number };

type ContextDetail = Pick<CatalogDetailController,
    | 'viewedEntry'
    | 'setDetailCoverImage'
    | 'setDetailContext'
    | 'setDetailMusicBrainzContext'
    | 'setDetailStatus'
    | 'setEditingEstimatedValue'
    | 'setEstimatedValueInput'
    | 'setEstimatedValueStatus'
    | 'setEditingCatalogDetails'
    | 'setCatalogDetailsForm'
    | 'setCatalogDetailsStatus'
    | 'setDetailImages'
    | 'setDetailImagesStatus'
    | 'setShowDetailImages'
    | 'setDetailTracks'
    | 'setDetailTracksStatus'
    | 'setShowTracklist'
    | 'setDetailActionMenuOpen'
    | 'setYouTubeStatus'
    | 'setYouTubeCandidates'
    | 'setSavedYouTubeMatches'
    | 'setPersonalTrackMatches'
    | 'setPersonalMusicStatus'
    | 'setPersonalArtistFolders'
    | 'setPersonalBrowsableAlbumFolders'
    | 'setShowPersonalFolderMapping'
    | 'setPersonalTrackNotFoundPrompt'
    | 'setSelectedPersonalArtistFolderPath'
    | 'setSelectedPersonalAlbumFolderPath'
    | 'setPersonalAlbumValidation'
    | 'setPersonalAlbumMappingStatus'
    | 'setAlbumPlaybackNotFound'
  >;

export function useCatalogContextController(
  search: Pick<DiscogsSearchController, 'selectedRelease' | 'detailsCache'>,
  detail: ContextDetail,
) {
  const { selectedRelease, detailsCache: searchReleaseDetailsCache } = search;
  const {
    viewedEntry, setDetailCoverImage, setDetailContext, setDetailMusicBrainzContext,
    setDetailStatus, setEditingEstimatedValue, setEstimatedValueInput, setEstimatedValueStatus,
    setEditingCatalogDetails, setCatalogDetailsForm, setCatalogDetailsStatus, setDetailImages,
    setDetailImagesStatus, setShowDetailImages, setDetailTracks, setDetailTracksStatus, setShowTracklist,
    setDetailActionMenuOpen, setYouTubeStatus, setYouTubeCandidates, setSavedYouTubeMatches,
    setPersonalTrackMatches, setPersonalMusicStatus, setPersonalArtistFolders,
    setPersonalBrowsableAlbumFolders, setShowPersonalFolderMapping, setPersonalTrackNotFoundPrompt,
    setSelectedPersonalArtistFolderPath, setSelectedPersonalAlbumFolderPath, setPersonalAlbumValidation,
    setPersonalAlbumMappingStatus, setAlbumPlaybackNotFound,
  } = detail;
  // The catalog list may still hold an older snapshot after a background refresh.
  const recentContexts = useRef(new Map<number, { context: DiscogsReleaseContext; checkedAt: number }>());
  const [similar, setSimilar] = useState<SimilarPrices | null>(null);
  const [discogsSearchSuggestions, setDiscogsSearchSuggestions] = useState<DiscogsSuggestions | null>(null);
  const [discogsSearchSuggestionsStatus, setDiscogsSearchSuggestionsStatus] = useState('');
  const [includeDiscogsSuggestions, setIncludeDiscogsSuggestions] = useState(true);
  const [releaseContext, setReleaseContext] = useState<DiscogsReleaseContext | null>(null);
  const [releaseContextStatus, setReleaseContextStatus] = useState('');

  useEffect(() => {
    if (!selectedRelease) {
      setReleaseContext(null);
      setReleaseContextStatus('');
      return;
    }

    const cached = searchReleaseDetailsCache.current.get(selectedRelease.id)?.context;
    if (cached) {
      setReleaseContext(cached);
      setReleaseContextStatus('');
      return;
    }

    let cancelled = false;
    setReleaseContext(null);
    setReleaseContextStatus('Loading Discogs artist and release information...');

    void catalogContextApi.discogs(selectedRelease.id)
      .then(async (response) => {
        const data = await response.json() as DiscogsReleaseContext & { error?: string };
        if (!response.ok) throw new Error(data.error || 'Unable to load Discogs artist and release information.');
        return data;
      })
      .then((context) => {
        if (!cancelled) {
          const existing = searchReleaseDetailsCache.current.get(selectedRelease.id);
          if (existing) existing.context = context;
          else searchReleaseDetailsCache.current.set(selectedRelease.id, { release: selectedRelease, context });
          setReleaseContext(context);
          setReleaseContextStatus('');
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) setReleaseContextStatus(error instanceof Error ? error.message : 'Unable to load Discogs artist and release information.');
      });

    return () => { cancelled = true; };
  }, [selectedRelease?.id]);

  useEffect(() => {
    if (!viewedEntry) {
      setDetailCoverImage(null);
      setDetailContext(null);
      setDetailMusicBrainzContext(null);
      setDetailStatus('');
      setEditingEstimatedValue(false);
      setEstimatedValueInput('');
      setEstimatedValueStatus('');
      setEditingCatalogDetails(false);
      setCatalogDetailsForm(null);
      setCatalogDetailsStatus('');
      setDetailImages([]);
      setDetailImagesStatus('');
      setShowDetailImages(false);
      setDetailTracks([]);
      setDetailTracksStatus('');
      setShowTracklist(false);
      setDetailActionMenuOpen(false);
      setYouTubeStatus('');
      setYouTubeCandidates(null);
      setSavedYouTubeMatches([]);
      setPersonalTrackMatches([]);
      setPersonalMusicStatus('');
      setAlbumPlaybackNotFound(false);
      setPersonalArtistFolders(null);
      setPersonalBrowsableAlbumFolders(null);
      setShowPersonalFolderMapping(false);
      setPersonalTrackNotFoundPrompt(null);
      setSelectedPersonalArtistFolderPath('');
      setSelectedPersonalAlbumFolderPath('');
      setPersonalAlbumValidation('idle');
      setPersonalAlbumMappingStatus('');
      return;
    }

    let cancelled = false;
    setDetailCoverImage(null);
    setDetailContext(null);
    setDetailMusicBrainzContext(null);
    setDetailStatus('');
    setEditingEstimatedValue(false);
    setEstimatedValueInput('');
    setEstimatedValueStatus('');
    setEditingCatalogDetails(false);
    setCatalogDetailsForm(null);
    setCatalogDetailsStatus('');
    setDetailImages([]);
    setDetailImagesStatus('');
    setShowDetailImages(false);
    setDetailTracks([]);
    setDetailTracksStatus('');
    setPersonalArtistFolders(null);
    setPersonalBrowsableAlbumFolders(null);
    setShowPersonalFolderMapping(false);
    setPersonalTrackNotFoundPrompt(null);
    setSelectedPersonalArtistFolderPath('');
    setSelectedPersonalAlbumFolderPath('');
    setPersonalAlbumValidation('idle');
    setPersonalAlbumMappingStatus('');
    setShowTracklist(false);
    setYouTubeStatus('');
    setYouTubeCandidates(null);
    setSavedYouTubeMatches([]);
    setPersonalTrackMatches([]);
    setPersonalMusicStatus('');
    setAlbumPlaybackNotFound(false);

    const lookups: Promise<void>[] = [];
    const savedAt = Date.parse(viewedEntry.discogsContextUpdatedAt ?? '');
    const recent = viewedEntry.discogsId ? recentContexts.current.get(viewedEntry.discogsId) : undefined;
    const useRecent = recent && !(savedAt >= recent.checkedAt);
    const checkedAt = useRecent ? recent.checkedAt : savedAt;
    const age = Date.now() - checkedAt;
    const fresh = age >= 0 && age < 24 * 60 * 60 * 1000;
    if (useRecent) {
      setDetailContext(recent.context);
    } else if (viewedEntry.artistSummary || viewedEntry.discogsNotes) {
      setDetailContext({
        artistProfile: viewedEntry.artistSummary ?? null,
        description: viewedEntry.discogsNotes ?? null,
        descriptionSource: viewedEntry.discogsNotesSource ?? null,
        genre: viewedEntry.genre ?? null,
        style: viewedEntry.style ?? null,
      });
    }
    if (viewedEntry.hasCover) {
      setDetailCoverImage(catalogCoverUrl(viewedEntry));
    }
    if (viewedEntry.discogsId) {
      const releaseId = viewedEntry.discogsId;
      if (!fresh) {
        setDetailStatus('Refreshing Discogs details...');
        lookups.push(
          catalogContextApi.discogs(releaseId, viewedEntry.id)
            .then(async response => {
              if (!response.ok) throw new Error('Discogs context unavailable');
              const data = await response.json() as DiscogsReleaseContext & { checkedAt: string };
              const timestamp = Date.parse(data.checkedAt);
              if (Number.isFinite(timestamp)) recentContexts.current.set(releaseId, { context: data, checkedAt: timestamp });
              if (!cancelled) setDetailContext(data);
            })
            .catch(() => undefined)
            .finally(() => { if (!cancelled) setDetailStatus(''); }),
        );
      }
      if (!viewedEntry.hasCover) {
        lookups.push(
          catalogContextApi.cover(viewedEntry.discogsId)
            .then((response) => response.json() as Promise<{ coverImage?: string | null }>)
            .then((data) => { if (!cancelled) setDetailCoverImage(data.coverImage ?? null); })
            .catch(() => undefined),
        );
      }
    }
    lookups.push(
      catalogContextApi.musicBrainz(viewedEntry.artist, viewedEntry.title)
        .then((response) => response.ok ? response.json() as Promise<MusicBrainzCatalogContext> : null)
        .then((data) => { if (!cancelled && data) setDetailMusicBrainzContext(data); })
        .catch(() => undefined),
    );

    void Promise.allSettled(lookups);
    return () => { cancelled = true; };
  }, [viewedEntry]);

  useEffect(() => {
    if (!viewedEntry) return;
    let cancelled = false;
    void catalogContextApi.youtubeMatches(viewedEntry.id)
      .then((response) => response.ok ? response.json() as Promise<{ matches?: SavedYouTubeTrackMatch[] }> : { matches: [] })
      .then((data) => { if (!cancelled) setSavedYouTubeMatches(data.matches ?? []); })
      .catch(() => { if (!cancelled) setSavedYouTubeMatches([]); });
    return () => { cancelled = true; };
  }, [viewedEntry]);

  useEffect(() => {
    if (!selectedRelease || !includeDiscogsSuggestions) {
      setDiscogsSearchSuggestions(null);
      setDiscogsSearchSuggestionsStatus('');
      return;
    }

    const cached = searchReleaseDetailsCache.current.get(selectedRelease.id)?.suggestions;
    if (cached) {
      setDiscogsSearchSuggestions(cached.stats);
      setDiscogsSearchSuggestionsStatus(cached.status);
      return;
    }

    let cancelled = false;
    setDiscogsSearchSuggestions(null);
    setDiscogsSearchSuggestionsStatus('Loading Discogs price suggestions...');
    void catalogContextApi.suggestions(selectedRelease.id)
      .then(async (response) => {
        const data = await response.json() as { suggestions: DiscogsSuggestions; pricingSourceId?: number; error?: string };
        if (!response.ok) throw new Error(data.error || 'Unable to load Discogs price suggestions.');
        return data;
      })
      .then(({ suggestions: stats, pricingSourceId }) => {
        if (cancelled) return;
        const suggestionsStatus = stats.length ? '' : 'No pricing data for this release. A nearby pressing may be a better match.';
        const existing = searchReleaseDetailsCache.current.get(selectedRelease.id);
        if (existing) existing.suggestions = { stats, status: suggestionsStatus, pricingSourceId };
        else searchReleaseDetailsCache.current.set(selectedRelease.id, { release: selectedRelease, suggestions: { stats, status: suggestionsStatus, pricingSourceId } });
        setDiscogsSearchSuggestions(stats);
        setDiscogsSearchSuggestionsStatus(suggestionsStatus);
      })
      .catch((error: unknown) => {
        if (!cancelled) setDiscogsSearchSuggestionsStatus(error instanceof Error ? error.message : 'Unable to load Discogs price suggestions.');
      });
    return () => { cancelled = true; };
  }, [includeDiscogsSuggestions, selectedRelease?.id]);


  useEffect(() => setSimilar(null), [selectedRelease?.id, includeDiscogsSuggestions]);
  const current = similar?.id === selectedRelease?.id ? similar : null;
  const pricing = includeDiscogsSuggestions && discogsSearchSuggestions?.length === 0 ? current : null;
  const chosen = pricing?.alternatives.find(a => a.id === pricing.sourceId);
  const direct = selectedRelease && includeDiscogsSuggestions &&
    searchReleaseDetailsCache.current.get(selectedRelease.id)?.suggestions?.stats === discogsSearchSuggestions
    ? discogsSearchSuggestions : null;

  async function findSimilar() {
    if (!selectedRelease || direct?.length !== 0) return;
    const id = selectedRelease.id;
    setSimilar({ id, alternatives: [], status: 'Fetching value estimates of possible matches...' });
    try {
      const response = await catalogContextApi.similarPrices(id);
      const data = await response.json() as { alternatives: Alternative[]; error?: string };
      if (!response.ok) throw new Error(data.error);
      setSimilar(previous => previous?.id === id ? {
        id, alternatives: data.alternatives,
        status: data.alternatives.length ? '' : 'No similar pressings with prices found.',
      } : previous);
    } catch {
      setSimilar(previous => previous?.id === id ? { ...previous, status: 'Could not check similar pressings. Try again.' } : previous);
    }
  }

  function switchPressing(option: Alternative) {
    const { release, suggestions } = option;
    searchReleaseDetailsCache.current.set(release.id, {
      release, suggestions: { stats: suggestions, status: '', pricingSourceId: release.id },
    });
  }

  return {
    pricing, findSimilar, switchPressing,
    chooseSource: (sourceId: number) => setSimilar(previous => previous && { ...previous, sourceId }),
    pricingSourceId: chosen?.id ?? (direct?.length && selectedRelease ? searchReleaseDetailsCache.current.get(selectedRelease.id)?.suggestions?.pricingSourceId : undefined),
    discogsSearchSuggestions: direct?.length ? direct : chosen?.suggestions ?? direct,
    discogsSearchSuggestionsStatus,includeDiscogsSuggestions,setIncludeDiscogsSuggestions,
    releaseContext,setReleaseContext,releaseContextStatus,setReleaseContextStatus,
  };
}
