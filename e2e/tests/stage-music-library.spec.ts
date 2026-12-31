import { expect, test } from '@playwright/test';

const apiUrl = process.env.E2E_API_URL || 'http://localhost:3100';
const isStage = process.env.E2E_STAGE === 'true';

test.describe('Stage Music Library', () => {
  test.skip(!isStage, 'Music-library fixture coverage runs only against the disposable Stage database.');

  test('Lists the Seeded Music Library and Indexed Tracks', async ({ request }) => {
    const response = await request.get(`${apiUrl}/api/music-library`);
    await expect(response).toBeOK();
    const library = await response.json() as { rootPath: string | null; trackCount: number };
    expect(library.rootPath).toContain('e2e');
    expect(library.rootPath).toContain('fixtures');
    expect(library.trackCount).toBe(3);
  });

  test('Lists Indexed Artist and Album Folders', async ({ request }) => {
    const artistsResponse = await request.get(`${apiUrl}/api/music-library/folders/artists`);
    await expect(artistsResponse).toBeOK();
    const artists = await artistsResponse.json() as { folders: Array<{ folderPath: string; name: string; trackCount: number }> };
    expect(artists.folders).toHaveLength(1);
    expect(artists.folders[0]).toMatchObject({ name: 'Stage Artist', trackCount: 3 });

    const albumsResponse = await request.get(`${apiUrl}/api/music-library/folders/albums?${new URLSearchParams({ artistFolderPath: artists.folders[0].folderPath })}`);
    await expect(albumsResponse).toBeOK();
    const albums = await albumsResponse.json() as { folders: Array<{ name: string; album: string; trackCount: number }> };
    expect(albums.folders).toEqual([
      expect.objectContaining({ name: 'Stage Album', album: 'Stage Album', trackCount: 2 }),
      expect.objectContaining({ name: 'Zeta Album', album: 'Zeta Album', trackCount: 1 }),
    ]);
  });

  test('Chooses an attached music folder and protects the existing index', async ({ page }) => {
    const saved = { rootPath: '/music/Albums', folderPicker: true, available: true, trackCount: 3 };
    const releases = await page.request.get(apiUrl + '/api/music-library');
    const library = await releases.json();
    let writes = 0;
    await page.route('**/api/music-library', route => {
      if (route.request().method() === 'PUT') {
        writes++;
        return route.fulfill({ json: { rootPath: route.request().postDataJSON().rootPath } });
      }
      return route.fulfill({ json: { ...library, ...saved } });
    });
    await page.route('**/api/music-library/browse?*', route => {
      const folder = new URL(route.request().url()).searchParams.get('path');
      const drive = '/drives/runtime/Extreme Pro';
      const folders = !folder ? [{ name: 'Extreme Pro', path: drive }]
        : folder === drive ? [{ name: 'Rips', path: drive + '/Rips' }] : [];
      return route.fulfill({ json: { folders, parent: folder === drive + '/Rips' ? drive : null } });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Music Library', exact: true }).click();
    await page.getByRole('button', { name: 'Change folder' }).click();
    await page.getByRole('button', { name: 'Extreme Pro' }).click();
    await page.getByRole('button', { name: 'Rips' }).click();
    const select = page.getByRole('button', { name: 'Use this folder' });
    page.once('dialog', dialog => dialog.dismiss());
    await select.click();
    expect(writes).toBe(0);
    saved.rootPath = '/drives/runtime/Extreme Pro/Rips';
    saved.trackCount = 0;
    page.once('dialog', dialog => dialog.accept());
    await select.click();
    await expect(page.getByText(saved.rootPath, { exact: false })).toBeVisible();
    expect(writes).toBe(1);
    saved.available = false;
    await expect(page.getByText(/Drive unavailable/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scan Library' })).toBeDisabled();
  });

  test('Rejects a Music Library Path Outside the File System', async ({ request }) => {
    const response = await request.put(`${apiUrl}/api/music-library`, { data: { rootPath: 'not-an-absolute-path' } });
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'Choose an absolute folder path for your music library.' });
  });
});
