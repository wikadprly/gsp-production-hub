import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { AppError } from "../lib/http-error";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({
    success: false,
    error: "Halaman atau layanan yang diminta tidak ditemukan.",
    code: "ROUTE_NOT_FOUND",
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      success: false,
      error: "Format data yang dikirim tidak valid.",
      code: "INVALID_JSON",
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({
        success: false,
        error: "Data dengan kode atau nilai unik tersebut sudah ada.",
        code: "CONFLICT",
      });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({
        success: false,
        error: "Data yang dimaksud tidak ditemukan.",
        code: "NOT_FOUND",
      });
      return;
    }
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    console.error("[Database Connection Error]", err.message);
    res.status(503).json({
      success: false,
      error: "Layanan sedang mengalami gangguan koneksi. Silakan coba beberapa saat lagi.",
      code: "DATABASE_UNAVAILABLE",
    });
    return;
  }

  console.error("[Unhandled Express Error]", err);
  res.status(500).json({
    success: false,
    error: "Terjadi kesalahan pada sistem. Silakan coba beberapa saat lagi.",
    code: "INTERNAL_SERVER_ERROR",
  });
}
