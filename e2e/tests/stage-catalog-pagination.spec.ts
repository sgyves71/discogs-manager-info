import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('Catalog pages return each matching CD once, in artist and title order', async ({ request }) => {
  const api = process.env.E2E_API_URL;
  const batch = randomUUID();
  const createdIds: number[] = [];

  // Two artists, with the second artist's albums split across the page boundary.
  const albums = [
    ...['Aerial', 'Blue Hour', 'Coastline', 'Dawn', 'Echo', 'Ferry', 'Glass', 'Harbor', 'Island', 'Jetty']
      .map(title => ({ artist: 'Harbor Signals', title })),
    ...['Afterglow', 'Northbound', 'Still Water'].map(title => ({ artist: 'Quiet Meridian', title })),
  ];

  try {
    // Insert in reverse order so the test can distinguish sorting from insertion order.
    for (const album of [...albums].reverse()) {
      const response = await request.post(`${api}/api/cds`, {
        data: { ...album, format: 'CD, Album', catalogNumber: `${batch}-${createdIds.length}` },
      });
      expect(response.status()).toBe(201);
      const { id } = await response.json();
      createdIds.push(id);
    }

    const returnedIds: number[] = [];
    for (const page of [1, 2, 3]) {
      const response = await request.get(`${api}/api/cds`, {
        params: { q: batch, page, pageSize: 12 },
      });
      await expect(response).toBeOK();
      const result = await response.json();
      expect(result).toMatchObject({ page, pageSize: 12, total: albums.length });
      const start = (page - 1) * 12;
      expect(result.items).toMatchObject(albums.slice(start, start + 12));
      for (const item of result.items) returnedIds.push(item.id);
    }

    // Compare identities as well as display text. A repeated ID means another CD went missing.
    expect(returnedIds).toEqual([...createdIds].reverse());
  } finally {
    const deletions = await Promise.all(createdIds.map(id => request.delete(`${api}/api/cds/${id}`)));
    for (const response of deletions) expect(response.status()).toBe(204);
  }
});
