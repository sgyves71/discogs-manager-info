import { Prisma, type PrismaClient } from '@prisma/client';

// Only USD prices can be compared or summed with the catalog's USD estimates.
const price = Prisma.sql`CASE WHEN p.currency = 'USD' THEN CASE c.mediaCondition
  WHEN 'Mint (M)' THEN p.mint
  WHEN 'Near Mint (NM or M-)' THEN p.nearMint
  WHEN 'Very Good Plus (VG+)' THEN p.veryGoodPlus
  WHEN 'Very Good (VG)' THEN p.veryGood
  WHEN 'Good Plus (G+)' THEN p.goodPlus
  WHEN 'Good (G)' THEN p.good
  WHEN 'Fair (F)' THEN p.fair
  WHEN 'Poor (P)' THEN p.poor
END END`;
const join = Prisma.sql`FROM CdEntry c LEFT JOIN DiscogsPriceSuggestion p ON p.discogsId = c.discogsId`;

export async function suggestedPriceTotals(db: PrismaClient) {
  const [stats] = await db.$queryRaw<{ count: bigint; total: number }[]>`
    SELECT COUNT(${price}) AS count, COALESCE(SUM(ROUND(${price}, 2)), 0) AS total ${join}`;
  return { count: Number(stats.count), total: stats.total };
}

export function pricedPage(db: PrismaClient, query: string, style: string, page: number, size: number) {
  const term = '%' + query.replace(/[\\%_]/g, '\\$&') + '%';
  const filter = '%' + style.replace(/[\\%_]/g, '\\$&') + '%';
  return db.$queryRaw<{ id: number; suggestedPrice: number | null }[]>`
    SELECT c.id, ${price} AS suggestedPrice ${join}
    WHERE (${query} = '' OR c.artist LIKE ${term} ESCAPE '\\' OR c.title LIKE ${term} ESCAPE '\\'
      OR c.catalogNumber LIKE ${term} ESCAPE '\\' OR c.barcode LIKE ${term} ESCAPE '\\')
      AND (${style} = '' OR c.style LIKE ${filter} ESCAPE '\\')
    ORDER BY suggestedPrice DESC, c.artistSortName, c.title, c.id
    LIMIT ${size} OFFSET ${(page - 1) * size}`;
}
