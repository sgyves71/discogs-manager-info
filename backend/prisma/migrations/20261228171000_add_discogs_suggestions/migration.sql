CREATE TABLE "DiscogsPriceSuggestion" (
    "discogsId" INTEGER NOT NULL PRIMARY KEY,
    "currency" TEXT,
    "mint" REAL,
    "nearMint" REAL,
    "veryGoodPlus" REAL,
    "veryGood" REAL,
    "goodPlus" REAL,
    "good" REAL,
    "fair" REAL,
    "poor" REAL,
    "checkedAt" DATETIME NOT NULL
);
