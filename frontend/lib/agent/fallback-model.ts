/**
 * Sends one model call to a second model when the first is overloaded or rate-limited.
 *
 * Why: Gemini sometimes answers "This model is currently experiencing high demand" (503).
 * It reports that inside the reply stream, and when it lasts longer than the AI SDK's own
 * retries the user saw "Genie could not reply". Google's two Flash models have separate
 * capacity, so asking the other one usually works at once.
 *
 * Rules: only a 503 / 429 that arrives before the model produced any output switches the call
 * (so nothing is shown twice); any other error, or one after output started, passes through.
 * Only the model changes: tools, guardrails and the confirmation gate are untouched.
 */

/** A part of a model's reply stream; only `type` and `error` matter here. */
type StreamPart = { type: string; error?: unknown };

/** The two calls of an AI SDK language model that this wrapper uses. */
interface ModelCalls {
  doStream(options: unknown): PromiseLike<{ stream: ReadableStream<StreamPart> }>;
  doGenerate(options: unknown): PromiseLike<unknown>;
}

/** Stream parts that come before any output: seeing them does not commit to this model. */
const SETUP_PARTS = new Set(["stream-start", "response-metadata", "raw"]);

export function withFallback<M extends object>(primary: M, fallback: M): M {
  const first = primary as unknown as ModelCalls;
  const second = fallback as unknown as ModelCalls;
  return new Proxy(primary, {
    get(target, key, receiver) {
      if (key === "doStream")
        return (options: unknown) => streamWithFallback(first, second, options);
      if (key === "doGenerate") {
        return async (options: unknown) => {
          try {
            return await first.doGenerate(options);
          } catch (error) {
            if (!isOverloaded(error)) throw error;
            return second.doGenerate(options);
          }
        };
      }
      return Reflect.get(target, key, receiver);
    },
  });
}

async function streamWithFallback(first: ModelCalls, second: ModelCalls, options: unknown) {
  let result;
  try {
    result = await first.doStream(options);
  } catch (error) {
    if (!isOverloaded(error)) throw error;
    return second.doStream(options);
  }

  // Read until the first real output. An overload error before that switches models.
  const reader = result.stream.getReader();
  const seen: StreamPart[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value.type === "error" && isOverloaded(value.error)) {
      reader.cancel().catch(() => undefined);
      return second.doStream(options);
    }
    seen.push(value);
    if (!SETUP_PARTS.has(value.type)) break;
  }

  // Hand on what was read, then the rest of the same stream.
  const stream = new ReadableStream<StreamPart>({
    start(controller) {
      for (const part of seen) controller.enqueue(part);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  return { ...result, stream };
}

/** A 503 "overloaded / high demand" or 429 "rate limited" error, in any of its shapes. */
export function isOverloaded(error: unknown): boolean {
  const e = (error ?? {}) as {
    statusCode?: number;
    code?: number | string;
    status?: string;
    message?: string;
    data?: { code?: number; status?: string };
  };
  const code = e.statusCode ?? e.code ?? e.data?.code;
  if (code === 503 || code === 429) return true;
  const text = `${e.status ?? ""} ${e.data?.status ?? ""} ${e.message ?? ""}`;
  return /UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand/i.test(text);
}
