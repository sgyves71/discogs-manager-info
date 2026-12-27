import { useCallback, useEffect, type Dispatch, type SetStateAction } from 'react';
import type { CatalogDetailController } from '../../catalog/controllers/useCatalogDetailController';
import type { CdEntry, DiscogsReleaseTrack, PersonalTrackMatch } from '../../../types';
import { trackKey } from '../../../utils/catalog';
import { personalMusicApi } from '../api/personal-music-api';
import { useReleaseMediaController } from '../../catalog/controllers/useReleaseMediaController';

type Dependencies = { setItems: Dispatch<SetStateAction<CdEntry[]>>; setCollectionStatus: (value: string) => void };

async function requestPersonalLocationSync(entryId: number, tracks: DiscogsReleaseTrack[], availableOnly = false) {
  const playableTracks = tracks.filter((track) => !track.isComposite);
  if (!playableTracks.length) throw new Error('This release does not have a playable tracklist.');
  const descriptors = playableTracks.map((track, index) => ({
    trackKey: trackKey(track), title: track.title, sequenceNumber: index + 1,
  }));
  return personalMusicApi.syncMatches(entryId, descriptors, availableOnly);
}

export function usePlaybackController(detail: CatalogDetailController, dependencies: Dependencies) {
  const { setItems, setCollectionStatus } = dependencies;
  const {
    viewedEntry, setViewedEntry, detailTracks, setPersonalTrackMatches, setPersonalMusicStatus,
    localAudioPlayer, setLocalAudioPlayer, showTracklist, setPersonalLocationSyncing, setPersonalAlbumMappingStatus,
    setAlbumPlaybackNotFound,
    personalTrackNotFoundPrompt, setPersonalTrackNotFoundPrompt, setShowPersonalFolderMapping,
    setSelectedPersonalArtistFolderPath, setSelectedPersonalAlbumFolderPath, setPersonalAlbumValidation,
    setPersonalArtistFolders, setPersonalBrowsableAlbumFolders,
  } = detail;
  const releaseMedia = useReleaseMediaController(detail, setCollectionStatus);
  const { loadReleaseTracks } = releaseMedia;

  const markLocalTracksFound = useCallback((entryId: number) => {
    setItems(current => current.map(item => item.id === entryId && !item.hasLocalTrackMatches
      ? { ...item, hasLocalTrackMatches: true }
      : item));
  }, [setItems]);

  async function findPersonalCopy(track: DiscogsReleaseTrack) {
    if (!viewedEntry) return;
    setPersonalMusicStatus(`Looking for “${track.title}” in your personal music library...`);
    try {
      const playableTracks = detailTracks.filter((candidate) => !candidate.isComposite);
      const sequenceNumber = playableTracks.findIndex((candidate) => trackKey(candidate) === trackKey(track)) + 1;
      const params = new URLSearchParams({ cdEntryId: String(viewedEntry.id), trackKey: trackKey(track), trackTitle: track.title, availableOnly: 'true' });
      if (sequenceNumber > 0) params.set('sequenceNumber', String(sequenceNumber));
      const data = await personalMusicApi.findTrack(params);
      if (data.status === 'matched' && data.match) {
        markLocalTracksFound(viewedEntry.id);
        setShowPersonalFolderMapping(false);
        setPersonalTrackMatches((current) => [...current.filter((match) => match.trackKey !== data.match!.trackKey), data.match!]);
        playLocalCopy(data.match);
        setPersonalMusicStatus(`Found your local copy of “${track.title}”.`);
        return;
      }
      if (data.status === 'unindexed') {
        setPersonalMusicStatus('Your music library has not been scanned yet. Open Music Library in the left navigation and choose Scan library.');
      } else {
        setPersonalMusicStatus(`No tagged local copy of “${track.title}” was found.`);
      }
      setPersonalTrackNotFoundPrompt(track);
    } catch (error) {
      setPersonalMusicStatus(error instanceof Error ? error.message : 'Unable to search the personal music library.');
      setPersonalTrackNotFoundPrompt(track);
    }
  }

  function playLocalCopy(match: PersonalTrackMatch) {
    if (!viewedEntry) return;
    const saved = detail.savedYouTubeMatches.find(video => video.trackKey === match.trackKey);
    setLocalAudioPlayer({ savedVideoId: saved?.videoId, trackId: match.libraryTrack.id, catalogEntryId: viewedEntry.id, title: match.libraryTrack.title, subtitle: `${match.libraryTrack.artist} — ${match.libraryTrack.album}` });
  }

  async function playAlbum() {
    if (!viewedEntry) return;
    setAlbumPlaybackNotFound(false);
    setPersonalMusicStatus('Finding the first available local track...');
    try {
      const data = await personalMusicApi.loadMatches(viewedEntry.id);
      let matches = data.matches ?? [];
      if (!matches.length) {
        setPersonalLocationSyncing(true);
        setPersonalMusicStatus('Syncing this album with the playback collection...');
        const sync = await requestPersonalLocationSync(viewedEntry.id, await loadReleaseTracks());
        matches = sync.matches ?? [];
      }
      setPersonalTrackMatches(matches);
      const firstMatch = [...matches].sort((left, right) =>
        (left.libraryTrack.discNumber ?? 1) - (right.libraryTrack.discNumber ?? 1)
        || (left.libraryTrack.trackNumber ?? Number.MAX_SAFE_INTEGER) - (right.libraryTrack.trackNumber ?? Number.MAX_SAFE_INTEGER)
        || left.libraryTrack.id - right.libraryTrack.id)[0];
      if (firstMatch) {
        markLocalTracksFound(viewedEntry.id);
        playLocalCopy(firstMatch);
        setPersonalMusicStatus(`Playing “${firstMatch.libraryTrack.title}” from the beginning of the album.`);
        return;
      }
      setPersonalMusicStatus('Album not found in playback collection.');
      setAlbumPlaybackNotFound(true);
    } catch (error) {
      setPersonalMusicStatus(error instanceof Error ? error.message : 'Unable to start album playback.');
      setAlbumPlaybackNotFound(true);
    } finally {
      setPersonalLocationSyncing(false);
    }
  }

  async function playNextLocalCopy() {
    const currentPlayer = localAudioPlayer;
    if (!currentPlayer) return;
    try {
      const query = new URLSearchParams({ cdEntryId: String(currentPlayer.catalogEntryId), trackId: String(currentPlayer.trackId) });
      const data = await personalMusicApi.adjacentTrack('next', query);
      if (data.next) {
        setLocalAudioPlayer(data.next);
        return;
      }
      setPersonalMusicStatus('Reached the end of the available personal music playback queue.');
    } catch (error) {
      setPersonalMusicStatus(error instanceof Error ? error.message : 'Unable to find the next local track.');
    }
  }

  async function playPreviousLocalCopy() {
    const currentPlayer = localAudioPlayer;
    if (!currentPlayer) return;
    try {
      const query = new URLSearchParams({ cdEntryId: String(currentPlayer.catalogEntryId), trackId: String(currentPlayer.trackId) });
      const data = await personalMusicApi.adjacentTrack('previous', query);
      if (data.previous) {
        setLocalAudioPlayer(data.previous);
        return;
      }
      setPersonalMusicStatus('Reached the beginning of the available personal music playback queue.');
    } catch (error) {
      setPersonalMusicStatus(error instanceof Error ? error.message : 'Unable to find the previous local track.');
    }
  }

  const entryId = viewedEntry?.id;
  useEffect(() => {
    if (!showTracklist || !entryId || !detailTracks.some(track => !track.isComposite)) return;
    let cancelled = false;
    setPersonalLocationSyncing(true);
    setPersonalTrackMatches([]);
    setPersonalMusicStatus('');
    void requestPersonalLocationSync(entryId, detailTracks, true)
      .then(data => {
        if (cancelled) return;
        const matches = data.matches ?? [];
        setPersonalTrackMatches(matches);
        if (matches.length) markLocalTracksFound(entryId);
      })
      .catch(() => {
        if (!cancelled) setPersonalMusicStatus('Unable to check local copies. Saved YouTube links are still available.');
      })
      .finally(() => {
        if (!cancelled) setPersonalLocationSyncing(false);
      });
    return () => { cancelled = true; };
  }, [showTracklist, entryId, detailTracks, setPersonalLocationSyncing, setPersonalTrackMatches, setPersonalMusicStatus, markLocalTracksFound]);

  async function savePersonalAlbumFolder(folderPath: string | null) {
    if (!viewedEntry) return;
    setPersonalAlbumMappingStatus(folderPath ? 'Saving personal album folder...' : 'Clearing personal album folder...');
    try {
      const updated = await personalMusicApi.saveAlbumFolder(viewedEntry.id, folderPath);
      setViewedEntry(updated);
      setItems((current) => current.map((item) => item.id === updated.id ? { ...item, personalAlbumFolderPath: updated.personalAlbumFolderPath, personalAlbumFolderMappedAt: updated.personalAlbumFolderMappedAt } : item));
      if (updated.personalAlbumFolderPath) {
        setPersonalMusicStatus('Personal album folder saved. Try the track again.');
        setPersonalArtistFolders(null);
        setPersonalBrowsableAlbumFolders(null);
        setShowPersonalFolderMapping(false);
      } else {
        setPersonalAlbumMappingStatus('Personal album folder mapping cleared.');
      }
    } catch (error) {
      setPersonalAlbumMappingStatus(error instanceof Error ? error.message : 'Unable to save the personal album folder.');
    }
  }

  function beginManualPersonalAlbumMatch() {
    if (!personalTrackNotFoundPrompt) return;
    setPersonalTrackNotFoundPrompt(null);
    setShowPersonalFolderMapping(true);
    setSelectedPersonalArtistFolderPath('');
    setSelectedPersonalAlbumFolderPath('');
    setPersonalAlbumValidation('idle');
    void browsePersonalArtistFolders();
  }

  async function browsePersonalArtistFolders() {
    setPersonalAlbumMappingStatus('Loading indexed artist folders...');
    setPersonalBrowsableAlbumFolders(null);
    try {
      const data = await personalMusicApi.artistFolders();
      setPersonalArtistFolders(data.folders ?? []);
      setPersonalAlbumMappingStatus('Choose the base artist folder, then choose the album folder.');
    } catch (error) {
      setPersonalAlbumMappingStatus(error instanceof Error ? error.message : 'Unable to load indexed artist folders.');
    }
  }

  async function browsePersonalAlbumFolders(artistFolderPath: string) {
    setPersonalAlbumMappingStatus('Loading indexed album folders...');
    setSelectedPersonalArtistFolderPath(artistFolderPath);
    setSelectedPersonalAlbumFolderPath('');
    setPersonalAlbumValidation('idle');
    try {
      const data = await personalMusicApi.albumFolders(artistFolderPath);
      setPersonalBrowsableAlbumFolders(data.folders ?? []);
      setPersonalAlbumMappingStatus('Choose the album folder that contains this release.');
    } catch (error) {
      setPersonalAlbumMappingStatus(error instanceof Error ? error.message : 'Unable to load indexed album folders.');
    }
  }

  async function validatePersonalAlbumFolder(folderPath: string) {
    if (!viewedEntry || !folderPath) return;
    setSelectedPersonalAlbumFolderPath(folderPath);
    setPersonalAlbumValidation('checking');
    setPersonalAlbumMappingStatus('Checking every indexed track against the Discogs release...');
    try {
      const data = await personalMusicApi.validateAlbumFolder(viewedEntry.id, folderPath);
      if (data.valid) {
        setPersonalAlbumValidation('valid');
        setPersonalAlbumMappingStatus('All tracks matched one-to-one. You can save this folder.');
      } else {
        setPersonalAlbumValidation('invalid');
        setPersonalAlbumMappingStatus('Cannot make one-to-one track associations for this folder.');
      }
    } catch (error) {
      setPersonalAlbumValidation('invalid');
      setPersonalAlbumMappingStatus(error instanceof Error ? error.message : 'Unable to validate the album folder.');
    }
  }


  return {
    ...releaseMedia, findPersonalCopy, playLocalCopy, playAlbum, playNextLocalCopy,
    playPreviousLocalCopy,
    savePersonalAlbumFolder, beginManualPersonalAlbumMatch, browsePersonalArtistFolders,
    browsePersonalAlbumFolders, validatePersonalAlbumFolder,
  };
}
