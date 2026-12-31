# Manual Stage

Use a named Git branch and Node 24.18. Run these commands from that checkout.
Each branch gets a separate SQLite file in its worktree. The launcher prints its path.
The first launch applies the checked-in migrations and starts empty. Subsequent launches
apply only new migrations. Stop with Ctrl+C before switching branches or editing backend code.

1. Run `npm ci` once per checkout and again when dependencies change.
2. Set `STAGE_DISCOGS_READ_TOKEN` in the shell or in the ignored `backend/.env.stage`.
   Use only that setting in the file. Keep credentials out of commits.
3. Run `npm run stage:manual` and open http://127.0.0.1:5175/.
   Confirm the Manual Stage banner. The API listens on loopback port 3102.
   Port 3103 prevents a second launch or reset while the first is active.
4. Scan or enter a barcode, choose a pressing, save and reopen it. Discogs search,
   release metadata, images, tracklists and suggested prices use live requests.
   Collection sync is disabled. MusicBrainz uses fixtures. Configure the external
   drive in Music Library using its path on the host.
5. To use a phone, provide a trusted certificate and key for the host LAN address
   in `frontend/certs/lan-cert.pem` and `frontend/certs/lan-key.pem`. Run
   `npm run stage:manual -- --lan` and visit https://<host-IP>:5175/ on the same
   trusted network. Allow TCP 5175 on the private network if necessary. The frontend
   exposes the API through its proxy, so anyone with access can edit this catalog.
   With certificates installed, the local frontend also uses HTTPS.
6. To start over, stop the app and run `npm run stage:manual:reset`. It archives
   the current branch database under a timestamped name. Restart for an empty catalog.

## Regression and release

Use a separate checkout for automated Stage if its servers are already running.
For a clean run from the feature branch, run `npm run stage:reset`, then
`npm run stage:dev` and in a second terminal `npm run test:e2e:stage`.
The automated launcher uses the seeded stage.db and ports 3101 and 5174.
Alternatively, build with `docker build -f Dockerfile.stage -t discogs-stage:branch .`
and run `docker run --rm --init --network none discogs-stage:branch`.
Repeat new scenarios on clean data, inspect failure traces and run the full suite.

Review CI and merge before deploying. For releases with data changes, rehearse
against disposable data first. Verify a production backup before applying the
approved migration or backfill. Check affected records and smoke-test PC and phone.
