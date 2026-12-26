/**
 * The message type shared by the chat route, the UI and the evals.
 *
 * metadata: what Genie decided for that reply (ASK or ACT, and what it understood), so the next
 * request knows whether a clarifying question was already asked.
 * data parts: "tool-timing" carries how long each tool call took, for the trace panel.
 */
import type { UIMessage } from "ai";
import type { Extraction } from "./extract";

export type Move = "ASK" | "ACT";

export type GenieMetadata = {
  move?: Move;
  reason?: string;
  extraction?: Extraction | null;
  /** Tokens for this reply, extraction call included (for the evals' cost report). */
  usage?: TokenUsage;
};

export type TokenUsage = { inputTokens: number; outputTokens: number };

export type GenieDataParts = {
  "tool-timing": { toolCallId: string; ms: number };
};

export type GenieMessage = UIMessage<GenieMetadata, GenieDataParts>;

/** The signed-in user's profile, as GET /api/me returns it. */
export type Profile = {
  name: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  default_budget: number | null;
  city: string;
  address_line: string;
  /** The delivery point; Genie uses it (rounded) only for the weather hint. */
  lat: number;
  lng: number;
};
