/*
  Warnings:

  - You are about to drop the column `imagepath` on the `Product` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Product" DROP COLUMN "imagepath",
ADD COLUMN     "imagePath" TEXT;
