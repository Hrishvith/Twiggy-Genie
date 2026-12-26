"use client";
/**
 * Changing the cart by hand: the "Add" button on dish cards and −/+ in the cart panel.
 * These call the same cart API as Genie's tools (POST /api/cart/items, PATCH
 * /api/cart/items/:id), which run the same service layer, so diet, allergen, closed-restaurant
 * and one-restaurant rules hold exactly as they do for Genie. The screen (chat-screen.tsx)
 * provides the actions; outside it (no provider) the buttons are simply not shown.
 */
import { createContext, useContext } from "react";
import type { ErrorHelp } from "./error-help";

export type CartNotice = {
  text: string;
  /** The server refused: its message in plain words with the next step (lib/ui/error-help.ts). */
  help?: ErrorHelp;
  /** The change worked and the cart has dishes: offer to preview the order. */
  canPreview?: boolean;
  /** Set when the cart holds another restaurant's dishes: offer to start a new cart. */
  replaceWith?: { dishId: string; name: string };
};

export type CartActions = {
  add: (dishId: string, name: string, replaceCart?: boolean) => Promise<void>;
  setQuantity: (dishId: string, quantity: number) => Promise<void>;
  /** The dish whose change is on its way to the server, to show a spinner on that button. */
  pendingDishId: string | null;
  /** True while Genie is replying: hand edits wait, so the two never race. */
  disabled: boolean;
};

export const CartActionsContext = createContext<CartActions | null>(null);

export function useCartActions() {
  return useContext(CartActionsContext);
}
