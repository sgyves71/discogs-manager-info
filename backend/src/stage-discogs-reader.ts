import { similarPrices } from './pressing-prices.js';
﻿import axios from 'axios';
import { getDiscogsReleaseCatalogInfo, getDiscogsPriceSuggestions, searchDiscogsReleases } from './discogs.js';

interface StageDiscogsSearch {
  query: string;
  artist: string;
  releaseTitle: string;
  catalogNumber: string;
  barcode: string;
  cdOnly?: boolean;
}

export function createStageDiscogsReader(configuredToken?: string) {
  const token = configuredToken?.trim();
  if (!token || /\s/u.test(token)) {
    throw new Error('Stage live-read requires STAGE_DISCOGS_READ_TOKEN in backend/.env.stage or the current shell.');
  }
  const { get } = axios.create({ maxRedirects: 0 });

  return {
    async search({ query, artist, releaseTitle, catalogNumber, barcode, cdOnly }: StageDiscogsSearch) {
      const results = await searchDiscogsReleases(query, token, get, artist, releaseTitle, catalogNumber, barcode, true, cdOnly);
      return results.map((result) => ({ ...result, thumb: null, coverImage: null }));
    },
    priceSuggestions: (id: number) => getDiscogsPriceSuggestions(id, token, get),
    similarPrices: (id: number) => similarPrices(id, token),
    catalogInfo: (releaseId: number) => getDiscogsReleaseCatalogInfo(releaseId, token, get),
  };
}

export type StageDiscogsReader = ReturnType<typeof createStageDiscogsReader>;
