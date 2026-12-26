/**
 * Lets models that send null for options they do not use (gpt-oss on Groq sends
 * `cuisine: null`) call our MCP tools. Groq checks every tool call against the JSON schema and
 * rejects the whole reply when an optional string is null, so the chat broke.
 *
 * Genie's tool wrapper (genie.ts) therefore:
 *   1. shows the model a copy of each schema where optional fields may also be null, and
 *   2. drops null fields before calling the real tool, so the server sees exactly what it
 *      always saw ("not given"). The server's schemas and checks do not change.
 */
type JsonSchema = {
  type?: string | string[];
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  [key: string]: unknown;
};

/** A copy of an object schema in which every optional property also accepts null. */
export function allowNullOptions<T extends JsonSchema>(schema: T): T {
  const required = new Set(schema.required ?? []);
  const properties: Record<string, JsonSchema> = {};
  for (const [name, property] of Object.entries(schema.properties ?? {})) {
    properties[name] = required.has(name) ? property : nullable(property);
  }
  return { ...schema, properties };
}

function nullable(property: JsonSchema): JsonSchema {
  const types = property.type === undefined ? [] : [property.type].flat();
  if (types.length === 0 || types.includes("null")) return property;
  return {
    ...property,
    type: [...types, "null"],
    ...(property.enum ? { enum: [...property.enum, null] } : {}),
  };
}

/** Removes top-level null fields: a null option means "not given". */
export function dropNulls(input: unknown): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return input;
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null));
}
