import type { DiscogsReleaseContext } from '../discogs.js';
import { demoAlbum } from '../demo-catalog.js';
import { stageSimilarPrices } from '../stage-discogs-fixture.js';
import { similarPrices, rememberAlternatives } from '../pressing-prices.js';
import type { StageDiscogsReader } from '../stage-discogs-reader.js';
import axios from 'axios';
import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { getDiscogsPriceSuggestions, getDiscogsReleaseCatalogInfo, getDiscogsReleaseContext, getDiscogsReleaseImages, getDiscogsReleaseTracklist, searchDiscogsReleases } from '../discogs.js';
import { getMusicBrainzCatalogContext, searchMusicBrainz } from '../musicbrainz.js';
import { getEbayActiveListingStats, getEbaySoldListingStats } from '../ebay.js';
import type { CatalogEnrichmentService } from '../services/catalog-enrichment-service.js';
import type { DiscogsCoverLookupService } from '../services/discogs-cover-lookup-service.js';
import { getStageDiscogsCatalogInfo, getStageDiscogsContext, getStageDiscogsCover, getStageDiscogsImages, getStageDiscogsTracklist, searchStageDiscogsReleases } from '../stage-discogs-fixture.js';
import { getStageMusicBrainzCatalogContext, searchStageMusicBrainz } from '../stage-musicbrainz-fixture.js';

export function createReleaseIntegrationsRouter({
  prisma, catalogEnrichment, discogsCoverLookup, isStageEnvironment, manual = false, discogsToken,
  stageDiscogsReader, ebayClientId, ebayClientSecret, ebayMarketplaceId,
}: {
  prisma: Pick<PrismaClient, 'cdEntry'>;
  catalogEnrichment: CatalogEnrichmentService;
  discogsCoverLookup: DiscogsCoverLookupService;
  isStageEnvironment: boolean;
  manual?: boolean;
  discogsToken?: string;
  stageDiscogsReader?: StageDiscogsReader;
  ebayClientId?: string;
  ebayClientSecret?: string;
  ebayMarketplaceId: string;
}) {
  const router = Router();
  router.use('/api/discogs', (_req, res, next) => {
    if (!isStageEnvironment && !discogsToken) {
      return res.status(503).json({ code: 'DISCOGS_MISSING', error: 'Connect Discogs to use this feature.' });
    }
    next();
  });

  router.get('/api/discogs/search', async (req, res) => {
    const query = String(req.query.q || '').trim();
    const artist = String(req.query.artist || '').trim();
    const releaseTitle = String(req.query.title || '').trim();
    const catalogNumber = String(req.query.catno || '').trim();
    const barcode = String(req.query.barcode || '').trim();
    const cdOnly = req.query.format === 'CD';

    if (!query && !artist && !releaseTitle && !catalogNumber && !barcode) {
      res.json([]);
      return;
    }

    if (stageDiscogsReader) {
      try {
        res.json(await stageDiscogsReader.search({ query, artist, releaseTitle, catalogNumber, barcode, cdOnly }));
      } catch {
        res.status(502).json({ error: 'Stage live-read search failed. Check the Discogs credential and service availability.' });
      }
      return;
    }
    if (isStageEnvironment && !manual) {
      res.json(searchStageDiscogsReleases({ query, artist, title: releaseTitle, catalogNumber, barcode }));
      return;
    }

    try {
      const normalized = await searchDiscogsReleases(
        query,
        discogsToken,
        undefined,
        artist,
        releaseTitle,
        catalogNumber,
        barcode,
        true,
        cdOnly,
      );
      res.json(normalized);
    } catch (error) {
      if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
        return res.status(401).json({ code: 'DISCOGS_REJECTED', error: 'Discogs rejected the token. Check your connection settings.' });
      }
      res.status(502).json({ code: 'DISCOGS_UNAVAILABLE', error: 'Discogs is unavailable. Try again later.' });
    }
  });

  router.get('/api/musicbrainz/search', async (req, res) => {
    const artist = String(req.query.artist || '').trim();
    const album = String(req.query.album || '').trim();

    if (!artist && !album) {
      res.status(400).json({ error: 'Provide an artist or album title.' });
      return;
    }

    if (isStageEnvironment) {
      res.json(searchStageMusicBrainz({ artist, album }));
      return;
    }

    try {
      res.json(await searchMusicBrainz({ artist, album }));
    } catch (error) {
      console.error('MusicBrainz search failed:', error);
      res.status(502).json({ error: 'Unable to search MusicBrainz right now.' });
    }
  });

  router.get('/api/musicbrainz/context', async (req, res) => {
    const artist = String(req.query.artist || '').trim();
    const album = String(req.query.album || '').trim();
    if (!artist && !album) {
      res.status(400).json({ error: 'Provide an artist or album title.' });
      return;
    }

    if (isStageEnvironment) {
      res.json(getStageMusicBrainzCatalogContext({ artist, album }));
      return;
    }

    try {
      res.json(await getMusicBrainzCatalogContext({ artist, album }));
    } catch (error) {
      console.error('MusicBrainz context lookup failed:', error);
      res.status(502).json({ error: 'Unable to load MusicBrainz details right now.' });
    }
  });

  router.get('/api/discogs/releases/:id/cover', async (req, res) => {
    const releaseId = Number(req.params.id);
    if (!Number.isInteger(releaseId) || releaseId <= 0) {
      res.status(400).json({ error: 'A valid Discogs release ID is required.' });
      return;
    }

    if (isStageEnvironment && !manual) {
      res.json({ coverImage: getStageDiscogsCover(releaseId) });
      return;
    }

    if (!discogsToken) {
      res.json({ coverImage: null });
      return;
    }

    try {
      res.json({ coverImage: await discogsCoverLookup.getCover(releaseId) });
    } catch (error) {
      console.error('Discogs cover lookup failed:');
      res.status(502).json({ error: 'Unable to load cover art right now.' });
    }
  });

  router.get('/api/discogs/releases/:id/images', async (req, res) => {
    const releaseId = Number(req.params.id);
    if (!Number.isInteger(releaseId) || releaseId <= 0) {
      res.status(400).json({ error: 'A valid Discogs release ID is required.' });
      return;
    }
    if (isStageEnvironment && !manual) {
      const images = getStageDiscogsImages(releaseId);
      if (!images) {
        res.status(404).json({ error: 'Stage Discogs release not found.' });
        return;
      }
      res.json({ images });
      return;
    }
    if (!discogsToken) {
      res.status(503).json({ error: 'Discogs authentication is not configured.' });
      return;
    }
    try {
      res.json({ images: await getDiscogsReleaseImages(releaseId, discogsToken) });
    } catch (error) {
      console.error('Discogs image gallery lookup failed:');
      res.status(502).json({ error: 'Unable to load release images right now.' });
    }
  });

  router.get('/api/discogs/releases/:id/tracklist', async (req, res) => {
    const releaseId = Number(req.params.id);
    if (!Number.isInteger(releaseId) || releaseId <= 0) {
      res.status(400).json({ error: 'A valid Discogs release ID is required.' });
      return;
    }
    if (isStageEnvironment && !manual) {
      const tracks = getStageDiscogsTracklist(releaseId);
      if (!tracks) {
        res.status(404).json({ error: 'Stage Discogs release not found.' });
        return;
      }
      res.json({ tracks });
      return;
    }
    if (!discogsToken) {
      res.status(503).json({ error: 'Discogs authentication is not configured.' });
      return;
    }
    try {
      res.json({ tracks: await getDiscogsReleaseTracklist(releaseId, discogsToken) });
    } catch (error) {
      console.error('Discogs tracklist lookup failed:');
      res.status(502).json({ error: 'Unable to load the tracklist right now.' });
    }
  });

  router.get('/api/discogs/releases/:id/price-suggestions', async (req, res) => {
    const releaseId = Number(req.params.id);
    if (!Number.isInteger(releaseId) || releaseId <= 0) {
      res.status(400).json({ error: 'A valid Discogs release ID is required.' });
      return;
    }

    if (isStageEnvironment && !manual && !stageDiscogsReader) {
      const direct = demoAlbum(releaseId) ?? stageSimilarPrices(900122).find(option => option.id === releaseId);
      if (!direct) return res.json({ suggestions: [] });
      rememberAlternatives(releaseId, [direct]);
      return res.json({ suggestions: direct.suggestions, pricingSourceId: releaseId });
    }
    if (!stageDiscogsReader && !discogsToken) {
      res.status(503).json({ error: 'Discogs authentication is not configured.' });
      return;
    }

    try {
      const suggestions = await (stageDiscogsReader ? stageDiscogsReader.priceSuggestions(releaseId) : getDiscogsPriceSuggestions(releaseId, discogsToken));
      if (suggestions.length) rememberAlternatives(releaseId, [{ id: releaseId, suggestions }]);
      res.json({ suggestions, pricingSourceId: suggestions.length ? releaseId : null });
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        return res.status(401).json({ error: 'Discogs rejected the token. Check your connection settings.' });
      }
      res.status(502).json({ error: 'Discogs could not provide price suggestions. Complete Discogs Seller Settings if this continues.' });
    }
  });

  router.get('/api/discogs/releases/:id/similar-prices', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid release ID.' });
    if (isStageEnvironment && !manual && !stageDiscogsReader) {
      const alternatives = stageSimilarPrices(id);
      rememberAlternatives(id, alternatives);
      return res.json({ alternatives });
    }
    if (!stageDiscogsReader && !discogsToken) return res.status(503).json({ error: 'Discogs authentication is not configured.' });
    try {
      const alternatives = await (stageDiscogsReader ? stageDiscogsReader.similarPrices(id) : similarPrices(id, discogsToken!));
      rememberAlternatives(id, alternatives);
      return res.json({ alternatives });
    } catch {
      return res.status(502).json({ error: 'Could not check similar pressings. Try again.' });
    }
  });

  router.get('/api/discogs/releases/:id/catalog-info', async (req, res) => {
    const releaseId = Number(req.params.id);
    if (!Number.isInteger(releaseId) || releaseId <= 0) {
      res.status(400).json({ error: 'A valid Discogs release ID is required.' });
      return;
    }
    if (stageDiscogsReader) {
      try {
        res.json(await stageDiscogsReader.catalogInfo(releaseId));
      } catch {
        res.status(502).json({ error: 'Stage live-read could not load release metadata from Discogs.' });
      }
      return;
    }
    if (isStageEnvironment && !manual) {
      const info = getStageDiscogsCatalogInfo(releaseId);
      if (!info) {
        res.status(404).json({ error: 'Stage Discogs release not found.' });
        return;
      }
      res.json(info);
      return;
    }
    if (!discogsToken) {
      res.status(503).json({ error: 'Discogs authentication is not configured.' });
      return;
    }
    try {
      res.json(await getDiscogsReleaseCatalogInfo(releaseId, discogsToken));
    } catch (error) {
      console.error('Discogs release-label lookup failed:');
      res.status(502).json({ error: 'Discogs could not provide release label information right now.' });
    }
  });

  const contextRequests = new Map<number, Promise<DiscogsReleaseContext>>();

  router.get('/api/discogs/releases/:id/context', async (req, res) => {
    const releaseId = Number(req.params.id);
    const cdEntryId = Number(req.query.cdEntryId);
    if (!Number.isSafeInteger(releaseId) || releaseId <= 0) {
      return res.status(400).json({ error: 'A valid Discogs release ID is required.' });
    }

    try {
      const where = { id: cdEntryId, discogsId: releaseId };
      const entry = Number.isSafeInteger(cdEntryId) && cdEntryId > 0
        ? await prisma.cdEntry.findFirst({
          where, select: { artistSummary: true, discogsNotes: true, discogsNotesSource: true,
            discogsContextUpdatedAt: true, genre: true, style: true },
        }) : null;
      if (entry?.discogsContextUpdatedAt) {
        return res.json({
          artistProfile: entry.artistSummary, description: entry.discogsNotes,
          descriptionSource: entry.discogsNotesSource, genre: entry.genre, style: entry.style,
          checkedAt: entry.discogsContextUpdatedAt,
        });
      }

      let context: DiscogsReleaseContext;
      if (isStageEnvironment && !manual) {
        const fixture = getStageDiscogsContext(releaseId);
        if (!fixture) return res.status(404).json({ error: 'Stage Discogs release not found.' });
        context = fixture;
      } else {
        if (!discogsToken) return res.status(503).json({ error: 'Discogs authentication is not configured.' });
        let pending = contextRequests.get(releaseId);
        if (!pending) {
          pending = getDiscogsReleaseContext(releaseId, discogsToken).finally(() => contextRequests.delete(releaseId));
          contextRequests.set(releaseId, pending);
        }
        context = await pending;
      }

      const checkedAt = new Date();
      if (entry) {
        // A correction or a concurrent refresh may have changed this row during the lookup.
        await prisma.cdEntry.updateMany({
          where: { ...where, discogsContextUpdatedAt: entry.discogsContextUpdatedAt },
          data: {
            artistSummary: context.artistProfile, discogsNotes: context.description,
            discogsNotesSource: context.descriptionSource, discogsContextUpdatedAt: checkedAt,
            genre: context.genre, style: context.style,
          },
        });
      }
      return res.json({ ...context, checkedAt });
    } catch (error) {
      console.error('Discogs release context lookup failed:');
      return res.status(502).json({ error: 'Discogs could not provide release information right now.' });
    }
  });

  router.get('/api/ebay/active-listing-stats', async (req, res) => {
    const artist = String(req.query.artist || '').trim();
    const title = String(req.query.title || '').trim();
    const catalogNumber = String(req.query.catalogNumber || '').trim();
    if (!artist || !title) {
      res.status(400).json({ error: 'Artist and title are required for an eBay listing lookup.' });
      return;
    }

    if (!ebayClientId || !ebayClientSecret) {
      res.status(503).json({ error: 'eBay credentials are not configured.' });
      return;
    }

    try {
      res.json(await getEbayActiveListingStats(
        artist,
        title,
        catalogNumber || undefined,
        ebayClientId,
        ebayClientSecret,
        ebayMarketplaceId,
      ));
    } catch (error) {
      console.error('eBay active-listing lookup failed:', error);
      res.status(502).json({ error: 'eBay could not provide active listing prices right now.' });
    }
  });

  router.get('/api/ebay/sold-listing-stats', async (req, res) => {
    const artist = String(req.query.artist || '').trim();
    const title = String(req.query.title || '').trim();
    const catalogNumber = String(req.query.catalogNumber || '').trim();
    if (!artist || !title) {
      res.status(400).json({ error: 'Artist and title are required for an eBay sold-listing lookup.' });
      return;
    }

    if (!ebayClientId || !ebayClientSecret) {
      res.status(503).json({ error: 'eBay credentials are not configured.' });
      return;
    }

    try {
      res.json(await getEbaySoldListingStats(
        artist,
        title,
        catalogNumber || undefined,
        ebayClientId,
        ebayClientSecret,
        ebayMarketplaceId,
      ));
    } catch (error) {
      console.error('eBay sold-listing lookup failed:', error);
      res.status(502).json({ error: 'eBay could not provide sold-price history right now.' });
    }
  });

  return router;
}
