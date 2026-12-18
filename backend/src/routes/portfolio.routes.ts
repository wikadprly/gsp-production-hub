import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { prisma } from "../lib/prisma";
import { badRequest, notFound } from "../lib/http-error";
import { requireAdmin } from "../middlewares/auth.middleware";
import { createRateLimit } from "../middlewares/rate-limit.middleware";
import { validateBody, validateQuery } from "../middlewares/validate.middleware";
import {
  createPortfolioSchema,
  portfolioListQuerySchema,
  updatePortfolioSchema,
} from "../validators/schemas";

const router = Router();

const uploadDir = path.resolve(process.cwd(), "uploads", "portfolio");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      return cb(badRequest("Format file harus JPG, PNG, atau WEBP."));
    }
    cb(null, true);
  },
});

const uploadLimiter = createRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Terlalu banyak unggahan. Coba lagi nanti.",
});

function toStoredImageUrl(filename: string): string {
  return `/uploads/portfolio/${filename}`;
}

function deleteStoredImage(imageUrl?: string | null) {
  if (!imageUrl || !imageUrl.startsWith("/uploads/portfolio/")) return;
  const filename = path.basename(imageUrl);
  const fullPath = path.join(uploadDir, filename);
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
}

router.get("/", validateQuery(portfolioListQuerySchema), async (req, res, next) => {
  try {
    const section = req.query.section as "PRODUCT" | "GALLERY" | undefined;
    const items = await prisma.portfolioItem.findMany({
      where: { isActive: true, ...(section ? { section } : {}) },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    res.json({ success: true, items });
  } catch (err) {
    next(err);
  }
});

router.post("/upload", requireAdmin, uploadLimiter, (req, res, next) => {
  upload.single("file")(req, res, (err: unknown) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        next(badRequest("Ukuran gambar maksimal 5MB."));
        return;
      }
      next(err);
      return;
    }
    if (!req.file) {
      next(badRequest("File gambar wajib diunggah."));
      return;
    }
    res.status(201).json({ success: true, url: toStoredImageUrl(req.file.filename) });
  });
});

router.get("/admin", requireAdmin, async (_req, res, next) => {
  try {
    const items = await prisma.portfolioItem.findMany({
      orderBy: [{ section: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    });
    res.json({ success: true, items });
  } catch (err) {
    next(err);
  }
});

router.post("/admin", requireAdmin, validateBody(createPortfolioSchema), async (req, res, next) => {
  try {
    const item = await prisma.portfolioItem.create({
      data: {
        ...req.body,
        createdById: req.user!.id,
      },
    });
    res.status(201).json({ success: true, item });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/admin/:id",
  requireAdmin,
  validateBody(updatePortfolioSchema),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const existing = await prisma.portfolioItem.findUnique({ where: { id } });
      if (!existing) {
        next(notFound("Item portofolio tidak ditemukan."));
        return;
      }
      const item = await prisma.portfolioItem.update({
        where: { id },
        data: req.body,
      });
      const imageChanged = Object.prototype.hasOwnProperty.call(req.body, "imageUrl");
      if (imageChanged && existing.imageUrl && existing.imageUrl !== item.imageUrl) {
        deleteStoredImage(existing.imageUrl);
      }
      res.json({ success: true, item });
    } catch (err) {
      next(err);
    }
  },
);

router.delete("/admin/:id", requireAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.portfolioItem.findUnique({ where: { id } });
    if (!existing) {
      next(notFound("Item portofolio tidak ditemukan."));
      return;
    }
    await prisma.portfolioItem.delete({ where: { id } });
    deleteStoredImage(existing.imageUrl);
    res.json({ success: true, ok: true, id });
  } catch (err) {
    next(err);
  }
});

export default router;