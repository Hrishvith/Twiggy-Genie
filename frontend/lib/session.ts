/** The API's httpOnly session cookie. It reaches this site because /api/* is proxied (next.config.ts). */
export const SESSION_COOKIE = "tg_session";

/** Where the server side of this app finds the Twiggy API. */
export const API_URL = process.env.API_URL ?? "http://localhost:4000";
