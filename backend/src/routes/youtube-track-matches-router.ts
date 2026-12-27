import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function createYouTubeTrackMatchesRouter(prisma: Pick<PrismaClient, 'youTubeTrackMatch'>) {
  const router = Router();

  router.get('/:id/youtube-track-matches', async (req, res) => {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'A valid catalog entry ID is required.' });
      return;
    }
    res.json({ matches: await prisma.youTubeTrackMatch.findMany({ where: { cdEntryId: entryId } }) });
  });

  router.put('/:id/youtube-track-matches', async (req, res) => {
    const entryId = Number(req.params.id);
    const { trackKey, videoId, videoTitle, videoUrl } = req.body ?? {};
    if (!Number.isInteger(entryId) || entryId <= 0 || !isNonEmptyString(trackKey)
      || !isNonEmptyString(videoId) || !isNonEmptyString(videoTitle) || !isNonEmptyString(videoUrl)) {
      res.status(400).json({ error: 'A catalog entry, track, and video details are required.' });
      return;
    }
    try {
      const selection = {
        videoId: videoId.trim(),
        videoTitle: videoTitle.trim(),
        videoUrl: videoUrl.trim(),
      };
      const match = await prisma.youTubeTrackMatch.upsert({
        where: { cdEntryId_trackKey: { cdEntryId: entryId, trackKey: trackKey.trim() } },
        create: { cdEntryId: entryId, trackKey: trackKey.trim(), ...selection },
        update: { ...selection, selectedAt: new Date() },
      });
      res.json(match);
    } catch (error) {
      console.error('YouTube track-match save failed:', error);
      res.status(404).json({ error: 'Catalog entry not found.' });
    }
  });

  return router;
}
