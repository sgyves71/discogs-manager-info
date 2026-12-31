-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CdEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "artist" TEXT NOT NULL,
    "artistSortName" TEXT NOT NULL DEFAULT '',
    "year" INTEGER,
    "country" TEXT,
    "label" TEXT,
    "format" TEXT,
    "genre" TEXT,
    "style" TEXT,
    "discogsId" INTEGER,
    "discogsUri" TEXT,
    "catalogNumber" TEXT,
    "barcode" TEXT,
    "mediaCondition" TEXT,
    "estimatedValue" REAL,
    "estimatedValueIsManual" BOOLEAN NOT NULL DEFAULT false,
    "estimatedValueReviewedAt" DATETIME,
    "valueLastCheckedAt" DATETIME,
    "discogsLastSoldAt" DATETIME,
    "discogsMarketLow" REAL,
    "discogsMarketMedian" REAL,
    "discogsMarketHigh" REAL,
    "discogsMarketCurrency" TEXT,
    "discogsMarketStatsCheckedAt" DATETIME,
    "notes" TEXT,
    "discogsCollectionSyncStatus" TEXT NOT NULL DEFAULT 'NOT_SYNCED',
    "discogsCollectionInstanceId" BIGINT,
    "discogsCollectionSyncedAt" DATETIME,
    "coverImageData" BLOB,
    "coverImageMimeType" TEXT,
    "coverImageUpdatedAt" DATETIME,
    "artistSummary" TEXT,
    "discogsNotes" TEXT,
    "discogsNotesSource" TEXT,
    "discogsContextUpdatedAt" DATETIME,
    "personalAlbumFolderPath" TEXT,
    "personalAlbumFolderMappedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_CdEntry" ("artist", "artistSortName", "artistSummary", "barcode", "catalogNumber", "country", "coverImageData", "coverImageMimeType", "coverImageUpdatedAt", "createdAt", "discogsCollectionInstanceId", "discogsCollectionSyncStatus", "discogsCollectionSyncedAt", "discogsContextUpdatedAt", "discogsId", "discogsLastSoldAt", "discogsMarketCurrency", "discogsMarketHigh", "discogsMarketLow", "discogsMarketMedian", "discogsMarketStatsCheckedAt", "discogsNotes", "discogsNotesSource", "discogsUri", "estimatedValue", "estimatedValueIsManual", "estimatedValueReviewedAt", "format", "genre", "id", "label", "mediaCondition", "notes", "personalAlbumFolderMappedAt", "personalAlbumFolderPath", "style", "title", "valueLastCheckedAt", "year") SELECT "artist", "artistSortName", "artistSummary", "barcode", "catalogNumber", "country", "coverImageData", "coverImageMimeType", "coverImageUpdatedAt", "createdAt", "discogsCollectionInstanceId", "discogsCollectionSyncStatus", "discogsCollectionSyncedAt", "discogsContextUpdatedAt", "discogsId", "discogsLastSoldAt", "discogsMarketCurrency", "discogsMarketHigh", "discogsMarketLow", "discogsMarketMedian", "discogsMarketStatsCheckedAt", "discogsNotes", "discogsNotesSource", "discogsUri", "estimatedValue", "estimatedValueIsManual", "estimatedValueReviewedAt", "format", "genre", "id", "label", "mediaCondition", "notes", "personalAlbumFolderMappedAt", "personalAlbumFolderPath", "style", "title", "valueLastCheckedAt", "year" FROM "CdEntry";
DROP TABLE "CdEntry";
ALTER TABLE "new_CdEntry" RENAME TO "CdEntry";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
