/**
 * Public group-order routes: a friend with the link needs no account. The code in the URL is the
 * only key, so unknown codes get 404 and requests are rate-limited per IP. Rules live in
 * services/group.ts.
 */
import { Router } from "express";
import type { Config } from "../config";
import { addGroupItem, groupAddInput, groupView } from "../services/group";
import type { Ctx } from "../services/context";
import { limitPerMinute } from "./rate-limit";

export function groupRoutes(ctx: Ctx, config: Config) {
  const router = Router();
  router.use(limitPerMinute(config.GROUP_REQUESTS_PER_MINUTE));

  router.get("/:code", async (req, res) => {
    res.json(await groupView(ctx, req.params.code));
  });

  router.post("/:code/items", async (req, res) => {
    res.json(await addGroupItem(ctx, req.params.code, groupAddInput.parse(req.body)));
  });

  return router;
}
