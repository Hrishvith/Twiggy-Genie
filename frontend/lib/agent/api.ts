/** Reads the signed-in user's profile from the Twiggy API (it goes into Genie's prompt as data). */
import type { Profile } from "./types";

/** null means the token is missing, expired or revoked. */
export async function fetchProfile(
  apiUrl: string,
  token: string,
  fetchFn: typeof globalThis.fetch = fetch,
): Promise<Profile | null> {
  const res = await fetchFn(`${apiUrl}/api/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`GET /api/me failed with ${res.status}`);
  const me = (await res.json()) as { name: string; profile: Omit<Profile, "name"> };
  return { name: me.name, ...me.profile };
}
