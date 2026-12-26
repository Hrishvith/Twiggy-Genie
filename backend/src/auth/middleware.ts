/** Works out who is calling, from the Authorization header or the session cookie. */
import { parseCookie } from "cookie";
import type { Request, RequestHandler, Response } from "express";
import type { Db } from "../db/client";
import { AppError } from "../errors";
import { authenticateToken, type TokenKind } from "./tokens";

export const SESSION_COOKIE = "tg_session";

export interface AuthInfo {
  tokenId: string;
  userId: string;
  kind: TokenKind;
}

/** Any valid token. Later handlers read the result with getAuth(res). */
export function requireAuth(db: Db): RequestHandler {
  return async (req, res, next) => {
    const token = readToken(req);
    const auth = token ? await authenticateToken(db, token) : null;
    if (!auth) {
      res.set("WWW-Authenticate", "Bearer");
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Missing or invalid token.",
        "Send 'Authorization: Bearer <token>'. POST /api/eval/token gives you a test token.",
      );
    }
    res.locals.auth = auth;
    next();
  };
}

/**
 * Only a person who logged in with a password. An MCP token is handed to an AI client, and that
 * client must not be able to loosen its own guardrails (diet, allergens, address) or mint tokens.
 */
export const requireSession: RequestHandler = (_req, res, next) => {
  if (getAuth(res).kind !== "session") {
    throw new AppError(403, "SESSION_REQUIRED", "Log in on the website to do this.");
  }
  next();
};

export function getAuth(res: Response): AuthInfo {
  return res.locals.auth as AuthInfo;
}

function readToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header) return /^Bearer\s+(\S+)$/i.exec(header)?.[1];
  return parseCookie(req.headers.cookie ?? "")[SESSION_COOKIE];
}
