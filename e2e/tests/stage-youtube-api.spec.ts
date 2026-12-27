import { expect, test } from '@playwright/test';

test('keeps one saved video per track without a YouTube API key', async ({ request }) => {
  const api = process.env.E2E_API_URL;
  const catalog = await request.get(`${api}/api/cds`, { params: { q: 'Stage Album' } });
  await expect(catalog).toBeOK();
  const { items } = await catalog.json();
  const entry = items.find((item: { title: string }) => item.title === 'Stage Album');
  expect(entry).toBeDefined();
  const url = `${api}/api/cds/${entry.id}/youtube-track-matches`;
  const trackKey = '9|Saved choice';

  const search = await request.get(`${api}/api/youtube/best-match`, {
    params: { artist: 'Stage Artist', album: 'Stage Album', track: 'Saved choice' },
  });
  expect(search.status()).toBe(503);

  const invalid = await request.put(url, {
    data: { trackKey, videoId: 123, videoTitle: 'Saved choice', videoUrl: 'https://www.youtube.com/watch?v=fixture0006' },
  });
  expect(invalid.status()).toBe(400);

  for (const videoId of ['fixture0006', 'fixture0007']) {
    const response = await request.put(url, {
      data: { trackKey, videoId, videoTitle: 'Saved choice', videoUrl: `https://www.youtube.com/watch?v=${videoId}` },
    });
    await expect(response).toBeOK();
  }
  const saved = await request.get(url);
  await expect(saved).toBeOK();
  const { matches } = await saved.json();
  expect(matches.filter((match: { trackKey: string }) => match.trackKey === trackKey))
    .toMatchObject([{ trackKey, videoId: 'fixture0007' }]);
});
