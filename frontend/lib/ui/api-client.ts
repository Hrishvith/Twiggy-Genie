/** Browser calls to the Twiggy API (same origin: /api/* is proxied). Throws the API's message. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? "GET",
    headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = (
      data as { error?: { code?: string; message?: string; details?: Record<string, unknown> } }
    ).error;
    throw new ApiError(
      res.status,
      error?.code ?? "ERROR",
      error?.message ?? "Something went wrong.",
      error?.details,
    );
  }
  return data as T;
}

export type Me = {
  id: string;
  email: string;
  name: string;
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    default_budget: number | null;
    city: string;
    address_line: string;
  };
};
