/**
 * One error type for the whole API. `code` is for programs, `message` for people, and `hint`
 * tells a calling agent the safe next step. MCP tools will reuse the same shape.
 */
import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly hint?: string,
    /** Extra facts for a program, e.g. which dish broke which rule. */
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const notFoundHandler: RequestHandler = (req) => {
  throw new AppError(404, "NOT_FOUND", `No route for ${req.method} ${req.path}.`);
};

// Express recognises error handlers by their four parameters, so `_next` must stay.
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const { status, code, message, hint, details } = toAppError(error);
  res.status(status).json({ error: { code, message, hint, details } });
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof z.ZodError) {
    return new AppError(400, "VALIDATION_ERROR", z.prettifyError(error));
  }
  // express.json() throws these for broken or oversized bodies.
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === "number" && status >= 400 && status < 500) {
    return new AppError(status, "BAD_REQUEST", "The request body could not be read.");
  }
  // Anything else is our bug: log it, but do not leak details to the caller.
  console.error(error);
  return new AppError(500, "INTERNAL_ERROR", "Something went wrong on our side.");
}
