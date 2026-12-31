# DiscKeeper on Ubuntu

Use a trusted private LAN. The app allows catalog edits and Discogs sync from
any client that can reach it. Give the NUC a stable IP, limit access to trusted
devices, and keep the port off the public internet. The API is internal to Docker.

## First install

Install Docker Engine with the Compose plugin and curl. Use an account that can
run Docker. Mount the music drive persistently before starting the app. For a
catalog transfer, mount the same library root that Windows used.

1. From a checkout, run `bash deploy/ubuntu/install.sh`. For the portable
   bundle, extract it first and run the same command. The bundle loads its
   prebuilt images. A checkout builds them locally.
2. Enter the NUC address, absolute music directory and Discogs token. The optional
   YouTube key enables search. The installer stores local settings under
   deploy/ubuntu with owner-only permissions. It creates an empty catalog unless
   you import a snapshot as described below.
3. Verify the health response and open the printed HTTPS URL. Transfer only the
   public certificate ~/disckeeper-root.crt to your own devices. Verify its
   fingerprint before trusting it. On iPhone install the profile and enable
   full trust for that CA under Settings > General > About > Certificate Trust
   Settings. Keep the Docker certificates volume for future launches.
4. Set Music Library to /music and scan for a new installation. Check the
   imported track count before rescanning an existing catalog.

## Transfer a Windows catalog

Use the verified SQLite backup script in scripts/deploy on the Windows host.
Transfer a fresh snapshot privately to the NUC as
~/.local/share/disckeeper/dev.db before the first install. Keep the original
backup. Never overwrite a running database or copy only a live SQLite file.
The installer backs up existing data, applies pending migrations and translates
Windows library paths to /music on the copy. Confirm the drive contents match.
The two catalogs are independent. Stop editing the Windows copy at cutover.

## Operations

Run `docker compose --env-file deploy/ubuntu/host.env ps` to inspect health.
Use the same prefix with `logs --tail 100` or `stop`. Rerun the installer to
upgrade. Backups are under ~/.local/share/disckeeper/backups. Preserve the
certificate volume and settings files. Avoid running a second instance against
the same database.
