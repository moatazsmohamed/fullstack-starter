CREATE TABLE "Product" (
  "id" TEXT PRIMARY KEY,
  "name" VARCHAR(120) NOT NULL,
  "description" VARCHAR(2000) NOT NULL DEFAULT '',
  "priceCents" INTEGER NOT NULL CHECK ("priceCents" BETWEEN 0 AND 999999999),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Product_createdAt_id_idx" ON "Product" ("createdAt", "id");

CREATE TABLE "AdminSession" (
  "digest" CHAR(64) PRIMARY KEY,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AdminSession_expiresAt_idx" ON "AdminSession" ("expiresAt");

CREATE TABLE "AdminLoginWindow" (
  "id" INTEGER PRIMARY KEY,
  "attempts" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
