/**
 * POST /genie: one chat turn. Reads the session cookie, loads the profile, and streams Genie's
 * reply (lib/agent/genie.ts). The session token doubles as the MCP bearer token, so Genie acts
 * as exactly this user, through the same /mcp tools as any outside assistant.
 */
import { createUIMessageStreamResponse, safeValidateUIMessages } from "ai";
import { cookies } from "next/headers";
import { fetchProfile } from "@/lib/agent/api";
import { genieStream } from "@/lib/agent/genie";
import { chatModel } from "@/lib/agent/model";
import { currentWeather } from "@/lib/agent/moment";
import type { GenieMessage } from "@/lib/agent/types";
import { API_URL, SESSION_COOKIE } from "@/lib/session";

// Allow a long multi-step reply (seconds). Most take 15-30 s; retries while the model provider is
// overloaded can take longer, and a reply cut off at the limit is worse than a slow one. Vercel
// Hobby allows up to 300.
export const maxDuration = 120;

export async function POST(request: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const profile = token ? await fetchProfile(API_URL, token) : null;
  if (!token || !profile) {
    return Response.json(
      { error: { code: "UNAUTHORIZED", message: "Please log in again." } },
      { status: 401 },
    );
  }

  const body = (await request.json().catch(() => null)) as { messages?: unknown } | null;
  const checked = await safeValidateUIMessages<GenieMessage>({ messages: body?.messages });
  if (!checked.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Could not read the chat messages." } },
      { status: 400 },
    );
  }

  const stream = genieStream({
    messages: checked.data,
    apiUrl: API_URL,
    token,
    profile,
    model: chatModel(),
    weather: () => currentWeather(profile.lat, profile.lng),
  });
  return createUIMessageStreamResponse({ stream });
}
