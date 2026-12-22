/**
 * Runs one Genie turn without a browser and returns the finished assistant message. The evals
 * use this; it is the same genieStream() the web route serves.
 */
import { readUIMessageStream } from "ai";
import { genieStream, type GenieTurn } from "./genie";
import type { GenieMessage } from "./types";

export async function runGenieTurn(turn: GenieTurn): Promise<GenieMessage> {
  let reply: GenieMessage | undefined;
  for await (const snapshot of readUIMessageStream<GenieMessage>({ stream: genieStream(turn) })) {
    reply = snapshot;
  }
  if (!reply) throw new Error("Genie produced no reply.");
  return reply;
}
