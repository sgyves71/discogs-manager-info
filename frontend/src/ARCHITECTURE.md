# Frontend Architecture

The frontend uses feature-oriented React components and controller hooks.

## Composition

- `App.tsx` is the React composition root.
- `DiscogsManagerApplication.tsx` composes tabs, controllers, feature views, and the few callbacks that cross feature boundaries.

## Feature views

- `features/search` owns Search & Scan.
- `features/catalog` owns Catalog, statistics, release details, tracklists, and catalog editors.
- `features/library` owns Music Library and playback workflows.
- Each feature keeps its views in `components/`, workflow hooks in `controllers/`, and HTTP calls in `api/`.
- `components/shared` contains presentation primitives used by more than one feature.

Views receive typed state and actions. Controllers coordinate API requests. Browser media elements load their own streams, and the tracklist opens YouTube links directly.

## Controllers

- `useDiscogsSearchController` owns Discogs query state, result pagination, cover loading, search commands, release enrichment, and search caches.
- `useCatalogController` owns catalog pagination, filters, style options, and statistics loading.
- `useCatalogDetailController` owns catalog-detail and playback view state.
- `useCatalogContextController` loads release context from Discogs and MusicBrainz, condition-based pricing, and saved YouTube matches.
- `useCatalogEditorController` owns catalog add, correction, removal, and edit commands.
- `useReleaseMediaController` owns Discogs images and tracklists plus YouTube discovery and selection.
- `usePlaybackController` composes release media with local playback and personal-folder workflows. It checks available local matches when the tracklist opens.
- `useMusicLibraryController` owns library configuration, scanning, polling, and Discogs collection synchronization.
- `useBarcodeScanner` isolates the camera lifecycle.

During capture, `useSearchPricing` checks the selected pressing and can check the remaining results one at a time. Search cards use `PriceList` to show suggestions. In catalog details, `CatalogPricing` loads saved suggestions and offers a fresh lookup. Only catalog details use `PriceOptions` to borrow prices or review a replacement pressing.

The correction dialog reuses the search results and country filter. The editor applies a replacement to the existing entry and returns to its details. See the [catalog request flows](../../docs/architecture.md#editing-an-entry-or-correcting-its-pressing).

Shared domain contracts live in `types.ts`; pure catalog formatting and normalization functions live in `utils/catalog.ts`.
Feature API modules own endpoint paths and request construction. They return typed data where the HTTP response can be handled uniformly. Some workflows still inspect the response to preserve their status-specific messages and fallbacks. The generic JSON transport helper lives in `api/http.ts`.

## Data-safety invariant

Frontend development and automated mutation testing must never target `backend/prisma/dev.db`. Mutation tests use only the disposable `backend/prisma/stage.db` environment.
