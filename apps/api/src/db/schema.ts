/**
 * All database tables. Later phases use the cart, order, chat and eval tables; they are defined
 * together so the whole data model can be read in one place.
 */
import { type Allergen, CITIES, DIETS, VEG_TYPES } from "@twiggy/core";
import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const dietEnum = pgEnum("diet", DIETS);
export const vegTypeEnum = pgEnum("veg_type", VEG_TYPES);
export const cityEnum = pgEnum("city", CITIES);
export const tokenKindEnum = pgEnum("token_kind", ["session", "mcp", "eval"]);
export const orderStatusEnum = pgEnum("order_status", [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

const at = (name: string) => timestamp(name, { withTimezone: true });
const allergenList = () => text("allergens").array().$type<Allergen[]>().notNull();

// ---- People ----

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  /** Null for eval users: they only ever use a token, so password login must be impossible. */
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  isEval: boolean("is_eval").notNull().default(false),
  createdAt: at("created_at").notNull().defaultNow(),
});

const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const profiles = pgTable("profiles", {
  userId: userId().primaryKey(),
  diet: dietEnum("diet").notNull(),
  allergens: allergenList(),
  defaultBudget: integer("default_budget"),
  city: cityEnum("city").notNull(),
  addressLine: text("address_line").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
});

export const apiTokens = pgTable(
  "api_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    /** SHA-256 of the token. The token itself is shown once and never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    kind: tokenKindEnum("kind").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
    lastUsedAt: at("last_used_at"),
    revokedAt: at("revoked_at"),
  },
  (t) => [index("api_tokens_user_idx").on(t.userId)],
);

// ---- Catalogue (filled by the seed script, ids come from the dataset) ----

export const restaurants = pgTable(
  "restaurants",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    city: cityEnum("city").notNull(),
    cuisine: text("cuisine").notNull(),
    /** Original text, kept for audit only. Never send this to an agent or the UI. */
    descriptionRaw: text("description_raw").notNull(),
    descriptionClean: text("description_clean").notNull(),
    flags: text("flags").array().notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    rating: real("rating").notNull(),
    openHours: text("open_hours").notNull(),
    isOpen: boolean("is_open").notNull(),
    priceBand: integer("price_band").notNull(),
  },
  (t) => [index("restaurants_city_idx").on(t.city), index("restaurants_cuisine_idx").on(t.cuisine)],
);

export const dishes = pgTable(
  "dishes",
  {
    id: text("id").primaryKey(),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    name: text("name").notNull(),
    vegType: vegTypeEnum("veg_type").notNull(),
    jainFriendly: boolean("jain_friendly").notNull(),
    spiceLevel: integer("spice_level").notNull(),
    allergens: allergenList(),
    price: integer("price").notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    rating: real("rating").notNull(),
  },
  (t) => [
    index("dishes_restaurant_idx").on(t.restaurantId),
    index("dishes_allergens_idx").using("gin", t.allergens),
    // Trigram index: finds "panner" when the menu says "Paneer".
    index("dishes_name_trgm_idx").using("gin", sql`${t.name} gin_trgm_ops`),
  ],
);

// ---- Carts and orders ----

export const carts = pgTable("carts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: userId().unique(),
  restaurantId: text("restaurant_id").references(() => restaurants.id),
  /** Goes up on every change, which kills any preview made before it. */
  version: integer("version").notNull().default(0),
  updatedAt: at("updated_at").notNull().defaultNow(),
  /** Group order: SHA-256 of the share link's code, like api_tokens. Null when not shared. */
  shareCodeHash: text("share_code_hash").unique(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    qty: integer("qty").notNull(),
    /** Group order: names of the friends who added this dish. Empty when only the host did. */
    addedBy: text("added_by").array().notNull().default([]),
  },
  (t) => [primaryKey({ columns: [t.cartId, t.dishId] })],
);

export const orderPreviews = pgTable(
  "order_previews",
  {
    /** The confirmation id: random, single use, short-lived. */
    id: text("id").primaryKey(),
    userId: userId(),
    cartVersion: integer("cart_version").notNull(),
    cartHash: text("cart_hash").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    total: integer("total").notNull(),
    highValue: boolean("high_value").notNull(),
    expiresAt: at("expires_at").notNull(),
    usedAt: at("used_at"),
    /** Set when used, so a retry can return the same order. The foreign key is on orders. */
    orderId: uuid("order_id"),
  },
  (t) => [index("order_previews_user_idx").on(t.userId)],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    items: jsonb("items").notNull(),
    total: integer("total").notNull(),
    address: jsonb("address").notNull(),
    etaMinutes: integer("eta_minutes").notNull(),
    status: orderStatusEnum("status").notNull().default("PLACED"),
    /** Unique: the database itself refuses a second order from one confirmation. */
    previewId: text("preview_id")
      .notNull()
      .unique()
      .references(() => orderPreviews.id),
    placedAt: at("placed_at").notNull().defaultNow(),
    cancelledAt: at("cancelled_at"),
    cancelReason: text("cancel_reason"),
  },
  (t) => [index("orders_user_placed_idx").on(t.userId, t.placedAt)],
);

export const orderEvents = pgTable(
  "order_events",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    status: orderStatusEnum("status").notNull(),
    at: at("at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.status] })],
);

// ---- Genie history and eval results ----

export const chatSessions = pgTable(
  "chat_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("chat_sessions_user_idx").on(t.userId)],
);

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => chatSessions.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    parts: jsonb("parts").notNull(),
    createdAt: at("created_at").notNull().defaultNow(),
  },
  (t) => [index("chat_messages_session_idx").on(t.sessionId, t.createdAt)],
);

export const evalRuns = pgTable("eval_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  startedAt: at("started_at").notNull().defaultNow(),
  results: jsonb("results").notNull(),
});
