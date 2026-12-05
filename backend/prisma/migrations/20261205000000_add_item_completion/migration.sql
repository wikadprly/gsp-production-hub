-- AlterTable
ALTER TABLE "order_item_details"
ADD COLUMN "is_completed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "completed_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "order_item_details_order_id_is_completed_idx" ON "order_item_details"("order_id", "is_completed");
