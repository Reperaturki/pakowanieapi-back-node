-- CreateTable
CREATE TABLE "ProductDimensionsCache" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "productSku" TEXT NOT NULL,
    "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductDimensionsCache_pkey" PRIMARY KEY ("id")
);
