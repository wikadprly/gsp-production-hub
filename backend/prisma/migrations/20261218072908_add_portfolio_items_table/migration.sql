/*
  Warnings:

  - You are about to drop the `knowledge_documents` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `whatsapp_messages` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "PortfolioSection" AS ENUM ('PRODUCT', 'GALLERY');

-- CreateEnum
CREATE TYPE "PortfolioCategory" AS ENUM ('KEMEJA', 'JAKET', 'KAOS', 'ATRIBUT');

-- DropForeignKey
ALTER TABLE "whatsapp_messages" DROP CONSTRAINT "whatsapp_messages_customer_id_fkey";

-- DropForeignKey
ALTER TABLE "whatsapp_messages" DROP CONSTRAINT "whatsapp_messages_order_id_fkey";

-- DropForeignKey
ALTER TABLE "whatsapp_messages" DROP CONSTRAINT "whatsapp_messages_sent_by_id_fkey";

-- DropTable
DROP TABLE "knowledge_documents";

-- DropTable
DROP TABLE "whatsapp_messages";

-- DropEnum
DROP TYPE "KnowledgeCategory";

-- DropEnum
DROP TYPE "WhatsappDeliveryStatus";

-- DropEnum
DROP TYPE "WhatsappDirection";

-- CreateTable
CREATE TABLE "portfolio_items" (
    "id" TEXT NOT NULL,
    "section" "PortfolioSection" NOT NULL DEFAULT 'PRODUCT',
    "category" "PortfolioCategory" NOT NULL DEFAULT 'ATRIBUT',
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "tone" TEXT NOT NULL DEFAULT 'sky',
    "crop_position" TEXT NOT NULL DEFAULT 'center',
    "image_url" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portfolio_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "portfolio_items_section_is_active_sort_order_idx" ON "portfolio_items"("section", "is_active", "sort_order");

-- CreateIndex
CREATE INDEX "portfolio_items_section_category_is_active_idx" ON "portfolio_items"("section", "category", "is_active");

-- AddForeignKey
ALTER TABLE "portfolio_items" ADD CONSTRAINT "portfolio_items_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
