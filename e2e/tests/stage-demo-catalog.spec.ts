import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('Fictional catalog serves the correct covers, pricing and playable samples', { tag: '@demo-catalog' }, async ({ page, request }) => {
  const api = process.env.E2E_API_URL;
  const response = await request.get(`${api}/api/cds`);
  await expect(response).toBeOK();
  const { items, total } = await response.json();
  expect(total).toBe(9);

  for (const entry of items) {
    const artwork = await request.get(`${api}/api/cds/${entry.id}/cover`);
    await expect(artwork).toBeOK();
    expect(artwork.headers()['content-type']).toBe('image/jpeg');
    const expected = await readFile(path.resolve('../demo/fixtures', (entry.discogsId - 990000) + '.jpg'));
    expect((await artwork.body()).equals(expected)).toBe(true);

    const pricing = await request.get(`${api}/api/cds/${entry.id}/pricing`);
    await expect(pricing).toBeOK();
    expect(await pricing.json()).toMatchObject({ discogsId: entry.discogsId, currency: 'USD' });
    const tracklist = await request.get(`${api}/api/discogs/releases/${entry.discogsId}/tracklist`);
    await expect(tracklist).toBeOK();
    expect((await tracklist.json()).tracks.length).toBeGreaterThan(0);
  }

  await page.goto('/');
  await page.getByRole('button', { name: 'Catalog', exact: true }).click();
  await page.getByRole('button', { name: 'Cover Grid' }).click();
  const covers = page.locator('.catalog-cover-grid img');
  await expect(covers).toHaveCount(9);
  await expect.poll(() => covers.evaluateAll(images =>
    images.filter(image => (image as HTMLImageElement).naturalWidth > 0).length)).toBe(9);
  await page.getByText('Quiet Hours', { exact: true }).click();
  const detail = page.getByRole('dialog', { name: /Details for Mara Vale Trio/ });
  await expect(detail.locator('img.detail-cover')).toHaveJSProperty('naturalWidth', 414);
  await expect(detail).toContainText('$16.00');
  await detail.getByRole('button', { name: 'Show tracklist' }).click();
  await expect(page.locator('.track-local-action')).toHaveText([/Play$/, 'Find Local']);
  await page.locator('.track-local-action').first().click();
  await expect.poll(() => page.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
});
