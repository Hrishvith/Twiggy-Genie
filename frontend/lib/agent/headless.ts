/**
 * Runs one Genie turn without a browser and returns the finished assistant message. The evals
 * use this; it is the same genieStream() the web route serves.
 *
 * If the turn failed (for example the model provider was overloaded), it throws: the web UI shows
 * such a turn as an error with a retry button, so a headless caller must not mistake what was
 * streamed before the error for a finished reply.
 */
import { readUIMessageStream } from "ai";
import { genieStream, type GenieTurn } from "./genie";
import type { GenieMessage } from "./types";

export async function runGenieTurn(turn: GenieTurn): Promise<GenieMessage> {
  let reply: GenieMessage | undefined;
  let failure: string | undefined;
  const stream = readUIMessageStream<GenieMessage>({
    stream: genieStream(turn),
    onError: (error) => {
      failure = error instanceof Error ? error.message : String(error);
    },
  });
  for await (const snapshot of stream) reply = snapshot;
  if (failure) throw new Error(`Genie turn failed: ${failure}`);
  if (!reply) throw new Error("Genie produced no reply.");
  return reply;
}
