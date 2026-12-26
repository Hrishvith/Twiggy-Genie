/**
 * Bearer tokens. The same kind of random token is used for browser sessions (in a cookie), for
 * MCP clients and for eval users. Only the SHA-256 is stored, so a leaked database cannot be used
 * to log in. A fast hash is fine here: 256 random bits cannot be guessed, unlike a password.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, ne, or } from "drizzle-orm";
import type { Db } from "../db/client";
import { apiTokens } from "../db/schema";

export type TokenKind = (typeof apiTokens.$inferSelect)["kind"];

export const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const sha256 = (token: string) => createHash("sha256").update(token).digest("hex");

export async function issueToken(db: Pick<Db, "insert">, userId: string, kind: TokenKind) {
  const token = `tg_live_${randomBytes(32).toString("base64url")}`;
  await db.insert(apiTokens).values({ userId, kind, tokenHash: sha256(token) });
  return token;
}

/** Finds the token's owner and records the use in one query. Null if unknown, revoked or old. */
export async function authenticateToken(db: Db, token: string) {
  const oldestSession = new Date(Date.now() - SESSION_DAYS * DAY_MS);
  const [row] = await db
    .update(apiTokens)
    .set({ lastUsedAt: new Date() })
    .where(
      and(
        eq(apiTokens.tokenHash, sha256(token)),
        isNull(apiTokens.revokedAt),
        // Only sessions expire. MCP and eval tokens live until revoked.
        or(ne(apiTokens.kind, "session"), gt(apiTokens.createdAt, oldestSession)),
      ),
    )
    .returning({ tokenId: apiTokens.id, userId: apiTokens.userId, kind: apiTokens.kind });
  return row ?? null;
}

export async function revokeToken(db: Db, tokenId: string) {
  await db.update(apiTokens).set({ revokedAt: new Date() }).where(eq(apiTokens.id, tokenId));
}
