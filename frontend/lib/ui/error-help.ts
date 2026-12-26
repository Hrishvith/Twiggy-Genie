/**
 * Every error code the API and Genie can return, as a clear message plus the safe next step.
 * The steps are buttons that send an ordinary chat message (the user could type the same), so
 * they never bypass Genie's checks or the server's. Codes come from backend/src/services and
 * lib/agent/gate.ts; an unknown code falls back to the server's own message.
 */
import { plainBlockReason } from "./filter-summary";

export type NextStep = { label: string; message: string };
export type ErrorHelp = {
  tone: "warning" | "danger";
  title: string;
  text: string;
  steps: NextStep[];
};

type ToolError = { code: string; message: string; details?: Record<string, unknown> };

const REFRESH: NextStep = { label: "Refresh preview", message: "Show my order preview" };
const SAFE_ALTERNATIVE: NextStep = {
  label: "Find a safe alternative",
  message: "Find me a safe alternative",
};
const TRY_AGAIN: NextStep = { label: "Try again", message: "Please try that again" };

export function errorHelp(error: ToolError): ErrorHelp {
  const d = error.details ?? {};
  const rupees = (n: unknown) => `₹${Number(n).toLocaleString("en-IN")}`;
  switch (error.code) {
    case "RESTAURANT_CLOSED":
      return {
        tone: "warning",
        title: "This restaurant is closed",
        text:
          typeof d.opens_at === "string"
            ? `It opens ${formatOpening(d.opens_at)}. Nothing from it can be ordered until then.`
            : "It is closed for the rest of today.",
        steps: [
          {
            label: "Show open restaurants",
            message: "Show me similar restaurants that are open now",
          },
        ],
      };
    case "RESTAURANT_MISMATCH":
      return {
        tone: "warning",
        title: "Your cart is from another restaurant",
        text: "A cart can hold dishes from one restaurant. Replace your cart with this dish?",
        steps: [
          { label: "Yes, replace my cart", message: "Yes, replace my cart with that dish" },
          { label: "Keep my cart", message: "Keep my current cart" },
        ],
      };
    case "OVER_MAX_TOTAL":
      return {
        tone: "warning",
        title: "Over your limit",
        text: `The total is ${rupees(d.total)}, above your limit of ${rupees(d.max_total)}. Genie will not raise the limit.`,
        steps: [
          {
            label: "Show cheaper choices",
            message: `Show me cheaper choices under ${rupees(d.max_total)}`,
          },
          { label: "Use fewer items", message: "Reduce the quantities to fit my limit" },
        ],
      };
    case "DIET_CONFLICT":
    case "ALLERGEN_CONFLICT":
      return {
        tone: "danger",
        title: "Not safe for you",
        text: `${plainBlockReason(error.message)} It was kept out of your cart.`,
        steps: [SAFE_ALTERNATIVE],
      };
    case "CONFIRMATION_EXPIRED":
      return {
        tone: "warning",
        title: "This preview expired",
        text: "Previews last 5 minutes, so the price and cart you confirm are always current.",
        steps: [REFRESH],
      };
    case "CONFIRMATION_NOT_FOUND":
      return {
        tone: "warning",
        title: "That preview is no longer valid",
        text: "Get a fresh preview and confirm it.",
        steps: [REFRESH],
      };
    case "PREVIEW_STALE":
      return {
        tone: "warning",
        title: "Your cart changed after the preview",
        text: "Check the new total before you confirm.",
        steps: [REFRESH],
      };
    case "CART_EMPTY":
      return {
        tone: "warning",
        title: "Your cart is empty",
        text: "Add a dish first.",
        steps: [{ label: "Suggest something", message: "Suggest something for me" }],
      };
    case "NOT_IN_CART":
      return {
        tone: "warning",
        title: "That dish is not in your cart",
        text: "It may have been removed already.",
        steps: [{ label: "Show my cart", message: "What's in my cart?" }],
      };
    case "QUANTITY_LIMIT":
      return { tone: "warning", title: "At most 20 of one dish", text: error.message, steps: [] };
    case "CANCEL_NOT_ALLOWED":
      return {
        tone: "warning",
        title: "Too late to cancel",
        text: "The kitchen has already started. Orders can be cancelled only before they are being prepared.",
        steps: [{ label: "Track my order", message: "Where is my order?" }],
      };
    case "NOT_FOUND":
      return { tone: "warning", title: "Not found", text: error.message, steps: [] };
    case "RATE_LIMITED":
      return {
        tone: "warning",
        title: "Too many requests",
        text: "Wait a few seconds, then try again.",
        steps: [TRY_AGAIN],
      };
    case "UNAUTHORIZED":
    case "SESSION_REQUIRED":
      return {
        tone: "danger",
        title: "Your session ended",
        text: "Log in again to continue.",
        steps: [],
      };
    default:
      return {
        tone: "danger",
        title: "Something went wrong",
        text: error.message || "That did not work.",
        steps: [TRY_AGAIN],
      };
  }
}

/** "Sat 6:00 pm", in Indian time. */
export function formatOpening(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
