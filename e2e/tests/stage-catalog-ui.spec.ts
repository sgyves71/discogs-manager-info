import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const isStage = process.env.E2E_STAGE === 'true';

test.describe('Stage Catalog User Interface', () => {
  test.skip(!isStage, 'Catalog UI fixture coverage runs only against the disposable Stage database.');

  test('Opening a saved album uses local notes and artwork without refreshing external data', async ({ page }) => {
    const lookups: string[] = [];
    await page.route('**/api/cds/73/pricing', route => route.fulfill({ json: null }));
    await page.route('**/api/cds?**', route => route.fulfill({ json: {
      items: [{ id: 73, discogsId: 900101, artist: 'Test Artist', title: 'Context Album',
        discogsNotes: 'Saved release notes', discogsNotesSource: 'release',
        discogsContextUpdatedAt: '2020-01-01T00:00:00Z',
        musicBrainzContext: JSON.stringify({ artist: { annotation: 'Saved artist profile', genres: [] }, releaseGroup: null }) }],
      total: 1, page: 1, pageSize: 24,
    } }));
    await page.route(/\/api\/(discogs\/releases|musicbrainz)\//, route => {
      lookups.push(route.request().url());
      return route.abort();
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByText('Context Album', { exact: true }).click();
    const detail = page.getByRole('dialog', { name: /Details for Test Artist/ });
    await expect(detail).toContainText('Saved release notes');
    await expect(detail).toContainText('Saved artist profile');
    await expect(detail).toContainText('No pricing data set.');
    expect(lookups).toEqual([]);
  });

  test('A disconnected collector can browse and is prompted before a scan', async ({ page }) => {
    await page.route('**/api/discogs/status', route => route.fulfill({ json: { configured: false, editable: true } }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Browse saved catalog' }).click();
    await expect(page.getByText('Discogs disconnected')).toBeVisible();
    await expect(page.getByText('Stage Album', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Search & Scan' }).click();
    await page.getByRole('button', { name: 'Scan Barcode' }).click();
    await expect(page.getByRole('dialog', { name: 'Discogs connection' })).toBeVisible();
  });

  test('Filters the Catalog by Artist Name', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();

    const search = page.getByRole('textbox', { name: 'Search Collection' });
    await search.fill('Stage Artist');
    await expect(page.getByText('Stage Artist', { exact: true })).toHaveCount(2);
    await expect(page.getByText('Stage Album', { exact: true })).toBeVisible();
    await expect(page.getByText('Zeta Album', { exact: true })).toBeVisible();
    await expect(page.getByText('Showing 2 of 2')).toBeVisible();
    await search.fill('No Such Stage Artist');
    await expect(page.getByText('Stage Album', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Zeta Album', { exact: true })).toHaveCount(0);
  });

  test('Requests Suggested Price Sorting for the Catalog', async ({ page }) => {
    const sorts: string[] = [];
    await page.route(/\/api\/cds\?.*/, async (route) => {
      sorts.push(new URL(route.request().url()).searchParams.get('sort') || '');
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [], total: 0, page: 1, pageSize: 50 }) });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByRole('combobox', { name: 'Sort Catalog' }).selectOption('suggested-price-desc');
    await expect.poll(() => sorts.includes('suggested-price-desc')).toBe(true);
    await expect(page.getByText('Suggested Price', { exact: true })).toBeVisible();
  });

  test('Keeps Suggested Price Sorting in Cover Grid View', async ({ page }) => {
    const albums = [
      { id: 1, artist: 'Lower Value Artist', title: 'Lower Value Album', year: 2000, format: 'CD', estimatedValue: 15, suggestedPrice: 10, hasCover: false },
      { id: 2, artist: 'Higher Value Artist', title: 'Higher Value Album', year: 2001, format: 'CD', estimatedValue: 15, suggestedPrice: 50, hasCover: false },
    ];
    await page.route(/\/api\/cds\?.*/, async (route) => {
      const sort = new URL(route.request().url()).searchParams.get('sort');
      const items = sort === 'suggested-price-desc' ? [...albums].reverse() : albums;
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items, total: items.length, page: 1, pageSize: 50 }) });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByRole('button', { name: 'Cover Grid', exact: true }).click();
    await page.getByRole('combobox', { name: 'Sort Catalog' }).selectOption('suggested-price-desc');
    await expect(page.locator('.catalog-cover-grid-caption strong')).toHaveText(['Higher Value Artist', 'Lower Value Artist']);
  });

  test('Displays Catalog Value Statistics', async ({ page }) => {
    await page.route('/api/catalog/styles', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ styles: ['Hard Rock', 'Heavy Metal'] }) }));
    await page.route('/api/catalog/statistics', (route) => route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        totalEntries: 100,
        suggestedPrice: { count: 72, total: 1834.5 },
        estimatedValue: { count: 100, total: 2100 },
        styles: [{ style: 'Heavy Metal', count: 78, percentage: 78 }, { style: 'Hard Rock', count: 22, percentage: 22 }, { style: 'Thrash', count: 1, percentage: 1 }],
        decades: [{ decade: '1980s', count: 50, percentage: 50 }, { decade: '1990s', count: 50, percentage: 50 }],
      }),
    }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog Statistics', exact: true }).click();
    await page.locator('summary', { hasText: 'Collection Value Overview' }).click();
    await expect(page.getByText('Catalog Entries', { exact: true })).toBeVisible();
    await expect(page.getByText('$1,834.50', { exact: true })).toBeVisible();
    await expect(page.getByText('72 releases with a known suggested price', { exact: true })).toBeVisible();
    await expect(page.getByText('$2,100.00', { exact: true })).toBeVisible();
    await page.locator('summary', { hasText: 'Style Distribution' }).click();
    await expect(page.getByText('Heavy Metal', { exact: true })).toBeVisible();
    await expect(page.getByText('78.0% · 78 CDs', { exact: true })).toBeVisible();
    const styleRow = page.getByRole('button', { name: 'View Heavy Metal catalog entries' });
    await expect(styleRow).toHaveCSS('box-shadow', 'none');
    await expect(page.getByRole('button', { name: 'View Thrash catalog entries' })).toContainText(/1 CD$/);
    await styleRow.click();
    await expect(page.getByRole('combobox', { name: 'Filter Catalog by Style' })).toHaveValue('Heavy Metal');
    await page.getByRole('button', { name: 'Catalog Statistics', exact: true }).click();
    await page.locator('summary', { hasText: 'Decade Distribution' }).click();
    await expect(page.getByText('1980s', { exact: true })).toBeVisible();
    await expect(page.getByText(/50\.0%.*50 CDs/, { exact: true })).toHaveCount(2);
  });

  test('Synchronizes the Stage Catalog to the Stage Discogs Collection', async ({ request }) => {
    const preview = await request.get(`${process.env.E2E_API_URL || 'http://localhost:3100'}/api/discogs/collection-sync`);
    await expect(preview).toBeOK();
    expect(await preview.json()).toMatchObject({ configured: true, eligible: 2, pending: 2 });

    const start = await request.post(`${process.env.E2E_API_URL || 'http://localhost:3100'}/api/discogs/collection-sync`);
    expect(start.status()).toBe(202);

    await expect.poll(async () => {
      const response = await request.get(`${process.env.E2E_API_URL || 'http://localhost:3100'}/api/discogs/collection-sync`);
      return (await response.json() as { sync: { status: string } }).sync.status;
    }).toBe('complete');

    const completed = await request.get(`${process.env.E2E_API_URL || 'http://localhost:3100'}/api/discogs/collection-sync`);
    expect(await completed.json()).toMatchObject({ sync: { status: 'complete', added: 2, failed: 0, username: 'stage-discogs-user' } });
  });

  test('Versions a Catalog Cover URL After a Cover Update', async ({ page }) => {
    await page.route(/\/api\/cds\?/, (route) => route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{
          id: 42, artist: 'Cover Test Artist', title: 'Cover Test Album', year: 2001, country: 'US', label: 'Test Records', format: 'CD, Album',
          estimatedValue: null, notes: null, discogsId: 900101, discogsUri: '/release/900101', catalogNumber: 'TEST-42', barcode: null,
          mediaCondition: 'Very Good Plus (VG+)', valueLastCheckedAt: null, hasCover: true, coverImageUpdatedAt: '2026-07-30T19:00:00.000Z',
        }], total: 1, page: 1, pageSize: 24,
      }),
    }));

    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await expect(page.locator('.collection-cover img')).toHaveAttribute('src', '/api/cds/42/cover?updated=2026-07-30T19%3A00%3A00.000Z');
  });

  test('Switches Between List and Cover Grid Views', async ({ page }) => {
    await page.route(/\/api\/cds\?.*/, (route) => route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{
          id: 42, artist: 'Cover Test Artist', title: 'Cover Test Album', year: 2001, country: 'US', label: 'Test Records', format: 'CD, Album',
          estimatedValue: null, notes: null, discogsId: 900101, discogsUri: '/release/900101', catalogNumber: 'TEST-42', barcode: null,
          mediaCondition: 'Very Good Plus (VG+)', valueLastCheckedAt: null, hasCover: true, coverImageUpdatedAt: '2026-07-30T19:00:00.000Z',
        }], total: 1, page: 1, pageSize: 24,
      }),
    }));

    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByRole('button', { name: 'Cover Grid', exact: true }).click();
    await expect(page.locator('.catalog-cover-grid')).toBeVisible();
    await expect(page.locator('.catalog-cover-grid-image img')).toHaveAttribute('src', '/api/cds/42/cover?updated=2026-07-30T19%3A00%3A00.000Z');
    await expect(page.locator('.catalog-cover-grid-caption')).toContainText('Cover Test Artist');
    await expect(page.locator('.catalog-cover-grid-caption')).toContainText('Cover Test Album');

    await page.getByRole('button', { name: 'List View', exact: true }).click();
    await expect(page.locator('.collection-list')).toBeVisible();
  });

  test('Loads the correct seeded artwork in the grid and album details', async ({ page, request }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByRole('button', { name: 'Cover Grid', exact: true }).click();
    for (const [title, id] of [['Stage Album', 900001], ['Zeta Album', 900002]] as const) {
      const card = page.locator('.catalog-cover-grid-item').filter({ hasText: title });
      const image = card.locator('img');
      await expect(image).toHaveJSProperty('naturalWidth', 440);
      const url = await image.evaluate(img => (img as HTMLImageElement).src);
      const response = await request.get(url);
      await expect(response).toBeOK();
      expect(response.headers()['content-type']).toBe('image/jpeg');
      const expected = await readFile('../demo/fixtures/' + id + '.jpg');
      expect((await response.body()).equals(expected)).toBe(true);

      await card.click();
      const details = page.getByRole('dialog', { name: /Details for Stage Artist/ });
      await expect(details.locator('.detail-cover')).toHaveJSProperty('naturalWidth', 440);
      await expect(details.locator('.detail-cover')).toHaveJSProperty('src', url);
      await details.getByRole('button', { name: 'Close catalog details' }).click();
    }
  });

  test('Shows a Compact Two-Column Cover Grid on Mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    const gridButton = page.getByRole('button', { name: 'Cover Grid', exact: true });
    await expect(gridButton).toBeVisible();
    await gridButton.click();
    await expect(page.locator('.catalog-cover-grid')).toBeVisible();
    await expect(page.locator('.catalog-cover-grid-item')).toHaveCount(2);
    await expect(page.locator('.catalog-cover-grid')).toHaveCSS('grid-template-columns', /^\S+ \S+$/);
  });

  test('Loads More Catalog Albums When the Scroll Sentinel Is Reached', async ({ page }) => {
    const catalogItems = Array.from({ length: 51 }, (_, index) => ({
      id: index + 1, artist: `Scroll Artist ${index + 1}`, title: `Scroll Album ${index + 1}`, year: 2000 + index, country: 'US', label: 'Test Records', format: 'CD, Album',
      estimatedValue: null, notes: null, discogsId: 910000 + index, discogsUri: `/release/${910000 + index}`, catalogNumber: `SCROLL-${index + 1}`, barcode: null,
      mediaCondition: 'Very Good Plus (VG+)', valueLastCheckedAt: null, hasCover: false,
    }));
    await page.route(/\/api\/cds\?.*/, (route) => {
      const requestedPage = Number(new URL(route.request().url()).searchParams.get('page'));
      const start = (requestedPage - 1) * 50;
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: catalogItems.slice(start, start + 50), total: catalogItems.length, page: requestedPage, pageSize: 50 }) });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await expect(page.getByText('Scroll Album 1', { exact: true })).toBeVisible();
    const nextBatchRequest = page.waitForRequest((request) => request.url().includes('/api/cds?') && request.url().includes('page=2'));
    await page.getByTestId('collection-load-more-sentinel').scrollIntoViewIfNeeded();
    await nextBatchRequest;
    await expect(page.getByText('Scroll Album 51', { exact: true })).toBeVisible();
  });

  test('Closes the Catalog Details Menu When the Pointer Leaves It', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByText('Stage Album', { exact: true }).click();
    const detail = page.getByRole('dialog', { name: 'Details for Stage Artist — Stage Album' });
    const actions = detail.getByRole('button', { name: 'Actions for Stage Artist — Stage Album' });
    await actions.click();
    await expect(actions).toHaveAttribute('aria-expanded', 'true');
    await detail.getByRole('button', { name: 'Edit Release Data' }).hover();
    await expect(actions).toHaveAttribute('aria-expanded', 'true');
    await detail.getByRole('heading', { name: 'Stage Artist — Stage Album' }).hover();
    await expect(actions).toHaveAttribute('aria-expanded', 'false');
  });

  test('Blocks Repeat Catalog Saves Until the First Save Completes', async ({ page }) => {
    let saveRequests = 0;
    await page.route('**/api/cds', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      saveRequests += 1;
      await new Promise((resolve) => setTimeout(resolve, 350));
      await route.fulfill({
        contentType: 'application/json',
        status: 201,
        body: JSON.stringify({ id: 501, artist: 'Stage Mock Artist', title: 'Mocked CD Album', estimatedValue: 15, hasCover: false }),
      });
    });

    await page.goto('/');
    await page.getByPlaceholder('Artist').fill('Stage Mock Artist');
    await page.getByPlaceholder('Album Title').fill('Mocked CD Album');
    await page.getByRole('button', { name: 'Look Up', exact: true }).click();
    await page.getByText('Mocked CD Album', { exact: true }).click();
    await page.getByRole('button', { name: 'Edit & Add', exact: true }).click();
    const saveButton = page.getByRole('button', { name: 'Add to Catalog', exact: true });
    await saveButton.click();
    await expect(page.locator('.catalog-save-overlay')).toContainText('Saving catalog entry');
    await expect(saveButton).toBeDisabled();
    await expect(page.locator('.catalog-save-overlay')).toBeHidden();
    expect(saveRequests).toBe(1);
  });

  test('Shows a Save Error Dialog for a Duplicate Discogs Release', async ({ page }) => {
    await page.route('**/api/cds', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await route.fulfill({ contentType: 'application/json', status: 409, body: JSON.stringify({ error: 'This exact Discogs release is already in your catalog.' }) });
    });

    await page.goto('/');
    await page.getByPlaceholder('Artist').fill('Stage Mock Artist');
    await page.getByPlaceholder('Album Title').fill('Mocked CD Album');
    await page.getByRole('button', { name: 'Look Up', exact: true }).click();
    await page.getByText('Mocked CD Album', { exact: true }).click();
    await page.getByRole('button', { name: 'Edit & Add', exact: true }).click();
    await page.getByRole('button', { name: 'Add to Catalog', exact: true }).click();

    const dialog = page.getByRole('dialog', { name: 'Catalog save error' });
    await expect(dialog).toContainText('This exact Discogs release is already in your catalog.');
    await dialog.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(dialog).toBeHidden();
  });

  test('Blocks Repeat Catalog Detail Updates Until the First Save Completes', async ({ page }) => {
    let updateRequests = 0;
    await page.route(/\/api\/cds\?.*/, (route) => route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        items: [{
          id: 42, artist: 'Stage Artist', title: 'Stage Album', year: 2001, country: 'US', label: 'Stage Records', format: 'CD, Album',
          catalogNumber: 'STAGE-001', barcode: '000000000001', mediaCondition: 'Very Good Plus (VG+)', estimatedValue: 15,
          notes: 'Synthetic Stage fixture. Safe to reset.', hasCover: false,
        }], total: 1, page: 1, pageSize: 24,
      }),
    }));
    await page.route(/\/api\/cds\/\d+\/details$/, async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      updateRequests += 1;
      await new Promise((resolve) => setTimeout(resolve, 350));
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          id: 42, artist: 'Stage Artist', title: 'Stage Album', year: 2001, country: 'US', label: 'Stage Records', format: 'CD, Album',
          catalogNumber: 'STAGE-001', barcode: '000000000001', mediaCondition: 'Very Good Plus (VG+)', estimatedValue: 15,
          notes: 'Synthetic Stage fixture. Safe to reset.', hasCover: false,
        }),
      });
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByText('Stage Album', { exact: true }).click();
    await page.getByRole('dialog', { name: 'Details for Stage Artist — Stage Album' })
      .getByRole('button', { name: 'Actions for Stage Artist — Stage Album' }).click();
    await page.getByRole('button', { name: 'Edit Release Data', exact: true }).click();
    const saveButton = page.getByRole('button', { name: 'Save Details', exact: true });
    await saveButton.click();
    await expect(page.locator('.catalog-save-overlay')).toContainText('Updating catalog details');
    await expect(saveButton).toBeDisabled();
    await expect(page.locator('.catalog-save-overlay')).toBeHidden();
    expect(updateRequests).toBe(1);
  });
});

test('Catalog opens eBay only on request using the catalog number', async ({ page }) => {
  await page.addInitScript(() => {
    window.open = url => { document.body.dataset.externalSearch = String(url); return null; };
  });
  const lookups: string[] = [];
  page.on('request', request => { if (request.url().includes('/api/ebay/')) lookups.push(request.url()); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Catalog', exact: true }).click();
  await page.getByText('Stage Album', { exact: true }).click();
  const detail = page.getByRole('dialog', { name: /Details for Stage Artist/ });
  await detail.getByRole('button', { name: 'Search eBay', exact: true }).click();
  const destination = new URL(await page.locator('body').getAttribute('data-external-search') || '');
  expect(destination.hostname).toBe('www.ebay.com');
  expect(destination.searchParams.get('_nkw')).toBeTruthy();
  expect(lookups).toEqual([]);
});
