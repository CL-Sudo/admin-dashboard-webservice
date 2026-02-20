-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'AUTH_PASSWORD_RESET';

-- DropIndex
DROP INDEX "sku_unique_where_deletedAt_null";

-- CreateIndex
CREATE INDEX "Product_sku_idx" ON "Product"("sku");
