"use client";
/**
 * The /chat screen. Desktop (1024px+): chat (widest), a narrower tool trace that folds away, and
 * the cart on the right. Tablet (768px+): chat or trace on the left, the cart always on the right.
 * Phone: Chat, Cart and Trace tabs. The profile bar on top shows the rules Genie follows.
 *
 * useChat streams replies from /genie. Everything else is derived from the messages
 * (lib/ui/derive.ts). The cart also comes from GET /api/cart when the page opens and after
 * every reply, so the panel matches the server (e.g. empty after an order is placed).
 * The user can also change the cart by hand (Add on dish cards, −/+ in the cart panel): those
 * call the cart API directly, which runs the same server-side checks as Genie's tools.
 * The conversation is kept in this browser's localStorage.
 */
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  ReceiptText,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { mealSlot } from "@/lib/agent/moment";
import { messageText } from "@/lib/agent/facts";
import type { GenieMessage } from "@/lib/agent/types";
import { api, ApiError, type Me } from "@/lib/ui/api-client";
import { type CartActions, CartActionsContext, type CartNotice } from "@/lib/ui/cart-actions";
import { latestCart, traceEntries } from "@/lib/ui/derive";
import { errorHelp } from "@/lib/ui/error-help";
import { useOnline } from "@/lib/ui/use-online";
import { OfflineBanner, SessionEnded } from "@/components/page-states";
import { previewCard } from "@/lib/ui/preview-card";
import type { Cart, Usual } from "@/lib/ui/shapes";
import { starterPrompts } from "@/lib/ui/starter-prompts";
import { canSpeak, speak, stopSpeaking } from "@/lib/ui/voice";
import { cn } from "@/lib/utils";
import { AppHeader } from "./app-header";
import { CartPanel } from "./cart-panel";
import { Composer } from "./composer";
import { ConfirmCard, REFRESH_TEXT } from "./confirm-card";
import { ErrorNotice } from "./error-notice";
import { EmptyState } from "./empty-state";
import { MessageList, type Suggestion } from "./message-list";
import { ProfileBar } from "./profile-bar";
import { TracePanel } from "./trace-panel";

type Tab = "chat" | "trace" | "cart";
const SAVED_MESSAGES = 60;
/** The empty chat's four prompts, for this user's diet and city and the time of day. */
function starters(me: Me, now: Date): Suggestion[] {
  const { diet, city } = me.profile;
  return starterPrompts({ diet, city, slot: mealSlot(now) }).map((text) => ({
    label: text,
    text,
  }));
}

export function ChatScreen({ me }: { me: Me }) {
  const storageKey = `genie-chat-${me.id}`;
  const [saved] = useState(() => loadMessages(storageKey));
  const { messages, sendMessage, status, error, stop, setMessages, regenerate } =
    useChat<GenieMessage>({
      id: me.id,
      messages: saved,
      transport: new DefaultChatTransport({ api: "/genie" }),
    });
  const busy = status === "submitted" || status === "streaming";
  const online = useOnline();
  const [tab, setTab] = useState<Tab>("chat");
  const [traceOpen, setTraceOpen] = useState(
    () => localStorage.getItem("genie-trace") !== "closed",
  );
  const [serverCart, setServerCart] = useState<Cart>();
  const [pendingDishId, setPendingDishId] = useState<string | null>(null);
  const [notice, setNotice] = useState<CartNotice | null>(null);
  // messages.length when the cart was last changed by hand: an older preview no longer counts.
  const [handEditAt, setHandEditAt] = useState<number | null>(null);
  // Developer view: /chat?debug=1 shows the raw MCP data in the tool trace.
  const [debug] = useState(() => new URLSearchParams(window.location.search).get("debug") === "1");
  const [usual, setUsual] = useState<Suggestion | null>(null);
  const [speakReplies, setSpeakReplies] = useState(
    () => localStorage.getItem("genie-speak") === "on",
  );

  // Read each finished reply aloud when the speaker is on.
  const wasBusy = useRef(busy);
  useEffect(() => {
    const finished = wasBusy.current && !busy;
    wasBusy.current = busy;
    const last = messages.at(-1);
    if (finished && speakReplies && last?.role === "assistant") speak(messageText(last));
  }, [busy, messages, speakReplies]);

  // "Your usual from X?" on the empty chat: the server offers it only if still safe and open.
  const empty = messages.length === 0;
  useEffect(() => {
    if (!empty) return;
    api<Usual>("/orders/usual").then(
      ({ usual: u }) => {
        setUsual(
          u
            ? {
                label: `Your usual: ${u.usual_quantity} × ${u.dish.name} from ${u.restaurant.name}?`,
                text: "Order my usual",
              }
            : null,
        );
      },
      () => undefined,
    );
  }, [empty]);

  useEffect(() => {
    if (busy) return;
    localStorage.setItem(storageKey, JSON.stringify(messages.slice(-SAVED_MESSAGES)));
    api<Cart>("/cart").then(setServerCart, () => undefined);
  }, [busy, messages, storageKey]);

  const trace = useMemo(() => traceEntries(messages), [messages]);
  const editedSincePreview = handEditAt === messages.length;
  // The confirmation card's step and state (lib/ui/preview-card.ts). Hidden while Genie replies.
  const card = useMemo(
    () => (busy ? null : previewCard(messages, { handEdited: editedSincePreview })),
    [busy, editedSincePreview, messages],
  );
  // While a reply streams, show the newest cart result at once; otherwise the server's cart.
  const cart = (busy ? latestCart(messages.slice(-1)) : undefined) ?? serverCart;
  const cartCount = cart?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;
  const send = (text: string) => {
    setTab("chat");
    setNotice(null);
    void sendMessage({ text });
  };

  /** Runs one hand edit of the cart and reports the result, or the server's refusal. */
  async function editCart(dishId: string, request: () => Promise<Cart>, done: string) {
    setPendingDishId(dishId);
    setNotice(null);
    try {
      const next = await request();
      setServerCart(next);
      setHandEditAt(messages.length);
      const count = next.items.reduce((n, i) => n + i.quantity, 0);
      setNotice({
        text: count ? `${done} Cart: ${count} item${count > 1 ? "s" : ""} · ₹${next.total}.` : done,
        canPreview: count > 0,
      });
    } catch (e) {
      const error =
        e instanceof ApiError
          ? { code: e.code, message: e.message, details: e.details }
          : { code: "ERROR", message: "That did not work." };
      setNotice({
        text: error.message,
        help: errorHelp(error),
        replaceWith: error.code === "RESTAURANT_MISMATCH" ? replaceOffer(dishId) : undefined,
      });
    } finally {
      setPendingDishId(null);
    }
  }
  const names = useRef(new Map<string, string>());
  const replaceOffer = (dishId: string) => ({
    dishId,
    name: names.current.get(dishId) ?? "this dish",
  });

  const cartActions: CartActions = {
    pendingDishId,
    disabled: busy,
    add: (dishId, name, replaceCart = false) => {
      names.current.set(dishId, name);
      return editCart(
        dishId,
        () =>
          api<Cart>("/cart/items", {
            method: "POST",
            body: { dish_id: dishId, quantity: 1, replace_cart: replaceCart },
          }),
        `Added ${name}.`,
      );
    },
    setQuantity: (dishId, quantity) => {
      const name = cart?.items.find((i) => i.dish_id === dishId)?.name ?? "the dish";
      return editCart(
        dishId,
        () => api<Cart>(`/cart/items/${dishId}`, { method: "PATCH", body: { quantity } }),
        quantity === 0 ? `Removed ${name}.` : `${name}: now ${quantity}.`,
      );
    },
  };

  return (
    <CartActionsContext.Provider value={cartActions}>
      <div className="relative flex h-dvh flex-col overflow-hidden">
        <AppHeader>
          {canSpeak() && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={speakReplies ? "Stop reading replies aloud" : "Read replies aloud"}
              aria-pressed={speakReplies}
              onClick={() => {
                const next = !speakReplies;
                setSpeakReplies(next);
                localStorage.setItem("genie-speak", next ? "on" : "off");
                if (!next) stopSpeaking();
              }}
            >
              {speakReplies ? <Volume2 /> : <VolumeX />}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              setMessages([]);
              localStorage.removeItem(storageKey);
            }}
          >
            <RotateCcw /> New chat
          </Button>
          <Button variant="ghost" size="icon" asChild aria-label="Your orders">
            <Link href="/orders">
              <ReceiptText />
            </Link>
          </Button>
          <Button variant="ghost" size="icon" asChild aria-label="Profile">
            <Link href="/profile">
              <UserRound />
            </Link>
          </Button>
        </AppHeader>

        {!online && <OfflineBanner />}
        <ProfileBar profile={me.profile} />

        <nav
          className="grid grid-cols-3 border-b bg-background md:grid-cols-2 lg:hidden"
          aria-label="Panels"
        >
          <TabButton active={tab === "chat"} onClick={() => setTab("chat")}>
            Chat
          </TabButton>
          <TabButton active={tab === "cart"} onClick={() => setTab("cart")} className="md:hidden">
            Cart <Count n={cartCount} label="items" />
          </TabButton>
          <TabButton active={tab === "trace"} onClick={() => setTab("trace")}>
            Trace <Count n={trace.length} label="tool calls" />
          </TabButton>
        </nav>

        <main className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_20rem] lg:grid-cols-[minmax(0,1fr)_auto_22rem] lg:divide-x">
          <section
            aria-label="Chat"
            className={cn(
              "min-h-0 flex-col md:col-start-1 md:row-start-1",
              tab === "chat" ? "flex" : "hidden",
              tab === "trace" ? "md:hidden" : "md:flex",
              "lg:flex",
            )}
          >
            <MessageList
              messages={messages}
              trace={trace}
              busy={busy}
              onSend={send}
              empty={
                <EmptyState
                  name={me.name}
                  suggestions={
                    usual
                      ? [usual, ...starters(me, new Date()).slice(0, 3)]
                      : starters(me, new Date())
                  }
                  onSend={send}
                />
              }
              footer={
                <>
                  {card && !(card.status === "stale" && cartCount === 0) && (
                    <ConfirmCard
                      key={`${card.preview.confirmation_id}-${card.step}`}
                      card={card}
                      busy={busy}
                      onSend={send}
                    />
                  )}
                  {notice && (
                    <HandEditNotice
                      notice={notice}
                      busy={busy}
                      onReplace={(r) => void cartActions.add(r.dishId, r.name, true)}
                      onDismiss={() => setNotice(null)}
                      onPreview={() => send(REFRESH_TEXT)}
                    />
                  )}
                  {error &&
                    (error.message.includes("UNAUTHORIZED") ? (
                      <SessionEnded />
                    ) : (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-danger-surface p-3"
                      >
                        <p className="flex-1 font-medium text-destructive">
                          {online
                            ? "Genie could not reply."
                            : "Genie could not reply because you are offline."}
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!online}
                          onClick={() => void regenerate()}
                        >
                          Try again
                        </Button>
                      </div>
                    ))}
                </>
              }
            />
            <Composer busy={busy} offline={!online} onSend={send} onStop={() => void stop()} />
          </section>

          <aside
            aria-label="Tool trace"
            className={cn(
              "min-h-0 flex-col bg-muted/50 md:col-start-1 md:row-start-1 lg:col-start-2",
              tab === "trace" ? "flex" : "hidden",
              "lg:flex",
              traceOpen ? "lg:w-80" : "lg:w-14",
            )}
          >
            <div className="hidden items-center gap-2 border-b px-3 py-2 lg:flex">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-expanded={traceOpen}
                aria-label={traceOpen ? "Fold the tool trace away" : "Show the tool trace"}
                onClick={() => {
                  localStorage.setItem("genie-trace", traceOpen ? "closed" : "open");
                  setTraceOpen(!traceOpen);
                }}
              >
                {traceOpen ? <PanelRightClose /> : <PanelRightOpen />}
              </Button>
              {traceOpen && (
                <h2 className="text-base">
                  {debug ? "Tool trace · developer view" : "Tool trace"}{" "}
                  <span className="font-normal text-muted-foreground">({trace.length})</span>
                </h2>
              )}
            </div>
            <div className={cn("min-h-0 flex-1 overflow-y-auto", !traceOpen && "lg:hidden")}>
              <TracePanel entries={trace} debug={debug} />
            </div>
          </aside>

          <aside
            aria-label="Your cart"
            className={cn(
              "min-h-0 flex-col bg-card md:flex md:border-l lg:border-l-0",
              tab === "cart" ? "flex" : "hidden",
            )}
          >
            <h2 className="hidden border-b px-4 py-3 text-base md:block">
              Your cart <Count n={cartCount} label="items" />
            </h2>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <CartPanel cart={cart} />
            </div>
          </aside>
        </main>
      </div>
    </CartActionsContext.Provider>
  );
}

function TabButton({
  active,
  onClick,
  className,
  children,
}: {
  active: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex min-h-12 items-center justify-center gap-2 border-b-2 font-semibold",
        active ? "border-primary text-primary" : "border-transparent text-muted-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** A small count bubble, e.g. the number of items in the cart. */
function Count({ n, label }: { n: number; label: string }) {
  return (
    <span
      className="inline-flex min-w-6 items-center justify-center rounded-full bg-secondary px-2 text-sm font-semibold text-secondary-foreground"
      aria-label={`${n} ${label}`}
    >
      {n}
    </span>
  );
}

function loadMessages(key: string): GenieMessage[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as GenieMessage[]) : [];
  } catch {
    return [];
  }
}

/**
 * The result of a hand edit under the chat: what changed, or the server's refusal in plain words.
 * A dish from another restaurant asks first: "Yes, replace my cart" or "Keep my cart".
 * A changed cart also switches the confirmation card off (it offers "Refresh preview").
 */
function HandEditNotice({
  notice,
  busy,
  onReplace,
  onDismiss,
  onPreview,
}: {
  notice: CartNotice;
  busy: boolean;
  onReplace: (r: NonNullable<CartNotice["replaceWith"]>) => void;
  onDismiss: () => void;
  onPreview: () => void;
}) {
  if (notice.help) {
    const replaceWith = notice.replaceWith;
    const help = replaceWith
      ? {
          ...notice.help,
          text: `A cart holds dishes from one restaurant. Replace your cart with ${replaceWith.name}?`,
        }
      : { ...notice.help, steps: [] };
    return (
      <ErrorNotice
        help={help}
        busy={busy}
        onStep={(step) =>
          step.label === "Keep my cart" ? onDismiss() : replaceWith && onReplace(replaceWith)
        }
      />
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3" role="status">
      <p className="flex-1">{notice.text}</p>
      {notice.canPreview && (
        <Button size="sm" disabled={busy} onClick={onPreview}>
          Show the order preview
        </Button>
      )}
    </div>
  );
}
