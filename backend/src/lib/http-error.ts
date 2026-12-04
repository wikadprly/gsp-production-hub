export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown) {
  return new AppError(400, "VALIDATION_ERROR", message, details);
}

export function unauthorized(
  message = "Sesi tidak ditemukan atau sudah berakhir. Silakan login kembali.",
) {
  return new AppError(401, "UNAUTHORIZED", message);
}

export function notFound(message = "Data yang diminta tidak ditemukan.") {
  return new AppError(404, "NOT_FOUND", message);
}

export function unprocessable(message: string, details?: unknown) {
  return new AppError(422, "UNPROCESSABLE_ENTITY", message, details);
}

export function serviceUnavailable(code: string, message: string, details?: unknown) {
  return new AppError(503, code, message, details);
}
