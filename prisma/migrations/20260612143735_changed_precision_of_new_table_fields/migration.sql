/*
  Warnings:

  - You are about to alter the column `height` on the `ProductDimensionsCache` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(10,2)`.
  - You are about to alter the column `length` on the `ProductDimensionsCache` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(10,2)`.
  - You are about to alter the column `weight` on the `ProductDimensionsCache` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(10,3)`.
  - You are about to alter the column `width` on the `ProductDimensionsCache` table. The data in that column could be lost. The data in that column will be cast from `Decimal(65,30)` to `Decimal(10,2)`.

*/
-- AlterTable
ALTER TABLE "ProductDimensionsCache" ALTER COLUMN "height" SET DATA TYPE DECIMAL(10,2),
ALTER COLUMN "length" SET DATA TYPE DECIMAL(10,2),
ALTER COLUMN "weight" SET DATA TYPE DECIMAL(10,3),
ALTER COLUMN "width" SET DATA TYPE DECIMAL(10,2);
