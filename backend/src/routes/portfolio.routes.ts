import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { prisma } from "../lib/prisma";

const router = Router();

const uploadDir = path.resolve(process.cwd(), "uploads", "portfolio");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error("Format file harus JPG, PNG, atau WEBP"));
    }
    cb(null, true);
  },
});

router.get("/", async (req, res, next) => {
  try {
    const section = req.query.section as "PRODUCT" | "GALLERY" | undefined;
    const items = await prisma.portfolioItem.findMany({
      where: {
        isActive: true,
        ...(section ? { section } : {}),
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post("/upload", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "File gambar wajib diunggah" });
  }
  return res.status(201).json({
    url: `/uploads/portfolio/${req.file.filename}`,
  });
});

router.get("/admin", async (_req, res, next) => {
  try {
    const items = await prisma.portfolioItem.findMany({
      orderBy: [{ section: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post("/admin", async (req, res, next) => {
  try {
    const { section, category, name, description, tone, cropPosition, imageUrl, sortOrder, isActive } =
      req.body;
    const item = await prisma.portfolioItem.create({
      data: {
        section: section || "PRODUCT",
        category: category || "ATRIBUT",
        name,
        description,
        tone: tone || "sky",
        cropPosition: cropPosition || "center",
        imageUrl: imageUrl || null,
        sortOrder: Number(sortOrder ?? 0),
        isActive: isActive ?? true,
      },
    });
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
});

router.patch("/admin/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { section, category, name, description, tone, cropPosition, imageUrl, sortOrder, isActive } =
      req.body;
    const item = await prisma.portfolioItem.update({
      where: { id },
      data: {
        ...(section !== undefined ? { section } : {}),
        ...(category !== undefined ? { category } : {}),
        ...(name !== undefined ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(tone !== undefined ? { tone } : {}),
        ...(cropPosition !== undefined ? { cropPosition } : {}),
        ...(imageUrl !== undefined ? { imageUrl } : {}),
        ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
    });
    res.json({ item });
  } catch (err) {
    next(err);
  }
});

router.delete("/admin/:id", async (req, res, next) => {
  try {
    await prisma.portfolioItem.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;