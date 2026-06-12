/*
  Warnings:

  - Added the required column `height` to the `ProductDimensionsCache` table without a default value. This is not possible if the table is not empty.
  - Added the required column `length` to the `ProductDimensionsCache` table without a default value. This is not possible if the table is not empty.
  - Added the required column `weight` to the `ProductDimensionsCache` table without a default value. This is not possible if the table is not empty.
  - Added the required column `width` to the `ProductDimensionsCache` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "ProductDimensionsCache" ADD COLUMN     "height" DECIMAL(65,30) NOT NULL,
ADD COLUMN     "length" DECIMAL(65,30) NOT NULL,
ADD COLUMN     "weight" DECIMAL(65,30) NOT NULL,
ADD COLUMN     "width" DECIMAL(65,30) NOT NULL;
