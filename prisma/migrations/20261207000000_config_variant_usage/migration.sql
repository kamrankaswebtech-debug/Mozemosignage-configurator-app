-- Tracks when each Config-<price> variant was last handed to a customer (automatic variant
-- cleanup). IF NOT EXISTS keeps it safe to run on any database.
CREATE TABLE IF NOT EXISTS "ConfigVariantUsage" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "price" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ConfigVariantUsage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ConfigVariantUsage_shop_variantId_key" ON "ConfigVariantUsage"("shop", "variantId");
CREATE INDEX IF NOT EXISTS "ConfigVariantUsage_shop_productId_idx" ON "ConfigVariantUsage"("shop", "productId");
