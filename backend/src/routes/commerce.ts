/**
 * Thin REST routes for the web app. Each one checks the token, parses input with the same zod
 * schema the MCP tool will use, and calls one service function. No rules live here.
 */
import { Router } from "express";
import { z } from "zod";
import { getAuth, requireAuth } from "../auth/middleware";
import {
  addToCart,
  addToCartInput,
  clearCart,
  updateCartItem,
  updateCartItemInput,
  viewCart,
} from "../services/cart";
import { getMenu, searchInput, searchRestaurants } from "../services/catalog";
import { placeOrder, placeOrderInput, previewOrder, previewOrderInput } from "../services/checkout";
import type { Ctx } from "../services/context";
import type { OrderWatcher } from "../services/order-watcher";
import { cancelOrder, cancelOrderInput, listOrders, trackOrder } from "../services/orders";
import { shareCart, stopSharing } from "../services/group";
import { usualOrder } from "../services/usual";

const SSE_HEARTBEAT_MS = 15_000;

export function commerceRoutes(ctx: Ctx, watcher: OrderWatcher) {
  const router = Router();
  router.use(requireAuth(ctx.db));
  const user = (res: Parameters<typeof getAuth>[0]) => getAuth(res).userId;

  // POST, not GET: the filters are typed JSON (numbers, booleans), not query-string text.
  router.post("/restaurants/search", async (req, res) => {
    res.json(await searchRestaurants(ctx, user(res), searchInput.parse(req.body ?? {})));
  });

  router.get("/restaurants/:id/menu", async (req, res) => {
    const onlySafe = z.enum(["true", "false"]).optional().parse(req.query.only_safe) === "true";
    res.json(await getMenu(ctx, user(res), req.params.id, onlySafe));
  });

  router.get("/cart", async (_req, res) => {
    res.json(await viewCart(ctx, user(res)));
  });

  router.post("/cart/items", async (req, res) => {
    res.json(await addToCart(ctx, user(res), addToCartInput.parse(req.body)));
  });

  router.patch("/cart/items/:dishId", async (req, res) => {
    const input = updateCartItemInput.parse({ ...req.body, dish_id: req.params.dishId });
    res.json(await updateCartItem(ctx, user(res), input));
  });

  router.delete("/cart", async (_req, res) => {
    res.json(await clearCart(ctx, user(res)));
  });

  // Group order: the host opens or closes a share link for their cart.
  router.post("/cart/share", async (_req, res) => {
    res.json(await shareCart(ctx, user(res)));
  });

  router.delete("/cart/share", async (_req, res) => {
    res.json(await stopSharing(ctx, user(res)));
  });

  router.post("/orders/preview", async (req, res) => {
    res.json(await previewOrder(ctx, user(res), previewOrderInput.parse(req.body ?? {})));
  });

  router.post("/orders", async (req, res) => {
    const result = await placeOrder(ctx, user(res), placeOrderInput.parse(req.body));
    res.status(result.already_placed ? 200 : 201).json(result);
  });

  router.get("/orders/usual", async (_req, res) => {
    res.json(await usualOrder(ctx, user(res)));
  });

  router.get("/orders", async (_req, res) => {
    res.json(await listOrders(ctx, user(res)));
  });

  router.get("/orders/latest", async (_req, res) => {
    res.json(await trackOrder(ctx, user(res)));
  });

  router.get("/orders/:id", async (req, res) => {
    res.json(await trackOrder(ctx, user(res), req.params.id));
  });

  router.post("/orders/:id/cancel", async (req, res) => {
    const input = cancelOrderInput.parse({ ...req.body, order_id: req.params.id });
    res.json(await cancelOrder(ctx, user(res), input));
  });

  /** Server-Sent Events: one "status" event now, then one per change, until delivered. */
  router.get("/orders/:id/stream", async (req, res) => {
    let open = true;
    const send = (data: unknown) => {
      if (open) res.write(`event: status\ndata: ${JSON.stringify(data)}\n\n`);
    };
    // watch() throws NOT_FOUND before we send any headers, so the error handler can answer 404.
    const stop = await watcher.watch(user(res), req.params.id, (tracking) => {
      if (!res.headersSent) {
        res.writeHead(200, {
          "content-type": "text/event-stream",
          // no-transform: proxies (the Next.js /api rewrite, Vercel) must not gzip this stream,
          // because compressing buffers it and the browser would get no status updates.
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
        });
      }
      send(tracking);
      if (tracking.status === "DELIVERED" || tracking.status === "CANCELLED") res.end();
    });
    // A comment line now and then stops proxies from closing a quiet connection.
    const heartbeat = setInterval(() => open && res.write(": keep-alive\n\n"), SSE_HEARTBEAT_MS);
    res.on("close", () => {
      open = false;
      clearInterval(heartbeat);
      stop();
    });
  });

  return router;
}
