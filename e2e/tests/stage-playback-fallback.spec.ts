import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

async function openTracklist(page: Page, title: string, position = '1') {
  await page.route('**/api/discogs/releases/900001/tracklist', route => route.fulfill({
    json: { tracks: [{ position, title }] },
  }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Catalog', exact: true }).click();
  await page.getByText('Stage Album', { exact: true }).click();
  await page.getByRole('button', { name: 'Show tracklist' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tracklist for Stage Album' });
  await expect(dialog.locator('.track-local-action')).toBeVisible();
  return dialog;
}

test('offers a track search when the library has no match', async ({ page, context }) => {
  const tracklist = await openTracklist(page, "She's Got Balls! (Live) & More");
  await tracklist.getByRole('button', { name: 'Find Local' }).click();
  const dialog = page.getByRole('dialog', { name: 'Personal music match not found' });
  await expect(dialog.getByRole('button', { name: 'Make Manual Match' })).toBeVisible();
  await context.route('https://www.youtube.com/**', route => route.fulfill({ body: 'Search intercepted' }));
  const [popup] = await Promise.all([
    context.waitForEvent('page'),
    dialog.getByRole('button', { name: 'Search YouTube' }).click(),
  ]);
  await popup.waitForURL('https://www.youtube.com/**');
  expect(new URL(popup.url()).searchParams.get('search_query')).toBe('Stage Artist Stage Album Shes Got Balls Live More');
});

test('saves a chosen YouTube candidate for the missing track', async ({ page, context }) => {
  const video = { embeddable: false, videoId: 'fixture0001', title: 'Stage Artist - Missing Track',
    watchUrl: 'https://www.youtube.com/watch?v=fixture0001', durationSeconds: 180 };
  await page.route('**/api/youtube/best-match?*', route => route.fulfill({ json: { videos: [video] } }));
  await context.route('https://www.youtube.com/**', route => route.fulfill({ body: 'YouTube intercepted' }));
  const tracklist = await openTracklist(page, 'Missing Track');
  await tracklist.getByRole('button', { name: 'Find Local' }).click();
  const dialog = page.getByRole('dialog', { name: 'Personal music match not found' });
  const [lookup] = await Promise.all([
    page.waitForResponse(response => response.url().includes('/api/youtube/best-match?')),
    dialog.getByRole('button', { name: 'Find YouTube Matches' }).click(),
  ]);
  const params = new URL(lookup.url()).searchParams;
  expect(Object.fromEntries(params)).toMatchObject({ artist: 'Stage Artist', album: 'Stage Album', track: 'Missing Track' });
  await expect(tracklist.getByText(video.title, { exact: true })).toBeVisible();
  const [watchPage, saved] = await Promise.all([
    context.waitForEvent('page'),
    page.waitForResponse(response => response.url().endsWith('/youtube-track-matches') && response.request().method() === 'PUT'),
    tracklist.getByRole('link', { name: 'Save & Open on YouTube' }).click(),
  ]);
  await watchPage.waitForURL(video.watchUrl);
  expect(saved.ok()).toBe(true);
  await expect(tracklist.locator('iframe')).toHaveCount(0);
  await watchPage.close();
  const reopened = await openTracklist(page, 'Missing Track');
  const play = reopened.getByRole('link', { name: 'Play on YouTube' });
  await expect(play).toHaveAttribute('href', video.watchUrl);
  const [replay] = await Promise.all([context.waitForEvent('page'), play.click()]);
  await replay.waitForURL(video.watchUrl);
  await expect(reopened.locator('iframe')).toHaveCount(0);
});

test('opens the selected recording externally regardless of embed eligibility', async ({ page, context }) => {
  const videos = [
    { videoId: 'fixture0002', title: 'Studio recording', embeddable: true },
    { videoId: 'fixture0003', title: 'Live recording', embeddable: false },
  ].map(video => ({ ...video, watchUrl: `https://www.youtube.com/watch?v=${video.videoId}` }));
  await page.route('**/api/youtube/best-match?*', route => route.fulfill({ json: { videos } }));
  await context.route('https://www.youtube.com/**', route => route.fulfill({ body: 'YouTube intercepted' }));
  const tracklist = await openTracklist(page, 'Unmatched Track');
  await tracklist.getByRole('button', { name: 'Find Local' }).click();
  await page.getByRole('dialog', { name: 'Personal music match not found' }).getByRole('button', { name: 'Find YouTube Matches' }).click();
  const choices = tracklist.getByRole('link', { name: 'Save & Open on YouTube' });
  await expect(choices).toHaveCount(2);
  await expect(choices.nth(1)).toHaveAttribute('href', videos[1].watchUrl);
  const [popup] = await Promise.all([context.waitForEvent('page'), choices.first().click()]);
  await popup.waitForURL(videos[0].watchUrl);
  await expect(tracklist.getByRole('link', { name: 'Play on YouTube' })).toHaveAttribute('href', videos[0].watchUrl);
  await expect(tracklist.locator('iframe')).toHaveCount(0);
});

test('offers a search when the local lookup fails', async ({ page }) => {
  await page.route('**/api/music-library/matches/find?*', route => route.abort('connectionfailed'));
  const tracklist = await openTracklist(page, 'Stage Song Two');
  await tracklist.getByRole('button', { name: 'Find Local' }).click();
  const dialog = page.getByRole('dialog', { name: 'Personal music match not found' });
  await expect(dialog.getByRole('button', { name: 'Search YouTube' })).toBeVisible();
  await expect(dialog).toContainText('Stage Song Two');
});

test('offers an album search when there are no playable tracks', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Catalog', exact: true }).click();
  await page.getByText('Zeta Album', { exact: true }).click();
  await page.getByRole('button', { name: 'Play album' }).click();
  const dialog = page.getByRole('dialog', { name: 'Local album playback unavailable' });
  await expect(dialog.getByRole('link', { name: 'Search YouTube' })).toHaveAttribute(
    'href', 'https://www.youtube.com/results?search_query=Stage%20Artist%20Zeta%20Album',
  );
});

const fixtureFolder = path.resolve(__dirname, '../fixtures/music/Stage Artist/Stage Album');
const fixtureFile = path.join(fixtureFolder, '01 - Stage Song One.mp3');

async function connectLocalCopy() {
  // Two seconds of silent PCM exercise Chromium's actual audio decoder.
  const wav = Buffer.alloc(44 + 32000);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  await mkdir(fixtureFolder, { recursive: true });
  await writeFile(fixtureFile, wav, { flag: 'wx' });
  return wav;
}

test('recovers from a missing indexed file and replays the saved video without searching again', async ({ page, context }) => {
  await connectLocalCopy();
  // Remove the file after the tracklist check to simulate a disconnect before Play.
  const tracklist = await openTracklist(page, 'Stage Song One', '2').finally(() => unlink(fixtureFile));
  const player = page.locator('.local-audio-player');
  await test.step('Confirm the missing file returns 404 and offers a search', async () => {
    const stream = page.waitForResponse(response => response.url().endsWith('/stream'));
    await tracklist.getByRole('button', { name: 'Play' }).click();
    expect((await stream).status()).toBe(404);
    await expect(player.getByRole('link', { name: 'Search YouTube' })).toHaveAttribute(
      'href', 'https://www.youtube.com/results?search_query=Stage%20Artist%20Stage%20Album%20Stage%20Song%20One',
    );
  });

  const video = { videoId: 'fixture0004', title: 'Stage Song One', embeddable: false,
    watchUrl: 'https://www.youtube.com/watch?v=fixture0004' };
  const searches: string[] = [];
  // Only the search and external page are simulated. Stage handles the save and reload.
  await page.route('**/api/youtube/best-match?*', route => {
    searches.push(new URL(route.request().url()).searchParams.get('track') ?? '');
    return route.fulfill({ json: { videos: [video] } });
  });
  await context.route('https://www.youtube.com/**', route => route.fulfill({ body: 'YouTube intercepted' }));
  await test.step('Choose a video and wait for Stage to save it', async () => {
    await player.getByRole('button', { name: 'Close audio player' }).click();
    await tracklist.getByRole('button', { name: 'More options for Stage Song One' }).click();
    await tracklist.getByRole('button', { name: 'Find YouTube Matches' }).click();
    const [first] = await Promise.all([
      context.waitForEvent('page'),
      tracklist.getByRole('link', { name: 'Save & Open on YouTube' }).click(),
    ]);
    await first.waitForURL(video.watchUrl);
    await expect(tracklist.getByText('Saved match: Stage Song One')).toBeVisible();
    await first.close();
  });

  await test.step('Reopen the album and play the saved video without a second search', async () => {
    const reopened = await openTracklist(page, 'Stage Song One', '2');
    const [replay] = await Promise.all([
      context.waitForEvent('page'),
      reopened.getByRole('link', { name: 'Play on YouTube' }).click(),
    ]);
    await replay.waitForURL(video.watchUrl);
    await replay.close();
    expect(searches).toEqual(['Stage Song One']);
  });

  await test.step('Restore local playback and keep the saved video as a fallback', async () => {
    await connectLocalCopy();
    try {
      const restored = await openTracklist(page, 'Stage Song One', '2');
      await expect(restored.getByRole('button', { name: 'Play' })).toBeVisible();
      await restored.getByRole('button', { name: 'More options for Stage Song One' }).click();
      const saved = restored.getByRole('link', { name: 'Saved YouTube Playback' });
      await expect(saved).toHaveAttribute('href', video.watchUrl);
      const [manual] = await Promise.all([context.waitForEvent('page'), saved.click()]);
      await manual.waitForURL(video.watchUrl);
      await manual.close();
      await unlink(fixtureFile);
      await restored.getByRole('button', { name: 'Play' }).click();
      await expect(page.locator('.local-audio-player').getByRole('link', { name: 'Saved YouTube Playback' }))
        .toHaveAttribute('href', video.watchUrl);
    } finally {
      await unlink(fixtureFile).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
  });
});

test('plays an available stream without prompting for YouTube', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('Storage unavailable'); } });
  });
  const wav = await connectLocalCopy();
  await page.route('**/api/music-library/tracks/*/stream', route => route.fulfill({ contentType: 'audio/wav', body: wav }));
  const tracklist = await openTracklist(page, 'Stage Song One').finally(() => unlink(fixtureFile));
  await tracklist.getByRole('button', { name: 'Play' }).click();
  const player = page.locator('.local-audio-player');
  await expect.poll(() => player.locator('audio').evaluate(audio => (audio as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
  await expect(player.getByRole('link', { name: 'Search YouTube' })).toHaveCount(0);
});

test('checks the album once and chooses playback independently for each track', async ({ page }) => {
  let releaseCheck!: () => void;
  const pending = new Promise<void>(resolve => { releaseCheck = resolve; });
  let checks = 0;
  // Pause the real request so the loading state is observable without a timed delay.
  await page.route('**/personal-track-matches/sync', async route => {
    checks++;
    await pending;
    await route.continue();
  });
  await page.route('**/api/discogs/releases/900001/tracklist', route => route.fulfill({
    json: { tracks: [
      { position: '1', title: 'Stage Song One' },
      { position: '2', title: 'Stage Song Two' },
      { position: '3', title: 'Unripped Song' },
    ] },
  }));
  const saved = { trackKey: '2|Stage Song Two', videoId: 'fixture0005', videoTitle: 'Stage Song Two' };
  await page.route('**/youtube-track-matches', route => route.fulfill({ json: { matches: [saved] } }));
  await connectLocalCopy();
  try {
    await page.goto('/');
    await page.getByRole('button', { name: 'Catalog', exact: true }).click();
    await page.getByText('Stage Album', { exact: true }).click();
    await page.getByRole('button', { name: 'Show tracklist' }).click();
    const dialog = page.getByRole('dialog', { name: 'Tracklist for Stage Album' });
    await expect(dialog.getByRole('status')).toHaveText('Checking local copies...');
    await expect(dialog.locator('.track-local-action')).toHaveCount(0);
    releaseCheck();
    await expect(dialog.locator('.track-local-action')).toHaveText([/Play$/, 'Play on YouTube', 'Find Local']);
    expect(checks).toBe(1);
  } finally {
    releaseCheck();
    await unlink(fixtureFile);
  }
});
