import { Router } from "express";
import {
  clearSessionCookie,
  createSessionToken,
  resolveUserFromRequest,
  setSessionCookie,
} from "../lib/auth";
import { unauthorized } from "../lib/http-error";
import { verifyPassword } from "../lib/password";
import { prisma } from "../lib/prisma";
import { createRateLimit } from "../middlewares/rate-limit.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import { loginSchema } from "../validators/schemas";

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

export default router;
