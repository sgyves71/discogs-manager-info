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

The diagram describes the application on `main`. The [public showcase](https://sgyves71.github.io/discogs-manager-info/) is a static GitHub Pages site. The home installation has its own release schedule.

**Stage uses a separate SQLite database and synthetic records.** Tests can edit and delete entries without touching the personal collection. Blue identifies the client, teal the application services, purple the data stores and amber the integrations or fixtures.

```mermaid
%%{init: {"theme":"base","darkMode":true,"themeVariables":{"fontFamily":"Arial, sans-serif","fontSize":"17px","textColor":"#FFFFFF","signalColor":"#F3F7FF","signalTextColor":"#FFFFFF","lineColor":"#A9C7E6","primaryTextColor":"#FFFFFF","clusterBkg":"#182635","clusterBorder":"#6385AC","edgeLabelBackground":"#182635","actorBkg":"#124A85","actorBorder":"#4294E5","actorTextColor":"#FFFFFF","actorLineColor":"#9AAFC4","noteBkgColor":"#124A85","noteBorderColor":"#4294E5","noteTextColor":"#FFFFFF"}}}%%
flowchart LR
    subgraph Production["Production · Personal collection"]
        PBrowser["Phone or desktop browser"] -->|HTTPS| IIS["IIS · React app"]
        IIS -->|API · port 3100| PAPI["Express · Windows service"]
        PAPI --> PDB[("Personal SQLite · dev.db")]
        PAPI --> External["Discogs · MusicBrainz · YouTube"]
        PAPI --> Media["Local music files"]
        PDB --> Snapshot[("Verified backup")]
    end

    subgraph Ubuntu["Ubuntu · Docker Compose"]
        UBrowser["Phone or desktop browser"] -->|HTTPS| Caddy["Caddy ? React app"]
        Caddy -->|API ? port 3100| UAPI["Express ? API container"]
        UAPI --> UDB[("Persistent SQLite ? dev.db")]
        UAPI --> UMusic["Optional read-only music folder"]
        UAPI --> UExternal["Discogs ? MusicBrainz ? YouTube"]
    end

    subgraph Stage["Mock Stage · Disposable test data"]
        Tester["Reviewer or Playwright"] -->|Loopback 5174| Vite["Vite · React app"]
        Vite -->|API · loopback 3101| SAPI["Express · Stage mode"]
        Tester -.->|Direct API checks| SAPI
        SAPI --> SDB[("Synthetic SQLite · stage.db")]
        SAPI --> Fixtures["Discogs and MusicBrainz fixtures"]
        SAPI --> Library["Synthetic library index"]
    end

    classDef client fill:#124A85,stroke:#4294E5,color:#FFFFFF,stroke-width:1.5px
    classDef service fill:#005C59,stroke:#26AE9F,color:#FFFFFF,stroke-width:1.5px
    classDef data fill:#523590,stroke:#A588E0,color:#FFFFFF,stroke-width:1.5px
    classDef decision fill:#854500,stroke:#F3A344,color:#FFFFFF,stroke-width:1.5px
    style Production fill:#182635,stroke:#6385AC,color:#FFFFFF
    style Ubuntu fill:#182635,stroke:#6385AC,color:#FFFFFF
    style Stage fill:#182635,stroke:#6385AC,color:#FFFFFF
    class PBrowser,UBrowser,Tester client
    class IIS,PAPI,Caddy,UAPI,Vite,SAPI service
    class PDB,UDB,UMusic,SDB,Snapshot,Media,Library data
    class External,UExternal,Fixtures decision
```

All three environments use Prisma to access SQLite. The browser opens YouTube watch links directly. Playwright intercepts those requests in the playback tests.

In production, IIS serves the built React app and proxies API traffic to Express. The backend requires explicit production mode and uses the personal SQLite database. The [IIS runbook](local-iis-deployment.md) covers deployment and verified local backups.

On Ubuntu, [Docker Compose](../compose.yaml) runs Caddy and Express separately. Caddy serves the built site and proxies API traffic. The [installer](../deploy/ubuntu/README.md) keeps the database on the host and mounts music read-only. The Windows and Ubuntu catalogs are independent.

Opening a saved album uses its stored context. New captures and pressing changes save Discogs and MusicBrainz details. A collector can refresh pricing independently of their manual estimate.

Mock Stage uses Discogs and MusicBrainz fixtures and a simulated Discogs collection. Stage clears production credentials. [Manual Stage](manual-stage.md) keeps a separate catalog for interactive live lookups. The optional live-read launcher uses a separate token for Discogs search, release details and price suggestions. The [Stage runbook](../e2e/README.md) explains how to run the offline suite.

## Pricing a pressing

When a collector expands a search result, the app requests release metadata, context and prices independently. The [search controller](../frontend/src/features/search/controllers/useDiscogsSearchController.ts) merges results by release ID. A metadata response can update the label and barcode without clearing the displayed prices or issuing another lookup. [The browser test](../e2e/tests/stage-discogs-mock.spec.ts) holds back the metadata until pricing is visible.

Discogs Seller Settings are required for suggested selling prices. During capture, the first result without suggestions offers a one-time check of the remaining pressings. The collector can decline and continue manually. The [pricing controller](../frontend/src/features/search/controllers/useSearchPricing.ts) checks one release at a time and shows VG values or confirmed misses on collapsed cards. A failed request can be retried. The collector decides which pressing to save.

In catalog details, **Check prices for this release** tries the saved pressing first. If it has no suggestions, the [matching service](../backend/src/pressing-prices.ts) checks up to four candidates from the first page of CD versions for the same master. Candidates must share the disc count, a catalog number and either a barcode or a matrix marking. It ranks matches by matrix, barcode, country and year.

The collector can keep the selected pressing and use another release's prices, or review that release as a replacement. The server verifies the selected quote against its 30-minute cache and saves up to eight grades in DiscogsPriceSuggestion. Missing grades stay null. The sourceDiscogsId identifies a borrowed price. A blank estimate stays null. [Catalog details](../frontend/src/features/catalog/components/CatalogPricing.tsx) can resolve missing prices later without changing a manual estimate.

The suggested-price sort and totals use USD suggestions for the recorded media condition. Statistics report the collector’s estimates separately. Search eBay opens a separate tab from the catalog using the catalog number or artist and album. The app no longer refreshes sales history or requests eBay prices while browsing.

## Editing an entry or correcting its pressing

A local catalog ID identifies the collector’s record. A Discogs release ID identifies the pressing. The [catalog editor](../frontend/src/features/catalog/controllers/useCatalogEditorController.ts) sends different requests depending on what changes.

- **Edit Release Data** sends `PATCH /api/cds/:id/details` to update the existing entry. The form sends an estimate only when the collector changes it. The Discogs association stays in place.
- **Change Discogs Release** opens a [dialog over the catalog](../frontend/src/features/search/components/SearchPage.tsx). It starts a lookup from the saved barcode, or uses artist and title with a CD filter when the barcode is blank. The collector can filter by country, inspect a pressing and cancel without saving. Choosing **Use this release** sends `PATCH /api/cds/:id`.

The [catalog router](../backend/src/routes/catalog-router.ts) checks for a duplicate release before updating the local row. The editor carries forward the collector’s notes, condition and manual estimate. When the release ID changes, the transaction clears local and YouTube track matches, resets Discogs sync to `NOT_SYNCED` and clears the old cover and context. The server then attempts to load the replacement’s cover and context. The [correction tests](../e2e/tests/stage-reviewer-pressings.spec.ts) reopen the album after a reload to verify the saved change.

## How a track gets its Play button

1. **Index the files.** A full [library scan](../backend/src/services/music-library-scan-service.ts) reads audio tags and updates the index. A newly ripped CD needs this step once.
2. **Open the album.** The [playback controller](../frontend/src/features/library/controllers/usePlaybackController.ts) sends one local-match request for the album's playable tracks. The [match service](../backend/src/services/personal-track-match-service.ts) ranks indexed candidates and checks file availability. An unavailable file is omitted from the result without deleting its mapping.
3. **Choose a source.** The [tracklist](../frontend/src/features/catalog/components/TracklistDialog.tsx) gives local audio priority. Without a local file, a saved video gets **Play on YouTube**. With neither, **Find Local** leads to a search. If the file disappears after the check, the player offers the saved link or a search.
4. **Remember the choice.** The [YouTube track-match router](../backend/src/routes/youtube-track-matches-router.ts) saves one video per catalog entry and track key through `PUT /api/cds/:id/youtube-track-matches`. In the [playback tests](../e2e/tests/stage-playback-fallback.spec.ts), Playwright supplies search results and intercepts the watch URL. Express and SQLite handle the save and reload.

## Stage checks before tests run

**What protects the collection?** Playwright runs only after the API and the browser proxy identify the same synthetic Stage instance. Invalid configuration stops startup earlier.

```mermaid
%%{init: {"theme":"base","darkMode":true,"themeVariables":{"fontFamily":"Arial, sans-serif","fontSize":"17px","textColor":"#FFFFFF","signalColor":"#F3F7FF","signalTextColor":"#FFFFFF","lineColor":"#A9C7E6","primaryTextColor":"#FFFFFF","clusterBkg":"#182635","clusterBorder":"#6385AC","edgeLabelBackground":"#182635","actorBkg":"#124A85","actorBorder":"#4294E5","actorTextColor":"#FFFFFF","actorLineColor":"#9AAFC4","noteBkgColor":"#124A85","noteBorderColor":"#4294E5","noteTextColor":"#FFFFFF"}}}%%
flowchart TB
    Reset["Check the Stage database path and sidecars"] --> Seed["Apply schema and seed synthetic records"]
    Seed --> Launch["Validate mode, database, host and port"]
    Launch --> Alias["Recheck the database path before Prisma starts"]
    Alias --> Identity["Read the fixture and runtime identity"]
    Identity --> Direct["Direct API"]
    Identity --> Proxy["Vite proxy"]
    Direct --> Compare{"Same Stage instance and expected fixture?"}
    Proxy --> Compare
    Compare -->|Yes| Run["Run Playwright"]
    Compare -->|No| Abort["Stop before tests"]

    classDef client fill:#124A85,stroke:#4294E5,color:#FFFFFF,stroke-width:1.5px
    classDef service fill:#005C59,stroke:#26AE9F,color:#FFFFFF,stroke-width:1.5px
    classDef data fill:#523590,stroke:#A588E0,color:#FFFFFF,stroke-width:1.5px
    classDef decision fill:#854500,stroke:#F3A344,color:#FFFFFF,stroke-width:1.5px
    classDef success fill:#08613C,stroke:#3DB77B,color:#FFFFFF,stroke-width:2px
    classDef stop fill:#942F33,stroke:#F47D79,color:#FFFFFF,stroke-width:2px
    linkStyle default stroke:#6483A3,stroke-width:2px
    class Reset,Seed data
    class Launch,Alias,Identity service
    class Direct,Proxy client
    class Compare decision
    class Run success
    class Abort stop
```

An unsafe database path or effective configuration stops startup before Prisma construction. Reset and seed check the path before opening or deleting SQLite files. Playwright uses the fixture and runtime identity together to check that the browser and API tests reach the same Stage application.

## CI evidence

The [Docker workflow](../.github/workflows/docker-stage.yml) runs backend and Stage safety checks, the offline Playwright suite and both demos. Each demo starts with a fresh database. The [Windows workflow](../.github/workflows/ci.yml) uses a separate job for each demo. Live Discogs checks run separately.

The [summary script](../scripts/ci-summary.mjs) groups results by priority and suite. Each job uploads a searchable `test-inventory.html` with links to the tests. A missing suite is flagged when a job stops early. The [Stage runbook](../e2e/README.md) covers local reproduction.

## Demo 1 request and data flow

**What proves the duplicate was rejected?** The first save returns 201. The second returns 409. A separate catalog read confirms that the original edits survived and only one row exists.

```mermaid
%%{init: {"theme":"base","darkMode":true,"themeVariables":{"fontFamily":"Arial, sans-serif","fontSize":"17px","textColor":"#FFFFFF","signalColor":"#F3F7FF","signalTextColor":"#FFFFFF","lineColor":"#A9C7E6","primaryTextColor":"#FFFFFF","clusterBkg":"#182635","clusterBorder":"#6385AC","edgeLabelBackground":"#182635","actorBkg":"#124A85","actorBorder":"#4294E5","actorTextColor":"#FFFFFF","actorLineColor":"#9AAFC4","noteBkgColor":"#124A85","noteBorderColor":"#4294E5","noteTextColor":"#FFFFFF"}}}%%
sequenceDiagram
    participant Reviewer
    participant UI as Browser
    participant API as Express
    participant Fixture as Discogs fixture
    participant DB as Stage SQLite

    rect rgb(23, 55, 92)
        Reviewer->>UI: Select release 900101
        UI->>API: Search and load release details
        API->>Fixture: Resolve pressing
        Fixture-->>API: CD and catalog number
        API-->>UI: Show the result
    end

    rect rgb(5, 82, 56)
        Reviewer->>UI: Edit & Add, then save
        UI->>API: POST /api/cds
        API->>DB: Check release ID and insert one entry
        API-->>UI: 201 Created
        Reviewer->>UI: Edit title, notes and estimate
        UI->>API: PATCH /api/cds/:id/details
        API->>DB: Update the same local entry
        API-->>UI: 200 OK
    end

    rect rgb(119, 56, 8)
        Reviewer->>UI: Add the same pressing again
        UI->>API: POST /api/cds
        API->>DB: Look up release 900101
        DB-->>API: Existing edited entry
        API-->>UI: 409 Conflict
        UI-->>Reviewer: Show duplicate warning
    end

    Note over API,DB: A fresh read confirms one entry with the edits intact.
```

The Discogs release ID identifies the pressing. The local entry ID identifies the row being edited. The demonstrated duplicate check is sequential. The schema currently has no unique constraint on Discogs release ID. See the [Demo 1 verification record](demo-one.md).
