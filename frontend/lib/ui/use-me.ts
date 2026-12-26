"use client";
/**
 * Loads the signed-in user (GET /api/me) for a page, with the three states every page shows:
 * loading, ready, or could-not-load (with retry). A 401 means the session ended: go to the
 * log-in page, which then says so (/login?expired=1).
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Me } from "./api-client";

export type MeState =
  | { state: "loading" }
  | { state: "error"; retry: () => void }
  | { state: "ready"; me: Me; setMe: (me: Me) => void };

export function useMe(): MeState {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    api<Me>("/me").then(
      (data) => live && setMe(data),
      (error: unknown) => {
        if (!live) return;
        if (error instanceof ApiError && error.status === 401) router.replace("/login?expired=1");
        else setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [router, attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  if (me) return { state: "ready", me, setMe };
  if (failed) return { state: "error", retry };
  return { state: "loading" };
}
