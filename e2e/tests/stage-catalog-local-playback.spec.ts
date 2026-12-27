import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const api = process.env.E2E_API_URL;
const warning = 'Album not found in playback collection';

test('a playable track clears the grid warning without an album folder, even after reload', async ({ page, request }) => {
  const title = 'Stage Album (Reissue)';
  const created = await request.post(`${api}/api/cds`, {
    data: { artist: 'Stage Artist', title, discogsId: 900191 },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const file = path.resolve(__dirname, '../fixtures/music/Stage Artist/Stage Album/01 - Stage Song One.mp3');
  try {
    // The Stage index already points here. Check availability without playing or replacing a file.
    await writeFile(file, Buffer.from('Stage file'), { flag: 'wx' });
    try {
      await page.route('**/api/discogs/releases/900191/tracklist', route => route.fulfill({
        json: { tracks: [{ position: '1', title: 'Stage Song One' }] },
      }));
      await page.goto('/');
      await page.getByRole('button', { name: 'Catalog', exact: true }).click();
      await page.getByRole('button', { name: 'Cover Grid' }).click();
      const album = page.locator('.catalog-cover-grid-item').filter({ hasText: title });
      const icon = album.getByRole('img', { name: warning });
      await expect(icon).toBeVisible();
      await album.click();
      await page.getByRole('button', { name: 'Show tracklist' }).click();
      await expect(page.getByRole('dialog', { name: 'Tracklist for ' + title }).getByRole('button', { name: 'Play' })).toBeVisible();
      await page.getByRole('button', { name: 'Close tracklist' }).click();
      await page.getByRole('button', { name: 'Close catalog details' }).click();
      await expect(icon).toHaveCount(0);

      const catalog = await request.get(`${api}/api/cds`, { params: { q: title } });
      expect(await catalog.json()).toMatchObject({
        items: [{ id, personalAlbumFolderPath: null, hasLocalTrackMatches: true }],
      });
      await page.reload();
      await page.getByRole('button', { name: 'Catalog', exact: true }).click();
      await page.getByRole('button', { name: 'Cover Grid' }).click();
      await expect(album).toBeVisible();
      await expect(icon).toHaveCount(0);
    } finally {
      await unlink(file);
    }
  } finally {
    await request.delete(`${api}/api/cds/${id}`);
  }
});

test('catalog scan shows progress and refreshes the grid when matching finishes', async ({ page }) => {
  // Keep the shared Stage index intact while controlling both phases of the scan.
  let phase = 'idle';
  let starts = 0;
  const scan = () => ({ status: phase === 'matching' ? 'scanning' : phase, scannedFiles: 4 });
  await page.route('**/api/music-library', route => route.fulfill({ json: {
    rootPath: 'Stage', lastScannedAt: '2026-01-01T00:00:00Z', scan: scan(),
    catalogLocationScan: { status: phase === 'matching' ? 'scanning' : phase, processed: 1, total: 2, matched: 1, alreadyMapped: 0, unmatched: 1 },
  } }));
  await page.route('**/api/music-library/scan', route => {
    starts++;
    phase = 'scanning';
    return route.fulfill({ status: 202, json: { scan: scan() } });
  });
  await page.route('**/api/cds?*', route => route.fulfill({ json: {
    total: 1, items: [{ id: 1, artist: 'Stage Artist', title: 'Stage Album',
      personalAlbumFolderPath: phase === 'complete' ? 'Stage Album' : null }],
  } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Catalog', exact: true }).click();
  await page.getByRole('button', { name: 'Cover Grid' }).click();
  const album = page.locator('.catalog-cover-grid-item');
  await expect(album.getByRole('img', { name: warning })).toBeVisible();
  await page.getByRole('button', { name: 'Scan Local Storage' }).click();
  await expect(page.getByRole('button', { name: 'Scanning...' })).toBeDisabled();
  phase = 'matching';
  await expect(page.getByRole('button', { name: 'Matching Catalog...' })).toBeDisabled();
  phase = 'complete';
  await expect(page.getByRole('button', { name: 'Scan Local Storage' })).toBeEnabled();
  await expect(page.getByRole('status')).toContainText('Scan complete. 1 new album links');
  await expect(album).toBeVisible();
  await expect(album.getByRole('img', { name: warning })).toHaveCount(0);
  expect(starts).toBe(1);
});
