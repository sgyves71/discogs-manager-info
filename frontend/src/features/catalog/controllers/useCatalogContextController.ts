import { useSearchPricing } from '../../search/controllers/useSearchPricing';
import { catalogContextApi } from '../api/catalog-context-api';
import { useEffect, useState } from 'react';
import type { CatalogDetailController, DiscogsSuggestions, DiscogsReleaseContext, MusicBrainzCatalogContext } from './useCatalogDetailController';
import type { DiscogsSearchController } from '../../search/controllers/useDiscogsSearchController';
import type { DiscogsResult, SavedYouTubeTrackMatch } from '../../../types';
import { catalogCoverUrl } from '../../../utils/catalog';

export type Alternative = { release: DiscogsResult; id: number; country?: string; year?: number; evidence: string[]; suggestions: DiscogsSuggestions };
type ContextDetail = Pick<CatalogDetailController,
    | 'viewedEntry'
    | 'setDetailCoverImage'
    | 'setDetailContext'
    | 'setDetailMusicBrainzContext'
    | 'setDetailStatus'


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
  search: Pick<DiscogsSearchController, 'selectedRelease' | 'detailsCache' | 'results' | 'loading'>,
  detail: ContextDetail,
) {
  const { selectedRelease, detailsCache: searchReleaseDetailsCache } = search;
  const {
    viewedEntry, setDetailCoverImage, setDetailContext, setDetailMusicBrainzContext,
    setDetailStatus,
    setEditingCatalogDetails, setCatalogDetailsForm, setCatalogDetailsStatus, setDetailImages,
    setDetailImagesStatus, setShowDetailImages, setDetailTracks, setDetailTracksStatus, setShowTracklist,
    setDetailActionMenuOpen, setYouTubeStatus, setYouTubeCandidates, setSavedYouTubeMatches,
    setPersonalTrackMatches, setPersonalMusicStatus, setPersonalArtistFolders,
    setPersonalBrowsableAlbumFolders, setShowPersonalFolderMapping, setPersonalTrackNotFoundPrompt,
    setSelectedPersonalArtistFolderPath, setSelectedPersonalAlbumFolderPath, setPersonalAlbumValidation,
    setPersonalAlbumMappingStatus, setAlbumPlaybackNotFound,
  } = detail;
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

    setDetailCoverImage(null);
    setDetailContext(null);
    setDetailMusicBrainzContext(null);
    setDetailStatus('');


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

    if (viewedEntry.artistSummary || viewedEntry.discogsNotes) {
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
    if (viewedEntry.musicBrainzContext) {
      try {
        const saved = JSON.parse(viewedEntry.musicBrainzContext) as MusicBrainzCatalogContext;
        if (saved.artist && !Array.isArray(saved.artist.genres) ||
            saved.releaseGroup && !Array.isArray(saved.releaseGroup.genres)) throw new Error('Invalid snapshot');
        setDetailMusicBrainzContext(saved);
      } catch {
        setDetailStatus('Saved MusicBrainz information is unreadable.');
      }
    }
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

  function switchPressing(option: Alternative) {
    const { release, suggestions } = option;
    searchReleaseDetailsCache.current.set(release.id, {
      release, suggestions: { stats: suggestions, status: '', pricingSourceId: release.id },
    });
  }

  return {
    ...useSearchPricing(search), switchPressing,
    releaseContext,setReleaseContext,releaseContextStatus,setReleaseContextStatus,
  };
}
