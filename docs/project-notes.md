# Discogs Manager — Project Notes

This document records durable product and technical decisions made during development.

## MusicBrainz Integration

- Artist and release-group search is available at `GET /api/musicbrainz/search?artist=...&album=...`.
- The backend has typed result models for artist identity, disambiguation, lifespan, country, album/release-group type, first release date, release count, and artist credits.
- No MusicBrainz key is needed for this personal, non-commercial integration. The client identifies this application with a User-Agent and schedules requests no faster than one per second, per the [MusicBrainz API guidance](https://musicbrainz.org/doc/MusicBrainz_API).
- The endpoint uses deterministic Stage fixture data, so automated tests never call MusicBrainz.
- Catalog detail cards load MusicBrainz artist and release-group context live, with a 24-hour in-memory cache to avoid repeated lookups while browsing.
- Artist cards prefer MusicBrainz structured facts and artist annotations. MusicBrainz release-group annotations are displayed as album notes; the existing Discogs artist summary and notes remain the fallback when their MusicBrainz equivalent is absent. No MusicBrainz fields are persisted to the catalog database yet.

## Catalog Views

- The Catalog view supports List View and Cover Grid on desktop and mobile. On mobile, Cover Grid uses a compact two-column tile layout with the same context-menu actions as list rows.

## Purpose

Discogs Manager is a personal, local-first application for cataloging a CD collection and tracking its collector value over time.

## Technology

- Frontend: React, Vite, TypeScript
- Backend: Express, TypeScript
- Local persistence: SQLite with Prisma
- External catalog and market data: Discogs API

## Development setup

- Development uses the synthetic Stage database. Use the [Stage runbook](../e2e/README.md) to initialize it.
- Start both watchers from the repository root with `npm.cmd run dev`. The frontend binds to loopback port 5174 and the API to loopback port 3101.

### Starting, stopping, and restarting servers

- **Normal start:** From the repository root, run `npm.cmd run dev`. Keep that terminal open while developing.
- **Normal stop:** Focus the terminal running the dev command and press `Ctrl+C` once. This stops both frontend and backend processes.
- **Restart after source changes:** Stop the running command with `Ctrl+C`, then run `npm.cmd run dev` again.
- **Verify services:** Use `npm.cmd run test:e2e:api` for the Stage catalog API smoke check and `npm.cmd run test:e2e:ui` for Stage navigation.
- **Backend fallback:** Build the backend and use `npm.cmd run stage:dev` to start the built Stage application.
- **Phone access:** The [local IIS setup](local-iis-deployment.md) serves the personal catalog over HTTPS.

## Discogs search decisions

- Discogs database searches include `CD`, `DVD`, and `Box Set` formats. Each format is searched through the shared Discogs rate limiter and the distinct releases are merged.
- Searches request up to 100 Discogs matches; the interface displays 20 results per page.
- Search results sort by release year ascending before pagination; releases with no known year appear last.
- Searches accept separate Artist and Album title inputs and send them as Discogs `artist` and `release_title` filters.
- The Advanced search section supports Catalog number and Barcode inputs, sent as Discogs `catno` and `barcode` filters.
- Search-result tiles display cover art and clearly labeled release metadata: year, label/studio, country, catalog number, barcode, and format.
- All Discogs API calls must use the shared backend scheduler: no more than one request every 1.1 seconds (about 54/minute), with `Retry-After` backoff for HTTP 429 responses. This stays below Discogs' authenticated 60-request-per-minute limit.
- When search responses lack image URLs, visible result tiles request cover art lazily from the Discogs release-detail endpoint. Duplicate requests are coalesced and all detail requests use the shared rate limiter.
- Cover art will remain API-provided display data. Do not download, persist, or store Discogs images locally; use only transient in-memory loading/caching while the app runs.
- Selecting a release expands that result tile in place with Discogs context, following a notes fallback chain: selected release notes, then master-release (album) notes, then the primary artist/band profile. The tile labels the source used, loads lazily, and uses the same shared Discogs rate limiter.
- The Advanced search Barcode field includes a ZXing-powered rear-camera scanner for EAN/UPC and Code 128 formats. It fills the Barcode filter and starts the Discogs search automatically; it requires HTTPS and browser camera permission, and supports iPhone browsers as well as Android.
- New captures default to Very Good (VG). The selected condition supplies the estimate until the user edits or clears it. Missing estimates remain null.
- Discogs Seller Settings are required for suggested selling prices. Capture checks prices for the chosen pressing and offers an optional scan of remaining results after the first miss. Catalog details support a separate pricing repair workflow. The app records the source separately from the estimate.
- Catalog details show saved grades and allow a later lookup without overwriting a manual estimate. See the [pricing workflow](architecture.md#pricing-a-pressing).
- Saved collection entries can be corrected through "Correct Discogs match." It reopens the search with the saved artist/title, applies a newly selected release to the same local record, preserves notes and media condition, and clears or refreshes valuation data so it is not associated with the former release.
- Collection entries offer a "View details" panel that loads live Discogs cover art and artist/release context without persisting API image data. Catalog number and barcode are now saved for new or rematched entries so they can be shown in this view and used for eBay lookup.
- The collection browser is a server-paginated, table-like list grid (Artist, Album, Year, Catalog Number, actions) at 24 entries per page and sorts artist/title alphabetically. Its debounced partial-match search covers artist, album title, catalog number, and barcode, allowing the browser to scale to 1,500+ CDs without rendering every entry at once. Each row offers View details and Change association actions.
- The catalog browser now uses a denser Artist / Album / Year grid with an ellipsis menu. The menu offers View details, Change association, Search eBay (catalog number first, otherwise artist/title, limited to CDs), and a confirmed local-only Remove entry action. Deleting an entry never changes Discogs.
- A catalog entry's detail popover offers direct actions for an external eBay search, Discogs Marketplace listings, the Discogs release page, correction, and local removal. It can also load all Discogs release images on demand into a gallery; images remain fetched from Discogs and are not stored locally.
- The detail popover can open an on-demand Discogs tracklist popover. Each track has a YouTube search action that opens a new browser tab using the cleaned artist name, album title, and track title; the app does not embed or download YouTube media.
- The tracklist supports YouTube matching through the official YouTube Data API. It searches and ranks a small set of likely videos using the selected artist, album, track name, and (when Discogs supplies it) duration, while rejecting obvious non-track results such as full albums and playlists. The user chooses the correct candidate; that choice is saved locally for the catalog entry and track and opens in a normal YouTube browser tab. A regular YouTube search fallback remains available. This needs `YOUTUBE_API_KEY` in `backend/.env`; no YouTube key is stored in source control.
- The interface uses a left navigation with separate Search & Scan and Catalog views. Switching views preserves in-memory search and catalog state.
- Discogs search responses commonly provide a combined title in the form `Artist - Album`, rather than a separate artist field. The backend derives the artist and album title from that value when necessary.
- Discogs sometimes appends an internal numeric artist disambiguator such as `(2)`. The app strips that suffix when it ingests Discogs data, saves or corrects catalog entries, requests Discogs searches, and normalizes existing stored catalog artist names at backend startup. The clean artist name is therefore used in displays plus eBay and YouTube searches.
- Catalog text is preserved as Discogs supplies it, including alternate Japanese or other non-Latin text. Before external eBay searches and eBay listing-title validation, the app instead uses a normalized ASCII form of artist and album title, removing non-ASCII characters and leftover separators. The same clean search form is used for YouTube lookups and searches.
- Personal local music-library support is configured from the Music Library navigation page. The backend scans only supported audio files under this folder, reads tags through `music-metadata`, and stores metadata/path indexes locally in SQLite; it never modifies, moves, or uploads music files. A background scan can be started or repeated from the page. From a Discogs tracklist, “Find personal copy” matches normalized catalog artist/album/track tags, remembers a successful local match, and streams the matching file through a range-enabled local API endpoint into the app's audio player.
- Personal-track matching requires exact normalized artist and album tags first, then uses a conservative scored title comparison within only that album. It tolerates small spelling/punctuation differences such as `Till` vs. `Til'`, repeated-letter variants, and leading track-number/artist filename text when a title tag is absent; unrelated track names do not match.
- Personal-track matching now also permits a strong album-title substring fallback after the artist match is exact, allowing qualifiers such as `Staying A Life, Disc 1` to match catalog album `Staying A Life`; it still requires a strong track-title match before selecting a file.
- For local music matching and album-folder finding, the app first queries the complete normalized artist tag. If that finds no tracks and the catalog artist has more than two space-separated terms, it retries after removing one final term at a time (never below two terms), then continues through the existing album and track safeguards.
- A music-library rescan refreshes stored local file paths when files are renamed or moved inside the configured library root. If local playback cannot open a stale path, the UI explains that a rescan is needed instead of leaving an unexplained audio error.
- Catalog cover art is stored locally in SQLite as the small Discogs `uri150` thumbnail bytes plus MIME type, not merely as a remote image URL. New catalog saves and corrected Discogs associations fetch and persist their thumbnail; `/api/cds/:id/cover` serves it locally. The catalog list renders the stored cover as a compact leading thumbnail, and the `/api/catalog-cover-backfill` background job fills missing covers for existing releases one at a time under Discogs rate pacing.
- Catalog details now provide an `Update estimated value` action in the ellipsis menu. It saves a manual non-negative dollar amount locally (or clears the value when blank) through a dedicated endpoint and clears the Discogs-check timestamp because the user has manually set the value.
- Catalog labels and catalog numbers now use the Discogs release endpoint's `labels` array (label names and release catalog numbers) instead of the broad database-search label field, which can include company roles such as distributor, publisher, mastering house, and copyright holder. Selecting a search result loads and displays these exact release-level values before it is saved or used for its eBay lookup. New saves/corrections use them, and the completed `/api/catalog-release-info-backfill` updated all existing records under the shared Discogs rate pacing.
- Catalog barcodes are extracted only from a release's `Barcode (Text)` and `Barcode (Scanned)` Discogs identifiers. Matrix/runout, rights-society, mastering, and other identifiers are excluded. The barcode field is omitted from cards when neither barcode identifier exists; the same release-info backfill refreshes existing entries at the shared Discogs rate limit.
- The Search & Scan page uses a two-column desktop workspace: all four search inputs (artist, album title, catalog number, barcode) and the scanner are on the left, while a selected release's editable catalog form is on the right. The estimated-value editor defaults to $15.00 for a new selection unless the user changes it.
- The Catalog Number input includes a `Speak` control using browser speech recognition. It listens for one phrase, normalizes spoken digits plus `dash`/`hyphen`/`minus`, and fills the Catalog Number field for confirmation before lookup. It is browser-dependent and reports a clear permission/support message when unavailable.
- Expanded search results show Discogs price suggestions by default. The Include Discogs price suggestions toggle controls the lookup.
- Search-result detail loading is non-blocking. Catalog save/update operations still lock interaction, but barcode scanning and the persistent local-audio player remain available while release, market, and eBay detail requests run.
- The navigation is sticky on desktop and mobile. On narrow screens, its horizontal row remains pinned to the top and can scroll sideways if necessary.
- On phone-sized screens, artist summaries are limited to the first 50 words and provide a `Show all` action that opens the complete Discogs text in an in-app dialog. Desktop retains the full inline summary.
- A selected search result shows an `Edit & Add` button directly below its cover image. It scrolls to the selected-release editor panel, making the mobile scan-and-verify flow faster.
- New entries default to Very Good (VG). All 361 existing entries were set to that condition on 2026-07-29.
- Discogs artist, title, and label text is sanitized before display/storage/search: Latin letters (including accents), numbers, whitespace, and ordinary music punctuation are retained; emoji, control characters, and appended non-Latin-script noise are removed. Catalog numbers and barcodes remain unchanged.
- Catalog detail menus offer `Edit catalog details`, which edits the saved artist, title, year, country, label, format, catalog number, barcode, condition, and notes without modifying the release's Discogs association. `Correct Discogs match` remains the separate association-changing workflow.
- Trailing equals signs are removed from artist and album-title text during cleanup and future Discogs text normalization. Four existing catalog entries were corrected on 2026-07-29.
- Personal music-folder matching now ranks broad artist/album candidates instead of relying on strict normalized equality. It treats low-value words (such as `the`, `a`, and `of`) as optional, accepts partial/qualified album names, and returns close matching folders for user selection rather than missing likely local copies.
- Catalog records now persist Discogs artist summary, release/album/artist notes, note source, and context refresh timestamp. New saves and Discogs-match corrections capture this context; opening an existing catalog detail card also caches its live context locally. The existing SQLite-stored primary cover image is now used first in catalog details, with live Discogs cover art only as a fallback.
- `POST /api/catalog-discogs-context-backfill` rate-safely backfills missing persisted Discogs contexts for existing catalog entries. It runs one record at a time through the shared Discogs scheduler and began for 391 entries on 2026-07-29.
- The Discogs-context backfill completed for 391 entries on 2026-07-29, storing context for 382; 9 had no usable Discogs context or could not be fetched.
- Catalog records now also retain Discogs Genre and Style. New saves, corrected Discogs matches, and release-context refreshes store both values. `POST /api/catalog-genre-style-backfill` backfills records missing either value, one record at a time through the shared Discogs rate scheduler and retry handling.
- Personal-track playback accepts a close album match (score at least 0.55) when the track title itself is a strong match (at least 0.75). This accommodates minor metadata differences such as `Sumthin` versus `Somethin'` without weakening song-level matching.
- Personal music matching treats equivalent installment labels as the same album qualifier (for example `Pt. II`, `Part 2`, `Vol. 2`, and `Volume II`). When the catalog specifies an installment, it rejects a generic base album or a different installment rather than selecting the wrong folder. This fixes matches such as `The Metal Opera Pt.II` to an on-disk `The Metal Opera, Vol. 2`.
- Catalog entries can persist an optional, user-selected personal album-folder mapping. When a personal-track playback lookup fails, the app immediately displays a Yes/No dialog offering a manual match. Choosing Yes opens a dedicated metadata-matching dialog. Local playback prefers a saved folder and matches its track title directly.
- Manual personal-folder mapping uses an in-app picker populated solely from the existing music-library scan index: choose a base artist folder from a dropdown, then one of its indexed album folders. The backend checks every folder track against the Discogs release and enables Save only for a one-to-one full-track match. A mismatch shows a simple cannot-associate result with an OK return to catalog details. Manual path entry is not needed; browsing is constrained to the configured music-library root.
- Catalog sorting uses a persisted artist sort name that ignores a leading `The` (for example, `The Black Crowes` sorts under `Black Crowes`) while retaining the original artist display name. The sort field is maintained for new saves, manual edits, and Discogs-match corrections.
- The initial OOP/component refactor moved catalog cover/context enrichment and all catalog backfill jobs into `backend/src/services/CatalogEnrichmentService`. `backend/src/index.ts` now acts more as route composition, while standalone frontend UI for the local audio player and artist-summary dialog lives in `frontend/src/components/`.
- The catalog browse/search/pagination/list-row UI is now encapsulated in `frontend/src/components/CatalogPage.tsx`, with typed props and shared `CdEntry` data moved to `frontend/src/types.ts`. The existing catalog-detail dialog remains behaviorally unchanged for this refactor phase.
- The desktop Catalog provides a List View / Cover Grid switch. Cover Grid expands to the available desktop viewport and fills each row with fixed roughly 200px square persisted-cover cards, with Artist and Album Title captions; the compact list remains the mobile presentation.
- Catalog browsing uses continuous loading rather than page controls. It fetches 50-entry batches and appends the next batch when the user nears the bottom; a catalog search resets the loaded list before loading its matching entries.
- Catalog sorting is server-side and therefore compatible with continuous loading: Artist (A-Z), Discogs Median (High to Low), and Estimated Value (High to Low). Releases without a price naturally remain at the end of the two descending price sorts.
- Catalog Statistics is a dedicated navigation page. Its initial metrics are total catalog entries, the total of known stored Discogs median values (with coverage count), and the total of locally stored estimated values (with coverage count).
- A rejected catalog save, including a duplicate Discogs-release error, displays the backend's message in a blocking acknowledgement dialog with an `OK` button.
- The Catalog Details ellipsis action menu closes when the pointer leaves the open menu.
- Release format display and collector-value refinement remain planned follow-up work.

## eBay search

Search eBay opens a browser tab from the catalog using the catalog number, or artist and album with CD when the number is missing. The scan and catalog screens do not request eBay listing prices.

## Discogs collection sync

- Every catalog entry persists a Discogs collection-sync status (`NOT_SYNCED` by default), remote collection instance ID, and successful-sync timestamp. The Music Library page provides a confirmed, background `Sync Catalog to Discogs` operation.
- Sync is add-only: it resolves the authenticated Discogs username and reads the default remote collection folder, then adds only cataloged release IDs that are not already present. It records existing remote releases as `ALREADY_IN_COLLECTION`, records successful additions as `SYNCED`, and never removes or edits a remote Discogs collection entry.
- All remote collection reads and additions use the shared authenticated Discogs scheduler (one request every 1.1 seconds). Stage uses an isolated deterministic implementation with no external requests.
- The backend prevents duplicate catalog records by rejecting any new save or match correction that would use a Discogs release ID already present in another catalog entry. It returns HTTP 409 with a clear message and does not alter the database.

## Demo 1 baseline

The [Demo 1 record](demo-one.md) documents the verified reviewer journey, the initial Stage failures, and the final 41-of-41 Chromium run. Follow the [Stage runbook](../e2e/README.md) for setup and execution.

## Session handoff · November 18, 2026

- Completed Stage path and process checks, online SQLite backup verification, the Demo 1 manual and automated walkthroughs, and the source/test organization refactor. The production-only startup guard and refactor went live after an authorized restart. The first release attempt rolled back on a false HTML mismatch caused by line-ending handling. The retry verified IIS assets by byte hash. The production health endpoint responded again at handoff.
- Work remains uncommitted on `agent/playback-library-solid-refactor` at `49a8aa8`. Tracked deletions include files moved into backend tests and frontend features. New routes, feature folders, tests, scripts and docs are untracked until staged. Existing local logs and audit notes were preserved.
- Automated resets, seeds and mutation tests used disposable Stage copies. The manual add and edit left one corrected synthetic entry in the initial Stage copy. Production received verified online backups and the authorized application restart. No production schema migration, reset, seed, test write, or live Discogs account write was performed. Startup may normalize stored catalog text. This session did not compare production records before and after restart.
- Stopped the session-owned Stage API and Vite listeners on ports 3101 and 5174 after verifying process ancestry. The later test harnesses had already stopped their alternate-port children. IIS and the production backend remain running.
- Resume by reading this note, the [Demo 1 evidence](demo-one.md), and the [architecture map](architecture.md). Stephen should smoke-test everyday production behavior on PC and phone. Then start Demo 2 in fresh Stage with one synthetic Discogs timeout, a persisted failure assertion, and a successful retry on the same entry. Concurrent duplicate integrity and actual audio playback remain unverified.

## Portfolio checkpoint · November 23, 2026

- Reviewed the pending changes on `agent/playback-library-solid-refactor` from `49a8aa8`. The application now groups frontend code by catalog, library, and search, separates backend integration and domain routes, moves unit tests out of the production build, and runs collection sync through an injected Discogs client.
- Verified in a fresh temporary source copy with no personal database, music library, live dotenv files, or certificates. The Stage launcher used a new synthetic `backend/prisma/stage.db`. The direct API and Vite proxy agreed on the synthetic fixture and instance ID. The built startup rejected a synthetic dotenv override to the personal database, and each launcher exited nonzero on an occupied port. Stage skips catalog normalization at startup so a failed bind cannot leave normalization writes.
- `npm ci`, `npm run build`, `npm run test:unit` (39 passed, including test type checking), and `node --test scripts/tests/stage-safety.test.mjs` (3 passed, 1 Windows file-symlink skip) completed. `npm run stage:reset` seeded the temporary copy. `npm run test:e2e:stage` passed 41 Chromium tests and `npm run test:e2e:stage -- --demo-one` passed 1, both with one worker and zero retries. Demo 1 ran after the full suite and asserted that its target release was absent before creation. Both Stage listeners were stopped afterwards.
- The backup helper and PowerShell wrapper each verified a SQLite snapshot using only the temporary synthetic database. The direct production API health probe returned `ok`. Production browsing, PC/phone behavior, and audio playback remain unverified. Computer Use could not verify the browser URL, so the separate interactive Stage walkthrough did not run. Automated Demo 1 confirmed save, edit, duplicate feedback, and persisted state.
- Local reports are in the verification copy under `stage-full-report` and `stage-demo-one-report`. Recorded warnings include npm's dependency audit (3 moderate, 6 high, 2 critical), npm install-script notices, Vite's large chunk notice, the runner's Node deprecation, and Playwright's color environment notice. Mocked timeout logs were expected in backend tests. Git reported LF-to-CRLF conversion for some files.
- Cleared a credential-shaped YouTube key from the tracked environment example. The earlier value remains in Git history and its validity is unverified. Keep the local audit note, logs, runtime configuration, databases, and reports outside the checkpoint. The next CI step is a clean Windows runner rehearsal with an explicit Node version and synthetic Stage start, readiness, and teardown.

## Working agreement

- Treat the existing personal SQLite catalog (`backend/prisma/dev.db`, despite its historical filename) as the Production database. Do not run automated mutation tests, seed data, backfills, resets, or exploratory writes against it. Run automated browser and API tests against verified disposable Stage data.
- Apply OOP and SOLID pragmatically: keep domain/integration behavior in focused backend services, keep route handlers thin, prefer small typed frontend components with clear responsibilities, and refactor when a component or module becomes difficult to reason about or test.
- Add or update focused tests with every new behavior, especially for catalog writes, background jobs, API integrations, and user-confirmation flows. Mutation coverage must remain Stage-only and external integrations must be mocked or disabled there.
- Keep this file updated when we make a durable product, data-model, API, or workflow decision.
- The planned permanent local deployment uses IIS for HTTPS static frontend hosting and `/api` reverse proxying, plus a Node backend Windows service bound only to `127.0.0.1`. The project-side runbook is `docs/local-iis-deployment.md`; Production SQLite backups must precede deployment and migrations.
- The local production site is reachable at the configured LAN HTTPS address. IIS serves the frontend and proxies `/api` to the automatic `DiscogsManagerBackend` NSSM service on `127.0.0.1:3100`. The development servers remain separate and are not needed for normal use.
- `docs/development-and-release-workflow.md` is the source of truth for the branch, Stage-test, merge, migration, IIS-deployment, and recovery workflow.
- Stage includes a deterministic Discogs mock release (`Stage Mock Artist — Mocked CD Album`, release ID `900101`) with stable CD search results, cover art, release-level catalog information, context, image, and tracklist responses. It is active only when `APP_ENV=stage`, so tests can cover Discogs search/selection without live API requests or rate-limit usage.
- Catalog records now persist scraped Discogs market statistics: last-sold date, low, median, high, currency, and a market-statistics checked timestamp. `POST /api/catalog-discogs-market-stats-backfill` processes catalog entries with a Discogs release ID one at a time. It records null values when a release page has no statistics section and skips a record on an HTTP/transport failure so existing data is not overwritten with a false null.
- The market-statistics scraper uses a browser-compatible local `curl` request because Discogs Cloudflare challenges the Node HTTP client on this machine. It is intentionally paced at one public release-page request every 4.5 seconds (about 13/minute), separately from the authenticated Discogs API scheduler. It is disabled in Stage and has unit coverage for label-based Statistics parsing.
- New catalog saves and corrected Discogs associations automatically queue a background market-statistics refresh. Correcting an association clears all previous release statistics first, preventing stale values from the old Discogs release from appearing while the new release is refreshed. Stage keeps this scraping disabled, so automated tests cannot make public requests.
- A valuation refresh that finds no current Discogs Statistics values preserves an entry's previous last-known Last Sold, Low, Median, High, and currency rather than overwriting them with nulls. The checked timestamp still advances, distinguishing last-known data from a newly available sale history. A changed Discogs association remains the exception: it clears old-release values before refreshing the new release.
- The default estimated value is `$15.00`, distinct from a user override through `estimatedValueIsManual`. When a market-statistics scrape returns a median, an entry still using the non-manual `$15.00` default is updated to that median; manual values are never changed. New saves start at the default while their background market-statistics scrape runs. On 2026-07-31, 105 existing default-valued catalog entries were backfilled from their stored Discogs median; four median values were already exactly `$15.00`.
- `estimatedValueReviewedAt` is the manual-review marker: it remains null for defaults and automatic Discogs-median updates, and is set whenever the user explicitly saves an estimated value (including a deliberate clear). Catalog details label reviewed values as `Manually Reviewed`.

## Demo 3 controlled catalog regression (November 24, 2026)

On a separate draft PR branch, Demo 1 detected a real application regression when the catalog create guard was temporarily bypassed. The guard was restored on the same branch. See the [case study](demo-three.md), [engineering report](demo-three-engineering.md), and [fictional leadership digest](demo-three-leadership.md). The experiment used synthetic Stage data. The application and original gate are restored in the final branch diff. Final PR approval and merge remain with Stephen.
