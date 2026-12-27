import { Router } from 'express';
import { findYouTubeMatches, isYouTubeEmbeddable } from '../youtube.js';

export function createYouTubeRouter(youtubeApiKey?: string) {
  const router = Router();

  router.get('/embeddability/:videoId', async (req, res) => {
    const videoId = req.params.videoId;
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      res.status(400).json({ error: 'Invalid YouTube video ID.' });
      return;
    }
    if (!youtubeApiKey) {
      res.status(503).json({ error: 'YouTube playback status is unavailable.' });
      return;
    }
    try {
      res.json({ embeddable: await isYouTubeEmbeddable(videoId, youtubeApiKey) });
    } catch {
      res.status(502).json({ error: 'Unable to check YouTube playback status.' });
    }
  });

  router.get('/best-match', async (req, res) => {
    const artist = String(req.query.artist || '').trim();
    const album = String(req.query.album || '').trim();
    const track = String(req.query.track || '').trim();
    const trackDurationSeconds = Number(req.query.durationSeconds);
    if (!artist || !album || !track) {
      res.status(400).json({ error: 'Artist, album, and track are required for a YouTube match.' });
      return;
    }
    if (!youtubeApiKey) {
      res.status(503).json({ error: 'YouTube matching is unavailable. Choose Search YouTube in the track menu instead.' });
      return;
    }
    try {
      res.json({ videos: await findYouTubeMatches(
        artist,
        album,
        track,
        Number.isFinite(trackDurationSeconds) && trackDurationSeconds > 0 ? trackDurationSeconds : null,
        youtubeApiKey,
      ) });
    } catch (error) {
      console.error('YouTube best-match lookup failed:', error instanceof Error ? error.message : 'Unknown error');
      res.status(502).json({ error: 'YouTube could not find a playable match right now.' });
    }
  });

  return router;
}
