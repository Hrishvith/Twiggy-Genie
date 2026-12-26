/**
 * Sends visitors without a session cookie to /login. Only a quick check: whether the cookie is
 * still valid is decided by the API on every request.
 */
import { type NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "./lib/session";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/chat", "/profile", "/orders"] };
