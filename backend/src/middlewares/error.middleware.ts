import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { AppError } from "../lib/http-error";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({
    success: false,
    error: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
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
      error: "Format JSON pada body request tidak valid.",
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
        error: "Data yang dimaksud tidak ditemukan di database.",
        code: "NOT_FOUND",
      });
      return;
    }
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    console.error("[Database Connection Error]", err.message);
    res.status(503).json({
      success: false,
      error:
        "Tidak dapat terhubung ke database PostgreSQL. Pastikan layanan database aktif dan coba lagi.",
      code: "DATABASE_UNAVAILABLE",
    });
    return;
  }

  console.error("[Unhandled Express Error]", err);
  res.status(500).json({
    success: false,
    error: "Terjadi kesalahan internal pada server. Silakan coba beberapa saat lagi.",
    code: "INTERNAL_SERVER_ERROR",
  });
}
