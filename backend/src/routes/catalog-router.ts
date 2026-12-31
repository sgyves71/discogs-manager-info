import { pricedPage } from '../services/catalog-pricing.js';
import { pricingSnapshot } from '../pressing-prices.js';
import { getMusicBrainzCatalogContext } from '../musicbrainz.js';
import { getStageMusicBrainzCatalogContext } from '../stage-musicbrainz-fixture.js';
import { Router } from 'express';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { cleanDiscogsText, getDiscogsReleaseCatalogInfo, stripDiscogsArtistDisambiguator } from '../discogs.js';
import { isDirectory, pathIsWithinRoot } from '../music-library.js';
import type { CatalogEnrichmentService } from '../services/catalog-enrichment-service.js';
import { catalogArtistSortName } from '../services/catalog-text.js';
import type { LocalAlbumArtService } from '../services/local-album-art-service.js';

const duplicateReleaseError = 'This exact Discogs release is already in your catalog.';

export function createCatalogRouter(
  prisma: PrismaClient,
  catalogEnrichment: CatalogEnrichmentService,
  localAlbumArtService: LocalAlbumArtService,
  discogsToken?: string,
) {
  const router = Router();

  async function captureMusicBrainz(entry: { id: number; artist: string; title: string; discogsId: number | null }) {
    const criteria = { artist: entry.artist, album: entry.title };
    try {
      const context = process.env.APP_ENV === 'stage'
        ? getStageMusicBrainzCatalogContext(criteria)
        : await getMusicBrainzCatalogContext(criteria);
      await prisma.cdEntry.updateMany({
        where: { id: entry.id, discogsId: entry.discogsId },
        data: { musicBrainzContext: JSON.stringify(context) },
      });
    } catch {
      console.error('MusicBrainz capture failed.');
    }
  }

  function findDuplicateRelease(discogsId: number, excludingEntryId?: number) {
    return prisma.cdEntry.findFirst({
      where: { discogsId, ...(excludingEntryId === undefined ? {} : { NOT: { id: excludingEntryId } }) },
    });
  }

  router.get('/api/cds', async (req, res) => {
    const query = String(req.query.q || '').trim();
    const style = String(req.query.style || '').trim();
    const sort = String(req.query.sort || 'artist');
    const requestedPage = Number(req.query.page || 1);
    const requestedPageSize = Number(req.query.pageSize || 24);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const pageSize = Number.isInteger(requestedPageSize) ? Math.min(Math.max(requestedPageSize, 12), 100) : 24;
    const filters = [];
    if (query) filters.push({
      OR: [
        { artist: { contains: query } },
        { title: { contains: query } },
        { catalogNumber: { contains: query } },
        { barcode: { contains: query } },
      ],
    });
    if (style) filters.push({ style: { contains: style } });
    const where = filters.length ? { AND: filters } : undefined;
    const prices = sort === 'suggested-price-desc' ? await pricedPage(prisma, query, style, page, pageSize) : null;
    const orderBy = sort === 'estimated-value-desc'
        ? [{ estimatedValue: 'desc' as const }, { artistSortName: 'asc' as const }, { title: 'asc' as const }]
        : [{ artistSortName: 'asc' as const }, { artist: 'asc' as const }, { title: 'asc' as const }];

    const [items, total] = await prisma.$transaction([
      prisma.cdEntry.findMany({
        where: prices ? { id: { in: prices.map(row => row.id) } } : where,
        orderBy,
        skip: prices ? 0 : (page - 1) * pageSize,
        take: pageSize,
        include: { _count: { select: { personalTrackMatches: true } } },
      }),
      prisma.cdEntry.count({ where }),
    ]);
    const ordered = prices ? prices.map(row => ({ ...items.find(item => item.id === row.id)!, suggestedPrice: row.suggestedPrice, suggestedCurrency: 'USD' })) : items;
    res.json({
      items: ordered.map(({ coverImageData, coverImageMimeType, _count, ...item }) => ({
        ...item,
        hasCover: Boolean(item.personalAlbumFolderPath || coverImageData && coverImageMimeType),
        hasLocalTrackMatches: _count.personalTrackMatches > 0,
      })),
      total, page, pageSize,
    });
  });

  router.get('/api/cds/:id/cover', async (req, res) => {
    const entryId = Number(req.params.id);
    const entry = Number.isInteger(entryId) && entryId > 0
      ? await prisma.cdEntry.findUnique({ where: { id: entryId }, select: { coverImageData: true, coverImageMimeType: true, personalAlbumFolderPath: true } })
      : null;
    if (!entry) {
      res.status(404).end();
      return;
    }
    const library = entry.personalAlbumFolderPath ? await prisma.musicLibrary.findFirst({ orderBy: { id: 'asc' } }) : null;
    const folderPath = entry.personalAlbumFolderPath ? path.resolve(entry.personalAlbumFolderPath) : null;
    if (library && folderPath && pathIsWithinRoot(library.rootPath, folderPath) && await isDirectory(folderPath)) {
      const tracks = await prisma.musicLibraryTrack.findMany({
        where: { libraryId: library.id, filePath: { startsWith: `${folderPath}${path.sep}` } },
        select: { filePath: true },
        orderBy: [{ discNumber: 'asc' }, { trackNumber: 'asc' }, { filePath: 'asc' }],
      });
      const localArt = await localAlbumArtService.find(folderPath, tracks.map((track) => track.filePath));
      if (localArt) {
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.type(localArt.mimeType).send(localArt.data);
        return;
      }
    }
    if (!entry.coverImageData || !entry.coverImageMimeType) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.type(entry.coverImageMimeType).send(entry.coverImageData);
  });

  router.get('/api/cds/:id/pricing', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.sendStatus(400);
    const entry = await prisma.cdEntry.findUnique({ where: { id }, select: { discogsId: true } });
    if (!entry) return res.sendStatus(404);
    const prices = entry.discogsId
      ? await prisma.discogsPriceSuggestion.findUnique({ where: { discogsId: entry.discogsId } })
      : null;
    res.json(prices);
  });

  router.put('/api/cds/:id/pricing', async (req, res) => {
    const id = Number(req.params.id);
    const { discogsId, pricingSourceId } = req.body;
    if (![id, discogsId, pricingSourceId].every(n => Number.isSafeInteger(n) && n > 0)) return res.sendStatus(400);
    const snapshot = pricingSnapshot(discogsId, pricingSourceId);
    if (!snapshot) return res.status(409).json({ error: 'Pricing selection expired. Check prices again.' });
    const prices = await prisma.$transaction(async transaction => {
      const entry = await transaction.cdEntry.findFirst({ where: { id, discogsId }, select: { id: true } });
      if (!entry) return null;
      return transaction.discogsPriceSuggestion.upsert({
        where: { discogsId }, create: { discogsId, ...snapshot }, update: snapshot,
      });
    });
    if (!prices) return res.status(409).json({ error: 'The selected release changed. Reopen the catalog entry.' });
    res.json(prices);
  });

  router.patch('/api/cds/:id/estimated-value', async (req, res) => {
    const entryId = Number(req.params.id);
    const estimatedValue = req.body?.estimatedValue;
    if (!Number.isInteger(entryId) || entryId <= 0 || (estimatedValue !== null && (!Number.isFinite(estimatedValue) || estimatedValue < 0))) {
      res.status(400).json({ error: 'Provide a valid non-negative estimated value, or clear it.' });
      return;
    }
    try {
      const entry = await prisma.cdEntry.update({
        where: { id: entryId },
        data: { estimatedValue: estimatedValue === null ? null : estimatedValue, estimatedValueIsManual: estimatedValue !== null, estimatedValueReviewedAt: new Date(), valueLastCheckedAt: null },
      });
      res.json(entry);
    } catch {
      res.status(404).json({ error: 'Catalog entry not found.' });
    }
  });

  router.patch('/api/cds/:id/details', async (req, res) => {
    const entryId = Number(req.params.id);
    const { title, artist, year, country, label, format, catalogNumber, barcode, mediaCondition, notes } = req.body as {
      title?: string; artist?: string; year?: number | null; country?: string | null; label?: string | null;
      format?: string | null; catalogNumber?: string | null; barcode?: string | null; mediaCondition?: string | null; notes?: string | null;
    };
    const estimatedValue = req.body.estimatedValue;
    if (estimatedValue != null && (!Number.isFinite(estimatedValue) || estimatedValue < 0)) {
      return res.status(400).json({ error: 'Provide a non-negative estimate or leave it blank.' });
    }
    const normalizedTitle = typeof title === 'string' ? cleanDiscogsText(title) : '';
    const normalizedArtist = typeof artist === 'string' ? stripDiscogsArtistDisambiguator(artist) : '';
    const normalizedYear = year == null ? null : Number(year);
    if (!Number.isInteger(entryId) || entryId <= 0 || !normalizedTitle || !normalizedArtist || (normalizedYear != null && (normalizedYear < 1000 || normalizedYear > 9999))) {
      res.status(400).json({ error: 'Provide an artist, title, and a valid four-digit year when one is supplied.' });
      return;
    }
    const nullableText = (value: string | null | undefined) => typeof value === 'string' && value.trim() ? value.trim() : null;
    try {
      const entry = await prisma.cdEntry.update({
        where: { id: entryId },
        data: {
          title: normalizedTitle,
          artist: normalizedArtist,
          artistSortName: catalogArtistSortName(normalizedArtist),
          year: normalizedYear,
          country: nullableText(country),
          label: label ? cleanDiscogsText(label) || null : null,
          format: nullableText(format),
          catalogNumber: nullableText(catalogNumber),
          barcode: nullableText(barcode),
          mediaCondition: nullableText(mediaCondition),
          notes: nullableText(notes),
          ...(estimatedValue !== undefined ? {
            estimatedValue, estimatedValueIsManual: estimatedValue !== null,
            estimatedValueReviewedAt: new Date(), valueLastCheckedAt: null,
          } : {}),
        },
      });
      res.json(entry);
    } catch {
      res.status(404).json({ error: 'Catalog entry not found.' });
    }
  });

  router.post('/api/cds', async (req, res) => {
    if (process.env.APP_ENV !== 'stage' && req.body?.discogsId && !discogsToken) {
      return res.status(503).json({ error: 'Connect Discogs before saving a release.' });
    }
    const { title, artist, year, country, label, format, discogsId, discogsUri, catalogNumber, barcode, mediaCondition, estimatedValueOverride, notes } = req.body as {
      title?: string;
      artist?: string;
      year?: number | null;
      country?: string | null;
      label?: string | null;
      format?: string | null;
      discogsId?: number | null;
      discogsUri?: string | null;
      catalogNumber?: string | null;
      barcode?: string | null;
      mediaCondition?: string | null;
      estimatedValueOverride?: number | null;
      notes?: string | null;
    };

    const normalizedArtist = artist ? stripDiscogsArtistDisambiguator(artist) : '';
    if (!title || !normalizedArtist) {
      res.status(400).json({ error: 'Title and artist are required' });
      return;
    }

    if (discogsId) {
      const existingDiscogsEntry = await findDuplicateRelease(discogsId);
      if (existingDiscogsEntry) {
        res.status(409).json({ error: duplicateReleaseError });
        return;
      }
    }

    const source = req.body?.pricingSourceId;
    const snapshot = source && discogsId ? pricingSnapshot(discogsId, source) : null;
    if (source != null && !snapshot) {
      return res.status(409).json({ error: 'Pricing selection expired. Check similar pressings again.' });
    }
    const hasManualEstimatedValue = typeof estimatedValueOverride === 'number'
      && Number.isFinite(estimatedValueOverride)
      && estimatedValueOverride >= 0;
    const normalizedMediaCondition = mediaCondition?.trim() || 'Very Good (VG)';
    const estimatedValue = hasManualEstimatedValue ? estimatedValueOverride : null;
    let valueLastCheckedAt: Date | null = null;
    let releaseLabel = label?.trim() || null;
    let releaseCatalogNumber = catalogNumber?.trim() || null;
    let releaseBarcode = barcode?.trim() || null;

    if (discogsId && discogsToken) {
      try {
        const releaseInfo = await getDiscogsReleaseCatalogInfo(discogsId, discogsToken);
        releaseLabel = releaseInfo.label ?? releaseLabel;
        releaseCatalogNumber = releaseInfo.catalogNumber ?? releaseCatalogNumber;
        releaseBarcode = releaseInfo.barcode;
      } catch (error) {
        console.error('Discogs release-label lookup failed:');
      }
    }


    const created = await prisma.$transaction(async transaction => {
      if (snapshot && discogsId) {
        await transaction.discogsPriceSuggestion.upsert({
          where: { discogsId }, create: { discogsId, ...snapshot }, update: snapshot,
        });
      }
      return transaction.cdEntry.create({
        data: {
          title,
          artist: normalizedArtist,
          artistSortName: catalogArtistSortName(normalizedArtist),
          year: year ?? null,
          country: country ?? null,
          label: releaseLabel,
          format: format ?? null,
          discogsId: discogsId ?? null,
          discogsUri: discogsUri ?? null,
          catalogNumber: releaseCatalogNumber,
          barcode: releaseBarcode,
          mediaCondition: normalizedMediaCondition,
          estimatedValue,
          estimatedValueIsManual: hasManualEstimatedValue,
          estimatedValueReviewedAt: hasManualEstimatedValue ? new Date() : null,
          valueLastCheckedAt,
          notes: notes ?? null,
        },
      });
    });
    const musicBrainz = captureMusicBrainz(created);
    let hasCover = false;
    if (discogsId) {
      try {
        hasCover = await catalogEnrichment.storeCover(created.id, discogsId);
      } catch (error) {
        console.error('Catalog cover save failed.');
      }
      try {
        await catalogEnrichment.storeContext(created.id, discogsId);
      } catch (error) {
        console.error('Catalog Discogs context save failed.');
      }

    }
    await musicBrainz;
    const storedEntry = await prisma.cdEntry.findUnique({ where: { id: created.id } });
    res.status(201).json({ ...(storedEntry ?? created), coverImageData: undefined, coverImageMimeType: undefined, hasCover });
  });

  router.patch('/api/cds/:id', async (req, res) => {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'A valid catalog entry ID is required.' });
      return;
    }

    const existing = await prisma.cdEntry.findUnique({ where: { id: entryId } });
    if (!existing) {
      res.status(404).json({ error: 'Catalog entry not found.' });
      return;
    }

    const { title, artist, year, country, label, format, discogsId, discogsUri, catalogNumber, barcode, mediaCondition, estimatedValueOverride, notes } = req.body as {
      title?: string; artist?: string; year?: number | null; country?: string | null; label?: string | null;
      format?: string | null; discogsId?: number | null; discogsUri?: string | null; catalogNumber?: string | null; barcode?: string | null; mediaCondition?: string | null;
      estimatedValueOverride?: number | null; notes?: string | null;
    };

    const normalizedArtist = artist ? stripDiscogsArtistDisambiguator(artist) : '';
    if (!title || !normalizedArtist || !discogsId) {
      res.status(400).json({ error: 'A title, artist, and corrected Discogs release are required.' });
      return;
    }

    if (process.env.APP_ENV !== 'stage' && !discogsToken) {
      return res.status(503).json({ error: 'Connect Discogs before changing releases.' });
    }
    const existingDiscogsEntry = await findDuplicateRelease(discogsId, entryId);
    if (existingDiscogsEntry) {
      res.status(409).json({ error: duplicateReleaseError });
      return;
    }

    const source = req.body?.pricingSourceId;
    const snapshot = source && discogsId ? pricingSnapshot(discogsId, source) : null;
    if (source != null && !snapshot) {
      return res.status(409).json({ error: 'Pricing selection expired. Check similar pressings again.' });
    }
    const hasManualEstimatedValue = typeof estimatedValueOverride === 'number'
      && Number.isFinite(estimatedValueOverride) && estimatedValueOverride >= 0;
    const normalizedMediaCondition = mediaCondition?.trim() || 'Very Good (VG)';
    const estimatedValue = hasManualEstimatedValue ? estimatedValueOverride : null;
    let valueLastCheckedAt: Date | null = null;
    let releaseLabel = label?.trim() || null;
    let releaseCatalogNumber = catalogNumber?.trim() || null;
    let releaseBarcode = barcode?.trim() || null;
    if (discogsToken) {
      try {
        const releaseInfo = await getDiscogsReleaseCatalogInfo(discogsId, discogsToken);
        releaseLabel = releaseInfo.label ?? releaseLabel;
        releaseCatalogNumber = releaseInfo.catalogNumber ?? releaseCatalogNumber;
        releaseBarcode = releaseInfo.barcode;
      } catch (error) {
        console.error('Discogs corrected release-label lookup failed:');
      }
    }

    const releaseChanged = existing.discogsId !== discogsId;
    const updated = await prisma.$transaction(async (transaction) => {
      if (snapshot && discogsId) {
        await transaction.discogsPriceSuggestion.upsert({
          where: { discogsId }, create: { discogsId, ...snapshot }, update: snapshot,
        });
      }
      if (releaseChanged) {
        await transaction.personalTrackMatch.deleteMany({ where: { cdEntryId: entryId } });
        await transaction.youTubeTrackMatch.deleteMany({ where: { cdEntryId: entryId } });
      }
      return transaction.cdEntry.update({
        where: { id: entryId },
        data: {
        title, artist: normalizedArtist, artistSortName: catalogArtistSortName(normalizedArtist), year: year ?? null, country: country ?? null, label: releaseLabel, format: format ?? null,
        discogsId, discogsUri: discogsUri ?? null, catalogNumber: releaseCatalogNumber, barcode: releaseBarcode, mediaCondition: normalizedMediaCondition,
        estimatedValue, valueLastCheckedAt, notes: notes ?? null,
        estimatedValueIsManual: hasManualEstimatedValue,
        estimatedValueReviewedAt: hasManualEstimatedValue ? new Date() : null,
        ...(releaseChanged ? {
          discogsCollectionSyncStatus: 'NOT_SYNCED',
          discogsCollectionInstanceId: null,
          discogsCollectionSyncedAt: null,
          coverImageData: null,
          coverImageMimeType: null,
          coverImageUpdatedAt: null,
          artistSummary: null,
          discogsNotes: null,
          discogsNotesSource: null,
          discogsContextUpdatedAt: null,
          musicBrainzContext: null,
          discogsLastSoldAt: null,
          discogsMarketLow: null,
          discogsMarketMedian: null,
          discogsMarketHigh: null,
          discogsMarketCurrency: null,
          discogsMarketStatsCheckedAt: null,
          } : {}),
        },
      });
    });
    let hasCover = Boolean(updated.coverImageData && updated.coverImageMimeType);
    if (releaseChanged) {
      try {
        hasCover = await catalogEnrichment.storeCover(updated.id, discogsId);
      } catch (error) {
        console.error('Corrected catalog cover save failed.');
      }
      await captureMusicBrainz(updated);
      try {
        await catalogEnrichment.storeContext(updated.id, discogsId);
      } catch {
        console.error('Corrected catalog Discogs context save failed.');
      }
    }

    const storedEntry = await prisma.cdEntry.findUnique({ where: { id: updated.id } });
    res.json({ ...(storedEntry ?? updated), coverImageData: undefined, coverImageMimeType: undefined, hasCover });
  });

  router.delete('/api/cds/:id', async (req, res) => {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'A valid catalog entry ID is required.' });
      return;
    }

    try {
      await prisma.cdEntry.delete({ where: { id: entryId } });
      res.status(204).end();
    } catch (error) {
      console.error('Catalog entry deletion failed:');
      res.status(404).json({ error: 'Catalog entry not found.' });
    }
  });

  return router;
}
