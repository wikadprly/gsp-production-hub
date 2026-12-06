import path from "node:path";
import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

// Muat backend/.env terlebih dahulu, lalu fallback ke root .env untuk pengembangan lokal
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
});
