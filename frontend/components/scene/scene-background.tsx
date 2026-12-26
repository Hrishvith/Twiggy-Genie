"use client";
/**
 * The fixed layer behind a page that holds the 3D pizza scene.
 *   full: log-in and sign-up, the diner beside the form at full strength.
 *   soft: the chat page, faded right back so messages stay easy to read.
 * three.js loads only in the browser (ssr: false) and in its own chunk, so it never slows the
 * first paint. People who ask their system for reduced motion get a still picture.
 */
import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const PizzaScene = dynamic(() => import("./pizza-scene"), { ssr: false });

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

export function SceneBackground({ variant }: { variant: "full" | "soft" }) {
  const reducedMotion = usePrefersReducedMotion();
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none fixed inset-0 -z-10", variant === "soft" && "opacity-15")}
    >
      <PizzaScene placement={variant === "full" ? "side" : "center"} animate={!reducedMotion} />
    </div>
  );
}
