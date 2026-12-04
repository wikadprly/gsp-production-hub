import type { NextFunction, Request, Response } from "express";
import { resolveUserFromRequest } from "../lib/auth";
import { unauthorized } from "../lib/http-error";
import type { AuthUser } from "../lib/types";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      next(unauthorized());
      return;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
