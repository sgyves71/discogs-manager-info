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
  await expect(card).toContainText('No pricing data for this release');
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

test('Uses a similar pressing for pricing without replacing the selected CD', async ({ page, request }) => {
  await page.goto('/');
  await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'Look Up', exact: true }).click();
  const card = page.locator('.result-card').filter({ hasText: 'BWA-CD-014' });
  await card.click();
  await expect(card).toContainText('No pricing data for this release');
  await page.route('**/similar-prices', async route => {
    await page.waitForTimeout(300);
    await route.continue();
  });
  await card.getByRole('button', { name: /Find similar/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Fetching value estimates' })).toBeVisible();
  await expect(card).toContainText('9.25');
  await card.getByRole('button', { name: 'Use prices from #900121' }).click();
  await card.getByRole('button', { name: 'Edit & Add' }).click();
  const form = page.locator('#catalog-entry-form');
  await expect(form.locator('input[type=number]')).toHaveValue('9.25');
  await expect(form).toContainText('900121');
  const saved = page.waitForResponse(r => r.url().endsWith('/api/cds') && r.request().method() === 'POST');
  await form.getByRole('button', { name: 'Add to Catalog' }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const entry = await response.json();
  try {
    expect(entry).toMatchObject({ discogsId: 900122, estimatedValue: 9.25 });
    expect(response.request().postDataJSON()).toMatchObject({ pricingSourceId: 900121 });
  } finally {
    await request.delete(`${process.env.E2E_API_URL}/api/cds/${entry.id}`);
  }
});

test('Switches to the priced pressing and saves its own release ID', async ({ page, request }) => {
  await page.goto('/');
  await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'Look Up', exact: true }).click();
  const card = page.locator('.result-card').filter({ hasText: 'BWA-CD-014' });
  await card.click();
  await card.getByRole('button', { name: /Find similar/ }).click();
  await card.getByRole('button', { name: 'Switch to release #900121' }).click();
  const selected = page.locator('.result-card.selected');
  await expect(selected).toContainText('BWCD-014');
  await selected.getByRole('button', { name: 'Edit & Add' }).click();
  const form = page.locator('#catalog-entry-form');
  await expect(form.locator('input[type=number]')).toHaveValue('9.25');
  const saved = page.waitForResponse(r => r.url().endsWith('/api/cds') && r.request().method() === 'POST');
  await form.getByRole('button', { name: 'Add to Catalog' }).click();
  const response = await saved;
  expect(response.status()).toBe(201);
  const entry = await response.json();
  try {
    expect(entry).toMatchObject({ discogsId: 900121, estimatedValue: 9.25 });
  } finally {
    await request.delete(`${process.env.E2E_API_URL}/api/cds/${entry.id}`);
  }
});

test('Shows saved pricing before expansion and checks only the selected pressing', async ({ page }) => {
  const priceRequests: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('/price-suggestions')) priceRequests.push(request.url());
  });
  await page.goto('/');
  await page.getByPlaceholder('Barcode', { exact: true }).fill(barcode);
  await page.getByRole('button', { name: 'Look Up', exact: true }).click();
  const cards = page.locator('.result-card');
  await expect(cards.filter({ hasText: 'BWA-CD-014' })).toContainText('Prices from a similar pressing');
  const original = cards.filter({ hasText: 'BWCD-014' });
  await expect(original).toContainText('Prices saved');
  expect(priceRequests).toHaveLength(0);
  await original.click();
  await expect(original).toContainText('9.25');
  expect(priceRequests).toHaveLength(1);
  expect(priceRequests[0]).toContain('/900121/price-suggestions');
});
