/** The signed-in user: read self, change profile, create a token for Claude Desktop or Cursor. */
import { Router } from "express";
import { getAuth, requireAuth, requireSession } from "../auth/middleware";
import { issueToken } from "../auth/tokens";
import type { Db } from "../db/client";
import { getMe, updateProfile } from "../services/users";
import { profileBody } from "./schemas";

export function meRoutes(db: Db) {
  const router = Router();
  router.use(requireAuth(db));

  router.get("/", async (_req, res) => {
    res.json(await getMe(db, getAuth(res).userId));
  });

  router.put("/profile", requireSession, async (req, res) => {
    const { userId } = getAuth(res);
    await updateProfile(db, userId, profileBody.parse(req.body));
    res.json(await getMe(db, userId));
  });

  router.post("/mcp-token", requireSession, async (_req, res) => {
    const token = await issueToken(db, getAuth(res).userId, "mcp");
    // Shown once. We keep only its hash and cannot show it again.
    res.status(201).json({ token });
  });

  return router;
}
