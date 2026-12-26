/**
 * The shapes of tool results, taken from the API's own output schemas (type-only import: no
 * server code reaches the browser). If the API changes a field, this app stops compiling.
 */
import type {
  cartOutput,
  menuOutput,
  placeOutput,
  previewOutput,
  searchOutput,
  trackOutput,
  usualOutput,
} from "@twiggy/api/mcp-schemas";
import type { z } from "zod";

export type SearchResult = z.infer<typeof searchOutput>;
export type MenuResult = z.infer<typeof menuOutput>;
export type Cart = z.infer<typeof cartOutput>["cart"];
export type CartItem = Cart["items"][number];
export type Preview = z.infer<typeof previewOutput>;
export type Placed = z.infer<typeof placeOutput>;
export type Tracking = z.infer<typeof trackOutput>;
export type Usual = z.infer<typeof usualOutput>;
export type Dish = MenuResult["dishes"][number];
export type ToolError = {
  code: string;
  message: string;
  hint?: string;
  details?: Record<string, unknown>;
};
