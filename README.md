# DiscKeeper

*Powered by Discogs data*

**[Visit the DiscKeeper showcase](https://sgyves71.github.io/discogs-manager-info/)**

[<img src="assets/playback.webp" width="160" alt="Open the DiscKeeper showcase and watch the phone demo">](https://sgyves71.github.io/discogs-manager-info/)

Watch the 80-second phone demo of Fates Warning’s *Perfect Symmetry*. Compare two pressings, check Discogs price suggestions, save the CD and play a local track. Then explore the Playwright tests and Docker workflow.

DiscKeeper is a local-first application for cataloging a CD collection. It associates physical CDs with specific Discogs releases, supports barcode lookup and catalog corrections, and keeps the collection database and music files on the owner's computer.

**Pricing a pressing.** DiscKeeper shows Discogs selling suggestions by condition. If the selected pressing has no prices, you can check other results manually or scan the remaining pressings for prices. The catalog stores the suggestions separately from your estimate. [See the pricing workflow](docs/architecture.md#pricing-a-pressing).

The engineering focus is testing the real application end to end while keeping test data and external services isolated. The application uses React and TypeScript, an Express API, and Prisma with SQLite. Playwright exercises the UI and API against synthetic Stage data.

## Run the tests with Docker

From a clean checkout, use Docker with Linux containers. The build downloads dependencies and Chromium. The test container runs offline with a fresh SQLite database, a built React frontend, an Express API, and simulated Discogs responses.

```sh
docker build -f Dockerfile.stage -t discogs-stage .
docker run --rm --init --network none discogs-stage stage-playback-fallback.spec.ts
```

**Playback recovery.** When I rediscover a song on a CD I haven't ripped yet, I can save a YouTube match as the default until I rip the disc and scan my library. The tracklist checks for a local copy each time it opens. Playwright removes a file after that check, verifies HTTP 404, saves a YouTube match and reopens the album. The same watch URL opens twice with one search. Restoring the file brings back local Play and keeps the video in More options. The test intercepts YouTube requests and uses the Stage API for persistence. A separate test checks that the browser advances its audio clock on a generated WAV stream. [Read the playback tests](e2e/tests/stage-playback-fallback.spec.ts)

To run the direct API checks separately, use the same image. These tests cover pagination, catalog changes, duplicate rejection, track matching and playback queue boundaries.

```sh
docker run --rm --init --network none discogs-stage catalog-api.spec.ts stage-catalog-mutations.spec.ts stage-personal-playback.spec.ts
```

Run the regression suite and both demos with separate databases. The sync demo starts with two unsynced seed records, so it needs its own container.

```sh
docker run --rm --init --network none discogs-stage
docker run --rm --init --network none discogs-stage stage-demo-one.spec.ts
docker run --rm --init --network none discogs-stage stage-demo-two.spec.ts
```

For CI results, open a recent [Docker Stage run](https://github.com/sgyves71/discogs-manager-info/actions/workflows/docker-stage.yml). Download `docker-stage-diagnostics` and open `test-inventory.html` for a searchable list of test results. The download also includes Playwright reports and logs. GitHub retains these artifacts for seven days.

## What you can do

- **Find the right release.** Search Discogs by artist, title, catalog number, or barcode. Scan a CD barcode with a phone camera when the app is served over HTTPS.
- **Manage your collection.** Browse a searchable list or cover grid, record condition and notes, and correct a record linked to the wrong pressing.
- **Research collection value.** Review available Discogs market data and record your own estimated values.
- **Match and play local music.** Index a folder of tagged audio, match it to catalog releases, and play tracks from the local library. Save a YouTube match for a missing track and keep it as an alternative when the local file becomes available.
- **Sync to Discogs.** When a Discogs account is configured, check its collection and add missing releases. Sync does not remove remote entries.

## Engineering evidence

[Start with the documentation guide](docs/README.md) for the architecture, demos and runbooks.

| Evidence | What to look for |
| --- | --- |
| [Architecture](docs/architecture.md) | Follow the UI, API, and database boundaries. See how Stage validates the database path and confirms that direct API calls and browser traffic reach the same backend. |
| [Demo 1: Catalog workflow](docs/demo-one.md) | Find and save a release, edit it, reject a duplicate with HTTP 409, and read the catalog again to verify one corrected record. |
| [Demo 2: Discogs sync recovery](docs/demo-two.md) | A fixture times out before adding a release. Verify the saved failure, retry from the UI, and confirm the same record syncs without adding a second copy. |
| [Demo 3: Catalog integrity gate](docs/demo-three.md) | Follow a controlled regression from a failed browser test through diagnosis, repair and a passing run. |
| [Passing Windows CI run](https://github.com/sgyves71/discogs-manager-info/actions/runs/45317291925) | Both demos run in separate Windows jobs with fresh databases. Each job runs the build, backend tests, and Stage safety checks. |
| [Controlled CI failure](https://github.com/sgyves71/discogs-manager-info/actions/runs/45295006017) | An intentionally incorrect assertion fails on a separate branch. GitHub still collects the Playwright report, trace, and Stage logs. Artifacts have a seven-day retention period. |

## A real integration defect

A live-read Stage test found the correct pressing but returned a blank barcode in its release details. Discogs supplied the barcode type and description separately. We added the observed response to the parser tests, verified the fix against Discogs, then checked that the barcode survived a save and reload. A reviewed backfill recovered 716 missing barcodes from the personal catalog. [Fix and verification](https://github.com/sgyves71/discogs-manager-info/pull/8)

## How I use AI in this project

I use OpenAI Codex to help draft code, tests, and diagnostic reports. I define the collector workflow, review the proposed changes, and decide what to merge. For the barcode defect, I supplied a physical CD and selected the pressing. The live API response gave us a concrete regression fixture. For the controlled CI failure, the Playwright trace and job records provide the evidence behind the diagnosis. [Case study and reporting script](docs/demo-three.md)

## Run the demos on Windows

Use a clean checkout with Node 24.18.0 and ports 3101 and 5174 available. From the repository root:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run install:browsers --workspace e2e
powershell.exe -NoProfile -File scripts/verify-ci-stage.ps1 -Demo one
powershell.exe -NoProfile -File scripts/verify-ci-stage.ps1 -Demo two
```

Each invocation seeds a fresh synthetic database, verifies Stage identity, and stops its servers after the test. The demos require no live account credentials. See the [Stage runbook](e2e/README.md) for the regression suite and manual setup.

Demo 1 covers sequential duplicate rejection. Concurrent catalog insertion, live integrations, and production playback are outside this demo evidence. The source is public. The personal collection and production installation stay local.

This application uses Discogs&rsquo; API but is not affiliated with, sponsored or endorsed by Discogs. &lsquo;Discogs&rsquo; is a trademark of Zink Media, LLC.
