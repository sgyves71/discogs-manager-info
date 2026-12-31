import { jsonRequest } from '../../../api/http';

export const musicLibraryApi = {
  get: () => fetch('/api/music-library'),
  browse: (path: string, signal: AbortSignal) => fetch('/api/music-library/browse?' + new URLSearchParams({ path }), { signal }),
  getCollectionSync: () => fetch('/api/discogs/collection-sync'),
  setRoot: (rootPath: string) => fetch('/api/music-library', jsonRequest('PUT', { rootPath })),
  startScan: () => fetch('/api/music-library/scan', { method: 'POST' }),
  startCollectionSync: () => fetch('/api/discogs/collection-sync', { method: 'POST' }),
};
