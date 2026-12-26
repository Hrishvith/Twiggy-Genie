import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { apiTokens, users } from "../src/db/schema";
import { startApi } from "./helpers";

let api: Awaited<ReturnType<typeof startApi>>;
beforeAll(async () => void (api = await startApi()));
afterAll(() => api.stop());

const newPerson = () => ({
  email: `person-${crypto.randomUUID()}@example.com`,
  password: "correct horse",
  name: "Asha",
  diet: "veg",
  city: "Pune",
  allergens: ["nuts"],
});

/** Signs up and returns the "tg_session=..." part of the cookie, as a browser would send it. */
async function signUp(person = newPerson()) {
  const { status, setCookie } = await api.call("/api/auth/signup", { body: person });
  expect(status).toBe(201);
  return { person, setCookie: setCookie!, cookie: setCookie!.split(";")[0]! };
}

describe("signup, login, logout", () => {
  it("signs up with a safe cookie and a complete profile", async () => {
    const { setCookie, cookie, person } = await signUp();
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Lax/);

    const me = await api.call("/api/me", { cookie });
    expect(me.json).toMatchObject({
      email: person.email,
      is_eval: false,
      profile: { diet: "veg", allergens: ["peanut", "tree_nut"], city: "Pune", lat: 18.5204 },
    });
    expect(JSON.stringify(me.json)).not.toMatch(/hash|password/i);
  });

  it("never stores the password or the token itself", async () => {
    const { person, cookie } = await signUp();
    const user = await api.db.query.users.findFirst({ where: eq(users.email, person.email) });
    expect(user!.passwordHash).toMatch(/^\$2b\$12\$/);
    const [row] = await api.db.select().from(apiTokens).where(eq(apiTokens.userId, user!.id));
    expect(row!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(cookie).not.toContain(row!.tokenHash);
  });

  it("logs in regardless of email letter case, and logout kills only that session", async () => {
    const { person, cookie } = await signUp();
    const body = { email: person.email.toUpperCase(), password: person.password };
    const login = await api.call("/api/auth/login", { body });
    const second = login.setCookie!.split(";")[0]!;

    await api.call("/api/auth/logout", { method: "POST", cookie: second });
    expect((await api.call("/api/me", { cookie: second })).status).toBe(401);
    expect((await api.call("/api/me", { cookie })).status).toBe(200);
  });

  it("answers the same for a wrong password and an unknown email", async () => {
    const { person } = await signUp();
    const wrong = await api.call("/api/auth/login", {
      body: { email: person.email, password: "nope" },
    });
    const unknown = await api.call("/api/auth/login", {
      body: { email: "nobody@example.com", password: "nope" },
    });
    expect(wrong.status).toBe(401);
    expect(unknown).toEqual(wrong);
  });

  it("refuses a second account with the same email", async () => {
    const { person } = await signUp();
    const again = await api.call("/api/auth/signup", { body: person });
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe("EMAIL_TAKEN");
  });

  it("expires sessions after 30 days", async () => {
    const { person, cookie } = await signUp();
    const user = await api.db.query.users.findFirst({ where: eq(users.email, person.email) });
    const longAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await api.db
      .update(apiTokens)
      .set({ createdAt: longAgo })
      .where(eq(apiTokens.userId, user!.id));
    expect((await api.call("/api/me", { cookie })).status).toBe(401);
  });

  it("limits login attempts", async () => {
    const strict = await startApi({ AUTH_ATTEMPTS_PER_MINUTE: "2" });
    const attempt = () =>
      strict.call("/api/auth/login", { body: { email: "a@example.com", password: "x" } });
    expect([await attempt(), await attempt(), await attempt()].map((r) => r.status)).toEqual([
      401, 401, 429,
    ]);
    await strict.stop();
  });
});

describe("profile and MCP token", () => {
  const profile = {
    diet: "jain",
    allergens: ["milk"],
    default_budget: 400,
    city: "Mumbai",
    address_line: "12 Hill Road, Bandra",
  };

  it("replaces the profile", async () => {
    const { cookie } = await signUp();
    const body = { ...profile, lat: 19.05, lng: 72.83 };
    const updated = await api.call("/api/me/profile", { method: "PUT", cookie, body });
    expect(updated.json.profile).toEqual({ ...body, allergens: ["dairy"] });
  });

  it("refuses a location in another city", async () => {
    const { cookie } = await signUp();
    const body = { ...profile, lat: 28.61, lng: 77.2 };
    const response = await api.call("/api/me/profile", { method: "PUT", cookie, body });
    expect(response.status).toBe(400);
  });

  it("gives an MCP token that can read, but not change the profile or make more tokens", async () => {
    const { cookie, person } = await signUp();
    const minted = await api.call("/api/me/mcp-token", { method: "POST", cookie });
    expect(minted.status).toBe(201);
    const { token } = minted.json;

    expect((await api.call("/api/me", { token })).json.email).toBe(person.email);
    const change = await api.call("/api/me/profile", { method: "PUT", token, body: profile });
    const mint = await api.call("/api/me/mcp-token", { method: "POST", token });
    expect([change.status, mint.status]).toEqual([403, 403]);
  });
});

describe("POST /api/eval/token", () => {
  it.each(["veg", "jain", "eggetarian", "nonveg"])("accepts diet %s", async (diet) => {
    const body = { diet, allergens: ["peanut"], city: "Bengaluru", budget: 500 };
    const { status, json } = await api.call("/api/eval/token", { body });
    expect(status).toBe(200);
    expect(json).toEqual({ token: expect.stringMatching(/^tg_live_[\w-]{43}$/) });

    const me = await api.call("/api/me", { token: json.token });
    expect(me.json).toMatchObject({
      is_eval: true,
      profile: {
        diet,
        allergens: ["peanut"],
        default_budget: 500,
        city: "Bengaluru",
        lat: 12.9716,
        lng: 77.5946,
      },
    });
  });

  it("creates a different user every time", async () => {
    const ids = await Promise.all(
      [1, 2].map(async () => {
        const token = await api.evalToken({ diet: "veg" });
        return (await api.call("/api/me", { token })).json.id;
      }),
    );
    expect(ids[0]).not.toBe(ids[1]);
  });

  it.each([
    { why: "diet missing", body: { allergens: [] } },
    { why: "unknown diet", body: { diet: "vegan" } },
    { why: "city we do not serve", body: { diet: "veg", city: "Kolkata" } },
    { why: "allergen we cannot protect against", body: { diet: "veg", allergens: ["fish"] } },
    { why: "negative budget", body: { diet: "veg", budget: -5 } },
    { why: "broken JSON", body: "{broken" },
  ])("rejects $why", async ({ body }) => {
    const { status, json } = await api.call("/api/eval/token", { body });
    expect(status).toBe(400);
    expect(json.error.message).toBeTruthy();
  });
});

describe("authentication", () => {
  it("answers 401 JSON for missing, malformed and unknown tokens", async () => {
    const responses = await Promise.all([
      api.call("/api/me"),
      api.call("/api/me", { token: "tg_live_wrong" }),
      api.call("/api/me", { cookie: "tg_session=wrong" }),
    ]);
    for (const { status, json } of responses) {
      expect(status).toBe(401);
      expect(json.error.code).toBe("UNAUTHORIZED");
    }
  });
});

it("reports health", async () => {
  expect((await api.call("/healthz")).json).toEqual({ ok: true });
});
