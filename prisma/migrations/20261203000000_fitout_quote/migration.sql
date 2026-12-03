-- Fitout Bundle Configurator quote requests. IF NOT EXISTS keeps it safe to run on any database.
CREATE TABLE IF NOT EXISTS "FitoutQuote" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "mode" TEXT NOT NULL DEFAULT 'quote',
    "customerName" TEXT NOT NULL,
    "customerEmail" TEXT NOT NULL,
    "customerPhone" TEXT,
    "businessName" TEXT,
    "location" TEXT,
    "notes" TEXT,
    "tier" TEXT,
    "businessType" TEXT,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency" TEXT,
    "propertiesJson" TEXT NOT NULL,
    "draftOrderId" TEXT,
    "draftOrderName" TEXT,
    "draftError" TEXT,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FitoutQuote_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FitoutQuote_shop_idx" ON "FitoutQuote"("shop");
