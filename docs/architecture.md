# DiscKeeper architecture

## Where to start in the code

| Area | Entry point |
| --- | --- |
| Frontend composition | [DiscogsManagerApplication.tsx](../frontend/src/DiscogsManagerApplication.tsx) wires the feature screens and their controllers. |
| Search, catalog, and library | [Frontend architecture](../frontend/src/ARCHITECTURE.md) maps the feature folders and their components, controllers, and API calls. |
| Backend startup and wiring | [backend/src/index.ts](../backend/src/index.ts) loads and validates configuration, constructs dependencies, mounts routers, and starts Express. |
| Catalog requests | [catalog-router.ts](../backend/src/routes/catalog-router.ts) owns listing, cover retrieval, adding, editing, and removing catalog entries. |
| Library and integration requests | [Music Library router](../backend/src/routes/music-library-router.ts), [release integrations router](../backend/src/routes/release-integrations-router.ts), and [Discogs sync router](../backend/src/routes/discogs-sync-router.ts) own those HTTP entry points. |
| Tests | Backend unit tests mirror source areas under `backend/tests/`. Playwright lives under `e2e/tests/` and Stage guard tests under `scripts/tests/`. |

`npm run test:unit` checks and runs the backend test sources without building `backend/dist`. The deployment entry point remains `backend/dist/index.js`. Use a clean build directory for release artifacts so older output cannot be mistaken for current files.

The startup code supplies either the live or synthetic Discogs collection client to the sync service. Both clients use the same sync workflow and database status handling. The synthetic client returns a fixture username and synthetic collection instance IDs.

## Design conventions

- **Single responsibility.** Routers parse requests and translate outcomes into HTTP responses. Services own workflows and their state. `MusicLibraryScanService` owns indexing, catalog matching, and progress. It reserves one scan slot before asynchronous validation and releases it after validation fails or the job finishes. Matching scores remain in plain functions.
- **Open/closed and substitution.** Use a shared contract when behavior needs an alternate implementation. A synthetic Discogs client follows the same contract as the live client so both can drive the same sync service.
- **Interface segregation.** Give a consumer only the operations it needs. The scan service takes a narrow subset of the Prisma client.
- **Dependency inversion.** Pass services their collaborators explicitly. Introduce an application-owned contract where it enables a real substitution, as with Discogs sync. Keep direct Prisma queries where the persistence behavior is straightforward.

`PersonalTrackMatchService` owns release track sync, single-track and album lookup, and album folder assignment and validation. Track sync and single-track lookup share candidate selection and scoring. The routes parse requests and translate outcomes into HTTP responses.

Changing the configured music library root shares the scan reservation within one backend process. The root update and removal of the previous index commit in a single transaction.

Prefer classes for workflows that own state and coordinate dependencies. Prefer plain functions for transformations and scoring. When moving behavior, preserve the HTTP and persistence contracts and verify them through the existing entry points.

## Production and Stage topology

This diagram describes the application on `main`. The [public showcase](https://sgyves71.github.io/discogs-manager-info/) is a static GitHub Pages site. The home installation has its own release schedule.

```mermaid
flowchart LR
    subgraph Production
        PBrowser["Browser on home network"] -->|HTTPS| IIS["IIS serves the React build"]
        IIS -->|"/api proxy · port 3100"| PAPI["Express · Windows service"]
        PAPI --> PPrisma["Prisma"]
        PPrisma --> PDB[("Personal SQLite · dev.db")]
        PAPI --> External["Discogs, MusicBrainz, YouTube"]
        PAPI --> Media["Personal music library"]
        PBrowser -->|Watch link| YouTube["YouTube in a new tab"]
        PDB -->|SQLite online backup| Snapshot[("Verified local snapshot")]
    end

    subgraph Stage["Mock Stage in Docker or local development"]
        Tester["Reviewer or Playwright"] -->|Loopback 5174| Vite["Vite serves the React app"]
        Vite -->|"/api proxy · loopback 3101"| SAPI["Express · Stage mode"]
        Tester -.->|Direct API checks| SAPI
        SAPI --> SPrisma["Prisma"]
        SPrisma --> SDB[("Synthetic SQLite · stage.db")]
        SAPI --> Fixtures["Discogs and MusicBrainz fixtures"]
        SAPI --> Library["Synthetic library index"]
        Tester -.->|Playback tests| MockYT["Playwright intercepts YouTube requests"]
    end
```

In production, IIS serves the built React app and proxies API traffic to Express. The backend requires explicit production mode and uses the personal SQLite database. The [IIS runbook](local-iis-deployment.md) covers deployment and verified local backups.

Mock Stage uses Discogs and MusicBrainz fixtures and a simulated Discogs collection. Both Stage modes clear production credentials. The optional live-read launcher uses a separate token for Discogs search, release details and price suggestions. The [Stage runbook](../e2e/README.md) explains how to run the offline suite.

## Pricing a pressing

When a collector expands a search result, the app requests release metadata, context and prices independently. The [search controller](../frontend/src/features/search/controllers/useDiscogsSearchController.ts) merges results by release ID. A metadata response can update the label and barcode without clearing the displayed prices or issuing another lookup. [The browser test](../e2e/tests/stage-discogs-mock.spec.ts) holds back the metadata until pricing is visible.

Discogs Seller Settings are required for suggested selling prices. During capture, the first result without suggestions offers a one-time check of the remaining pressings. The collector can decline and continue manually. The [pricing controller](../frontend/src/features/search/controllers/useSearchPricing.ts) checks one release at a time and shows VG values or confirmed misses on collapsed cards. A failed request can be retried. The collector decides which pressing to save.

In catalog details, **Check prices for this release** tries the saved pressing first. If it has no suggestions, the [matching service](../backend/src/pressing-prices.ts) checks up to four candidates from the first page of CD versions for the same master. Candidates must share the disc count, a catalog number and either a barcode or a matrix marking. It ranks matches by matrix, barcode, country and year.

The collector can keep the selected pressing and use another release's prices, or review that release as a replacement. The server verifies the selected quote against its 30-minute cache and saves up to eight grades in DiscogsPriceSuggestion. Missing grades stay null. The sourceDiscogsId identifies a borrowed price. A blank estimate stays null. [Catalog details](../frontend/src/features/catalog/components/CatalogPricing.tsx) can resolve missing prices later without changing a manual estimate.

The suggested-price sort and totals use USD suggestions for the recorded media condition. Statistics report the collector?s estimates separately. Search eBay opens a separate tab from the catalog using the catalog number or artist and album. The app no longer refreshes sales history or requests eBay prices while browsing.

## Editing an entry or correcting its pressing

A local catalog ID identifies the collector?s record. A Discogs release ID identifies the pressing. The [catalog editor](../frontend/src/features/catalog/controllers/useCatalogEditorController.ts) sends different requests depending on what changes.

- **Edit Release Data** sends `PATCH /api/cds/:id/details` to update the existing entry. The form sends an estimate only when the collector changes it. The Discogs association stays in place.
- **Change Discogs Release** opens a [dialog over the catalog](../frontend/src/features/search/components/SearchPage.tsx). It starts a lookup from the saved barcode, or uses artist and title with a CD filter when the barcode is blank. The collector can filter by country, inspect a pressing and cancel without saving. Choosing **Use this release** sends `PATCH /api/cds/:id`.

The [catalog router](../backend/src/routes/catalog-router.ts) checks for a duplicate release before updating the local row. The editor carries forward the collector?s notes, condition and manual estimate. When the release ID changes, the transaction clears local and YouTube track matches, resets Discogs sync to `NOT_SYNCED` and clears the old cover and context. The server then attempts to load the replacement?s cover and context. The [correction tests](../e2e/tests/stage-reviewer-pressings.spec.ts) reopen the album after a reload to verify the saved change.

## How a track gets its Play button

1. **Index the files.** A full [library scan](../backend/src/services/music-library-scan-service.ts) reads audio tags and updates the index. A newly ripped CD needs this step once.
2. **Open the album.** The [playback controller](../frontend/src/features/library/controllers/usePlaybackController.ts) sends one local-match request for the album's playable tracks. The [match service](../backend/src/services/personal-track-match-service.ts) ranks indexed candidates and checks file availability. An unavailable file is omitted from the result without deleting its mapping.
3. **Choose a source.** The [tracklist](../frontend/src/features/catalog/components/TracklistDialog.tsx) gives local audio priority. Without a local file, a saved video gets **Play on YouTube**. With neither, **Find Local** leads to a search. If the file disappears after the check, the player offers the saved link or a search.
4. **Remember the choice.** The [YouTube track-match router](../backend/src/routes/youtube-track-matches-router.ts) saves one video per catalog entry and track key through `PUT /api/cds/:id/youtube-track-matches`. In the [playback tests](../e2e/tests/stage-playback-fallback.spec.ts), Playwright supplies search results and intercepts the watch URL. Express and SQLite handle the save and reload.

## Stage checks before tests run

```mermaid
flowchart TD
    Reset["Reset and seed while Stage is stopped"] --> Path["Check canonical Stage DB path and sidecars"]
    Path --> Seed["Apply schema and seed synthetic records"]
    Seed --> Launch["Launch Stage backend"] --> Env["Load dotenv and validate effective mode, DB, host and port"]
    Env --> Alias["Validate Stage database path and sidecars"]
    Alias --> Prisma["Construct Prisma with the resolved Stage path"]
    Prisma --> Identity["Stage identity reports seeded fixture and runtime instance"]
    Identity --> Direct["Probe direct API"]
    Identity --> Proxy["Probe through the Vite proxy"]
    Direct --> Compare{"Expected fixture and same runtime instance?"}
    Proxy --> Compare
    Compare -->|Yes| Run["Run Playwright"]
    Compare -->|No| Abort["Abort before tests"]
```

An unsafe database path or effective configuration stops startup before Prisma construction. Reset and seed check the path before opening or deleting SQLite files. Playwright uses the fixture and runtime identity together to check that the browser and API tests reach the same Stage application.

## CI evidence

The [Docker workflow](../.github/workflows/docker-stage.yml) runs backend and Stage safety checks, the offline Playwright suite and both demos. Each demo starts with a fresh database. The [Windows workflow](../.github/workflows/ci.yml) uses a separate job for each demo. Live Discogs checks run separately.

The [summary script](../scripts/ci-summary.mjs) groups results by priority and suite. Each job uploads a searchable `test-inventory.html` with links to the tests. A missing suite is flagged when a job stops early. The [Stage runbook](../e2e/README.md) covers local reproduction.

## Demo 1 request and data flow

```mermaid
sequenceDiagram
    actor Reviewer
    participant UI as React in browser
    participant API as Express Stage API
    participant Fixture as Discogs fixture
    participant DB as Stage SQLite via Prisma

    Reviewer->>UI: Look up and select release 900101
    UI->>API: Search and request release details
    API->>Fixture: Resolve release and catalog metadata
    Fixture-->>API: Original CD and catalog number
    API-->>UI: Display selectable result

    Reviewer->>UI: Edit & Add, then Add to Catalog
    UI->>API: POST /api/cds
    API->>DB: Find existing row by Discogs release ID
    DB-->>API: No existing row
    API->>DB: Insert catalog entry
    API-->>UI: 201 Created

    Reviewer->>UI: Edit title, notes and estimate in Edit Release Data
    UI->>API: PATCH /api/cds/:id/details
    API->>DB: Update the same local entry
    API-->>UI: 200 with edited details

    Reviewer->>UI: Add the original release again
    UI->>API: POST /api/cds with release 900101
    API->>DB: Find existing row by Discogs release ID
    DB-->>API: Return the edited row
    API-->>UI: 409 Conflict with duplicate message
    UI-->>Reviewer: Show the error and OK button

    Note over API,DB: The test reads the catalog again and checks for one edited row.
```

The Discogs release ID identifies the pressing. The local entry ID identifies the row being edited. The demonstrated duplicate check is sequential. The schema currently has no unique constraint on Discogs release ID. See the [Demo 1 verification record](demo-one.md).
