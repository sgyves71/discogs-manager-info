import { expect, test } from '@playwright/test';

const barcode = '0200000001018';
const title = 'Night Crossing';
const reissue = { discogsId: 900122, title, label: 'Breakwater Archive', catalogNumber: 'BWA-CD-014', barcode };

test('An empty estimate stays null when no pricing source is chosen', async ({ page, request }) => {
  await page.goto('/');
  await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'Look Up', exact: true }).click();
  const card = page.locator('.result-card').filter({ hasText: 'BWA-CD-014' });
  await card.click();
  await expect(card).toContainText('No pricing suggestions found');
  await card.getByRole('button', { name: 'Edit & Add' }).click();
  const form = page.locator('#catalog-entry-form');
  await expect(form.locator('input[type=number]')).toHaveValue('');
  const saved = page.waitForResponse(r => r.url().endsWith('/api/cds') && r.request().method() === 'POST');
  await form.getByRole('button', { name: 'Add to Catalog' }).click();
  const entry = await (await saved).json();
  try {
    expect(entry).toMatchObject({ discogsId: 900122, estimatedValue: null, estimatedValueIsManual: false });
    const api = process.env.E2E_API_URL;
    await request.patch(api + '/api/cds/' + entry.id + '/estimated-value', { data: { estimatedValue: 18.75 } });
    await page.reload();
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByText(title, { exact: true }).click();
    const detail = page.getByRole('dialog', { name: /Details for Harbor Signals/ });
    const pricing = detail.getByRole('region', { name: 'Discogs pricing' });
    await expect(pricing).toContainText('No pricing data set.');
    await pricing.getByRole('button', { name: 'Check prices for this release' }).click();
    await pricing.getByRole('button', { name: 'Use prices from #900121' }).click();
    await expect(pricing).toContainText('Prices from similar release #900121');
    await expect(detail).toContainText('$18.75');
    await page.reload();
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByText(title, { exact: true }).click();
    await expect(pricing).toContainText('Prices from similar release #900121');
    await expect(pricing).toContainText('9.25');
    const sorted = await request.get(api + '/api/cds?sort=suggested-price-desc');
    expect((await sorted.json()).items[0]).toMatchObject({ discogsId: 900122, suggestedPrice: 9.25, estimatedValue: 18.75 });
  } finally {
    await request.delete(`${process.env.E2E_API_URL}/api/cds/${entry.id}`);
  }
});

test('Distinguishes two CD pressings with one barcode and saves the selected release', async ({ page, request }) => {
  const api = process.env.E2E_API_URL;
  let entryId: number | undefined;
  try {
    await page.route('**/api/discogs/releases/900122/price-suggestions', route => route.fulfill({
      json: { suggestions: [
        { condition: 'Very Good (VG)', currency: 'USD', value: 24.7188 },
        { condition: 'Near Mint (NM or M-)', currency: 'USD', value: 32.3246 },
      ] },
    }));
    await page.goto('/');
    await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
    await page.getByRole('button', { name: 'Look Up', exact: true }).click();

    const results = page.locator('.result-card');
    await expect(results).toHaveCount(2);
    const original = results.filter({ hasText: 'BWCD-014' });
    const selected = results.filter({ hasText: 'BWA-CD-014' });
    await expect(original).toContainText('1994');
    await expect(original).toContainText('US');
    await expect(selected).toContainText('UK');
    await expect(results.getByRole('button', { name: 'Edit & Add' })).toHaveCount(0);
    await expect(original).not.toContainText('Breakwater Records');
    await original.click();
    await expect(original).toContainText('Breakwater Records');
    await expect(selected).toContainText('2004');
    await original.getByRole('button', { expanded: true }).press('Space');
    await expect(original.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await original.getByRole('button').press('Enter');
    await expect(original.getByRole('button', { expanded: true })).toBeVisible();
    await selected.click();
    await expect(original.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    await expect(selected).toContainText('Breakwater Archive');
    await expect(selected).toHaveClass(/selected/);
    await selected.getByRole('button', { name: 'Edit & Add', exact: true }).click();

    const form = page.locator('#catalog-entry-form');
    const notes = 'UK reissue with original booklet';
    const mediaCondition = 'Near Mint (NM or M-)';
    await expect(selected).toContainText('24.72');
    await expect(form.locator('input[type=number]')).toHaveValue('24.72');
    await form.locator('textarea').fill(notes);
    await form.locator('select').selectOption({ label: mediaCondition });
    await expect(form.locator('input[type=number]')).toHaveValue('32.32');
    await form.locator('input[type=number]').fill('18.75');
    await form.locator('select').selectOption({ label: 'Very Good (VG)' });
    await expect(form.locator('input[type=number]')).toHaveValue('18.75');
    await form.locator('select').selectOption({ label: mediaCondition });
    await expect(form.getByRole('button', { name: /Use Discogs suggestion.*32.32/ })).toBeVisible();
    await expect(form.locator('input[type=number]')).toHaveValue('18.75');

    const [created] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === '/api/cds' &&
        response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Add to Catalog', exact: true }).click(),
    ]);
    expect(created.status()).toBe(201);
    const entry = await created.json();
    entryId = entry.id;
    expect(entry).toMatchObject(reissue);

    await page.reload();
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByText(title, { exact: true }).click();
    const details = page.getByRole('dialog', { name: /Details for Harbor Signals/ });
    await expect(details).toContainText('Release #900122');
    await expect(details).toContainText(barcode);
    await expect(details).toContainText(notes);
    await expect(details).toContainText(mediaCondition);
    await expect(details).toContainText('$18.75');
    await expect(details.getByRole('link', { name: 'View on Discogs' }))
      .toHaveAttribute('href', 'https://www.discogs.com/release/900122');

    const saved = await request.get(`${api}/api/cds`, { params: { q: title } });
    await expect(saved).toBeOK();
    expect(await saved.json()).toMatchObject({ total: 1, items: [{
      id: entryId, ...reissue, notes, mediaCondition, estimatedValue: 18.75, estimatedValueIsManual: true,
    }] });
  } finally {
    if (entryId !== undefined) {
      const removed = await request.delete(`${api}/api/cds/${entryId}`);
      expect(removed.status()).toBe(204);
    }
  }
});

test('Finds and saves a CD without a barcode using its catalog number', async ({ page, request }) => {
  const api = process.env.E2E_API_URL;
  let entryId: number | undefined;
  try {
    await page.goto('/');
    await expect(page.getByPlaceholder('Barcode', { exact: true })).toHaveValue('');
    await page.getByRole('textbox', { name: 'Catalog Number', exact: true }).fill('BWCD-021');
    await page.getByRole('button', { name: 'Look Up', exact: true }).click();

    const result = page.locator('.result-card');
    await expect(result).toHaveCount(1);
    await expect(result).toContainText('Low Tide Sessions');
    await result.click();
    await expect(result).toContainText('Breakwater Records');
    await expect(result).toContainText('BWCD-021');
    await expect(result).not.toContainText('Barcode:');
    await result.getByRole('button', { name: 'Edit & Add', exact: true }).click();

    const [response] = await Promise.all([
      page.waitForResponse((candidate) => new URL(candidate.url()).pathname === '/api/cds' &&
        candidate.request().method() === 'POST'),
      page.getByRole('button', { name: 'Add to Catalog', exact: true }).click(),
    ]);
    expect(response.status()).toBe(201);
    const entry = await response.json();
    entryId = entry.id;

    const saved = await request.get(`${api}/api/cds`, { params: { q: 'BWCD-021' } });
    await expect(saved).toBeOK();
    expect(await saved.json()).toMatchObject({
      total: 1,
      items: [{ id: entryId, discogsId: 900123, title: 'Low Tide Sessions', catalogNumber: 'BWCD-021', barcode: null }],
    });
  } finally {
    if (entryId !== undefined) {
      const removed = await request.delete(`${api}/api/cds/${entryId}`);
      expect(removed.status()).toBe(204);
    }
  }
});

test('Manual selection dismisses the offer for the search and labels only confirmed misses', async ({ page }) => {
  await page.route('**/900121/price-suggestions', route => route.fulfill({ json: { suggestions: [] } }));
  await page.goto('/');
  await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
  const search = page.getByRole('button', { name: 'Look Up', exact: true });
  await search.click();
  const uk = page.locator('.result-card').filter({ hasText: 'BWA-CD-014' });
  const us = page.locator('.result-card').filter({ hasText: 'BWCD-014' });
  await uk.click();
  await uk.getByRole('button', { name: 'Choose manually' }).click();
  await us.click();
  await expect(us).toContainText('No pricing suggestions found');
  await expect(uk.locator('.result-pricing')).toHaveText('No pricing suggestions');
  await expect(page.getByRole('button', { name: 'Check remaining pressings' })).toHaveCount(0);
  await search.click();
  await uk.click();
  await expect(uk.getByRole('button', { name: 'Choose manually' })).toBeVisible();
});

test('Checks remaining pressings once and shows the VG value on collapsed cards', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('/price-suggestions')) calls.push(request.url());
  });
  await page.goto('/');
  await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'Look Up', exact: true }).click();
  const uk = page.locator('.result-card').filter({ hasText: 'BWA-CD-014' });
  const us = page.locator('.result-card').filter({ hasText: 'BWCD-014' });
  await uk.click();
  await uk.getByRole('button', { name: 'Check remaining pressings' }).click();
  await expect(page.getByText(/Check complete/)).toBeVisible();
  await expect(page.locator('.result-summary[aria-expanded="true"]')).toHaveCount(0);
  await expect(uk.locator('.result-pricing')).toHaveText('No pricing suggestions');
  await expect(us.locator('.result-pricing')).toHaveText('VG Value: $9.25');
  await us.click();
  await expect(us).toContainText('9.25');
  await expect(uk.locator('.result-pricing')).toHaveText('No pricing suggestions');
  await page.locator('#catalog-entry-form select').selectOption({ label: 'Very Good Plus (VG+)' });
  await us.getByRole('button', { expanded: true }).click();
  await expect(us.locator('.result-pricing')).toHaveText('VG Value: $9.25');
  expect(calls).toHaveLength(2);
});

test('A failed batch lookup stays unmarked and can be retried', async ({ page }) => {
  let calls = 0;
  await page.route('**/900121/price-suggestions', route => {
    calls++;
    return calls < 3 ? route.fulfill({ status: 502, json: { error: 'Unavailable' } }) : route.continue();
  });
  await page.goto('/');
  await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'Look Up', exact: true }).click();
  const uk = page.locator('.result-card').filter({ hasText: 'BWA-CD-014' });
  const us = page.locator('.result-card').filter({ hasText: 'BWCD-014' });
  await uk.click();
  await uk.getByRole('button', { name: 'Check remaining pressings' }).click();
  await expect(page.getByText(/1 failed/)).toBeVisible();
  await expect(us.locator('.result-pricing')).toHaveCount(0);
  await us.click();
  await us.getByRole('button', { name: 'Retry' }).click();
  await expect(us).toContainText('9.25');
});

test('A full price check reveals all pages and countries with every card collapsed', async ({ page }) => {
  await page.route('**/api/discogs/search?**', route => route.fulfill({ json:
    Array.from({ length: 21 }, (_, index) => ({
      id: 910000 + index, artist: 'Harbor Signals', title, year: 1990 + index,
      country: index === 0 ? 'UK' : 'US', catalogNumber: 'CD-' + index,
    })),
  }));
  await page.route('**/price-suggestions', route => route.fulfill({ json: { suggestions: [] } }));
  await page.goto('/');
  await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'Look Up', exact: true }).click();
  const cards = page.locator('.result-card');
  await expect(cards).toHaveCount(20);
  await page.getByRole('combobox', { name: 'Filter search results by country' }).selectOption('UK');
  await cards.first().click();
  await page.getByRole('button', { name: 'Check remaining pressings' }).click();
  await expect(page.getByText(/Check complete/)).toBeVisible();
  await expect(cards).toHaveCount(21);
  await expect(page.locator('.result-summary[aria-expanded="true"]')).toHaveCount(0);
  await expect(page.locator('.result-pricing')).toHaveCount(21);
});
