import { expect, test } from '@playwright/test';

test('Catalog API Returns a Paginated Collection Envelope', async ({ request }) => {
  const response = await request.get(`${process.env.E2E_API_URL || 'http://localhost:3100'}/api/cds?page=1&pageSize=12`);
  await expect(response).toBeOK();
  const payload = await response.json() as { items?: unknown[]; total?: number; page?: number; pageSize?: number };
  expect(Array.isArray(payload.items)).toBe(true);
  expect(payload.page).toBe(1);
  expect(payload.pageSize).toBe(12);
  expect(typeof payload.total).toBe('number');
});

test('Enforces the minimum page size and preserves the total on an empty page', async ({ request }) => {
  const url = `${process.env.E2E_API_URL}/api/cds?pageSize=1`;
  const first = await request.get(`${url}&page=1`);
  const second = await request.get(`${url}&page=2`);

  await expect(first).toBeOK();
  await expect(second).toBeOK();

  const pageOne = await first.json();
  const pageTwo = await second.json();

  expect(pageOne.pageSize).toBe(12);
  expect(pageOne.items).toHaveLength(Math.min(pageOne.total, pageOne.pageSize));
  expect(pageTwo).toMatchObject({
    page: 2,
    pageSize: 12,
    total: pageOne.total,
  });

  const remaining = Math.max(0, pageOne.total - pageOne.pageSize);
  expect(pageTwo.items).toHaveLength(Math.min(remaining, pageOne.pageSize));
});
