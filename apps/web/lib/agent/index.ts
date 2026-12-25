/** Genie's agent code, importable by the evals as "@twiggy/web/agent". */
export { fetchProfile } from "./api";
export { type Extraction, extractionSchema, extractIntent } from "./extract";
export * from "./facts";
export { type PendingConfirmation, pendingConfirmation, type PreviewSummary } from "./confirmation";
export { fallbackReply, LAST_STEP_INSTRUCTION } from "./fallback";
export { checkPlaceOrder, type GateDecision } from "./gate";
export { genieStream, type GenieTurn, MAX_STEPS, statedPriceCap } from "./genie";
export { runGenieTurn } from "./headless";
export { chatModel, modelSettings } from "./model";
export {
  askedLastTurn,
  asksForUsual,
  type Decision,
  decideNextMove,
  isAffirmative,
  type MoveContext,
  showedOptionsLastTurn,
} from "./policy";
export type { GenieMessage, GenieMetadata, Move, Profile, TokenUsage } from "./types";
