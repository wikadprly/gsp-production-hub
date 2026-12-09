import type { NextFunction, Request, Response } from "express";
import type Joi from "joi";
import { badRequest } from "../lib/http-error";

export function validateBody(schema: Joi.ObjectSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });
    if (error) {
      const issues = error.details.map((d) => ({
        path: d.path.join("."),
        message: d.message,
      }));
      next(badRequest(issues[0]?.message || "Data yang dikirim tidak valid.", issues));
      return;
    }
    req.body = value;
    next();
  };
}

export function validateQuery(schema: Joi.ObjectSchema) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const { error, value } = schema.validate(req.query, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });
    if (error) {
      const issues = error.details.map((d) => ({
        path: d.path.join("."),
        message: d.message,
      }));
      next(badRequest(issues[0]?.message || "Parameter pencarian atau filter tidak valid.", issues));
      return;
    }
    req.query = value;
    next();
  };
}
