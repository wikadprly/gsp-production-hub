import { Router } from "express";
import {
  clearSessionCookie,
  createSessionToken,
  resolveUserFromRequest,
  setSessionCookie,
} from "../lib/auth";
import { badRequest, unauthorized } from "../lib/http-error";
import { hashPassword, verifyPassword } from "../lib/password";
import { prisma } from "../lib/prisma";
import { requireAdmin } from "../middlewares/auth.middleware";
import { createRateLimit } from "../middlewares/rate-limit.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import { changePasswordSchema, loginSchema, updateProfileSchema } from "../validators/schemas";

const router = Router();

const loginRateLimit = createRateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.",
});

router.post("/login", loginRateLimit, validateBody(loginSchema), async (req, res, next) => {
  try {
    const email = String(req.body.email).toLowerCase();
    const password = String(req.body.password);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive || !verifyPassword(password, user.passwordHash)) {
      next(unauthorized("Email atau kata sandi salah. Periksa kembali data Anda."));
      return;
    }

    const authUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    const token = createSessionToken(authUser);
    setSessionCookie(res, token);

    res.json({
      success: true,
      user: authUser,
      token,
    });
  } catch (err) {
    next(err);
  }
});

router.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ success: true, ok: true });
});

router.get("/me", async (req, res, next) => {
  try {
    const user = await resolveUserFromRequest(req);
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
});

router.patch("/profile", requireAdmin, validateBody(updateProfileSchema), async (req, res, next) => {
  try {
    const current = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!current || !current.isActive || !verifyPassword(String(req.body.currentPassword), current.passwordHash)) {
      next(unauthorized("Kata sandi saat ini tidak sesuai."));
      return;
    }

    const nextEmail = req.body.email ? String(req.body.email).toLowerCase() : current.email;
    if (nextEmail !== current.email) {
      const exists = await prisma.user.findUnique({ where: { email: nextEmail } });
      if (exists && exists.id !== current.id) {
        next(badRequest("Email sudah digunakan akun lain."));
        return;
      }
    }

    const updated = await prisma.user.update({
      where: { id: current.id },
      data: {
        name: req.body.name ? String(req.body.name).trim() : current.name,
        email: nextEmail,
      },
      select: { id: true, name: true, email: true, role: true },
    });

    const token = createSessionToken(updated);
    setSessionCookie(res, token);
    res.json({ success: true, user: updated });
  } catch (err) {
    next(err);
  }
});

router.post("/change-password", requireAdmin, validateBody(changePasswordSchema), async (req, res, next) => {
  try {
    const current = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!current || !current.isActive || !verifyPassword(String(req.body.currentPassword), current.passwordHash)) {
      next(unauthorized("Kata sandi saat ini tidak sesuai."));
      return;
    }
    if (String(req.body.newPassword) === String(req.body.currentPassword)) {
      next(badRequest("Kata sandi baru harus berbeda dari kata sandi saat ini."));
      return;
    }

    await prisma.user.update({
      where: { id: current.id },
      data: { passwordHash: hashPassword(String(req.body.newPassword)) },
    });

    clearSessionCookie(res);
    res.json({ success: true, ok: true, message: "Kata sandi berhasil diubah. Silakan login kembali." });
  } catch (err) {
    next(err);
  }
});

export default router;
