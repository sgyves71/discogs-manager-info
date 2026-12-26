import assert from 'node:assert/strict';
import test from 'node:test';
import axios from 'axios';
import { findYouTubeMatches } from '../src/youtube.js';

for (const [track, encoded, query] of [
  ["She's Got Balls", 'She&#39;s Got Balls', 'acdc shes got balls'],
  ['Soul Stripper', 'Soul Stripper', 'acdc soul stripper'],
]) {
  test(`YouTube ranks the artist topic recording for ${track} ahead of fan and live versions`, async (t) => {
    const results = [
      { title: `AC/DC fans.net House Band: ${encoded}`, channelTitle: 'House Band' },
      { title: `ACDC - ${encoded} - Live`, channelTitle: 'Concert Archive' },
      { title: encoded, channelTitle: 'AC/DC - Topic' },
      { title: encoded, channelTitle: 'Another Artist' },
    ];
    t.mock.method(axios, 'get', async (url: string, config: { params: { q: string } }) => {
      if (url.endsWith('/search')) {
        assert.equal(config.params.q, query);
        return { data: { items: results.map((snippet, index) => ({ id: { videoId: String(index) }, snippet })) } };
      }
      return { data: { items: results.map((_, index) => ({
        id: String(index), status: { embeddable: index !== 2 }, contentDetails: { duration: 'PT5M' },
      })) } };
    });
    const matches = await findYouTubeMatches('AC/DC', 'High Voltage', track, 300, 'test-key');
    assert.equal(matches[0].title, track);
    assert.equal(matches[0].channelTitle, 'AC/DC - Topic');
    assert.equal(matches[0].embeddable, false);
    assert.ok(matches.some(match => match.videoId === '1'));
    assert.ok(!matches.some(match => match.videoId === '3'));
  });
}
