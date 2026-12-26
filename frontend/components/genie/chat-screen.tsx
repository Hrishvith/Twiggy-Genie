"use client";
/**
 * The /chat screen: chat, tool trace and cart. Three columns on desktop, tabs on mobile.
 *
 * useChat streams replies from /genie. Everything else is derived from the messages
 * (lib/ui/derive.ts). The cart also comes from GET /api/cart when the page opens and after
 * every reply, so the panel matches the server (e.g. empty after an order is placed).
 * The conversation is kept in this browser's localStorage.
 */
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { RotateCcw, UserRound, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { type MealSlot, mealSlot } from "@/lib/agent/moment";
import { messageText } from "@/lib/agent/facts";
import type { GenieMessage } from "@/lib/agent/types";
import { api, type Me } from "@/lib/ui/api-client";
import { latestCart, pendingConfirmation, traceEntries } from "@/lib/ui/derive";
import type { Cart, Usual } from "@/lib/ui/shapes";
import { canSpeak, speak, stopSpeaking } from "@/lib/ui/voice";
import { cn } from "@/lib/utils";
import { AppHeader } from "./app-header";
import { CartPanel } from "./cart-panel";
import { Composer } from "./composer";
import { ConfirmCard } from "./confirm-card";
import { MessageList, type Suggestion } from "./message-list";
import { TracePanel } from "./trace-panel";

type Tab = "chat" | "trace" | "cart";
const SAVED_MESSAGES = 60;
/** Starters for the empty chat, by meal time in India (lib/agent/moment.ts). */
const STARTERS: Record<MealSlot, string[]> = {
  breakfast: ["A light breakfast", "Idli or dosa for breakfast"],
  lunch: ["A light lunch", "Something spicy under ₹300 that arrives in 30 minutes"],
  snacks: ["Evening snacks with chai", "Chaat under ₹200"],
  dinner: ["Dinner for two", "A biryani tonight"],
  "late-night": ["Late-night cravings from places open till 2 AM"],
};
function starters(now: Date): Suggestion[] {
  return [...STARTERS[mealSlot(now)], "Masala dosa for two", "Where is my order?"].map((text) => ({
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
  const [tab, setTab] = useState<Tab>("chat");
  const [serverCart, setServerCart] = useState<Cart>();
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
  const pending = useMemo(() => (busy ? null : pendingConfirmation(messages)), [busy, messages]);
  // While a reply streams, show the newest cart result at once; otherwise the server's cart.
  const cart = (busy ? latestCart(messages.slice(-1)) : undefined) ?? serverCart;
  const cartCount = cart?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;
  const send = (text: string) => {
    setTab("chat");
    void sendMessage({ text });
  };

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader me={me}>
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
        <Button variant="ghost" size="icon" asChild aria-label="Profile">
          <Link href="/profile">
            <UserRound />
          </Link>
        </Button>
      </AppHeader>

      <nav
        className="grid grid-cols-3 border-b bg-background text-sm lg:hidden"
        aria-label="Panels"
      >
        {(["chat", "trace", "cart"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "border-b-2 py-2 font-medium capitalize",
              tab === t
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground",
            )}
          >
            {t === "trace"
              ? `Trace (${trace.length})`
              : t === "cart"
                ? `Cart (${cartCount})`
                : "Chat"}
          </button>
        ))}
      </nav>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)_minmax(0,20rem)] lg:divide-x">
        <section className={cn("min-h-0 flex-col", tab === "chat" ? "flex" : "hidden", "lg:flex")}>
          <MessageList
            messages={messages}
            trace={trace}
            name={me.name}
            busy={busy}
            onSend={send}
            suggestions={usual ? [usual, ...starters(new Date())] : starters(new Date())}
            footer={
              <>
                {pending && <ConfirmCard pending={pending} disabled={busy} onSend={send} />}
                {error && (
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                    {error.message.includes("UNAUTHORIZED") ? (
                      <>
                        Your session ended.{" "}
                        <Link href="/login" className="font-semibold underline">
                          Log in again
                        </Link>
                      </>
                    ) : (
                      <>
                        Genie could not reply.
                        <Button size="sm" variant="outline" onClick={() => void regenerate()}>
                          Try again
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </>
            }
          />
          <Composer busy={busy} onSend={send} onStop={() => void stop()} />
        </section>
        <Panel title="Tool trace" visible={tab === "trace"}>
          <TracePanel entries={trace} />
        </Panel>
        <Panel title="Your cart" visible={tab === "cart"}>
          <CartPanel cart={cart} />
        </Panel>
      </div>
    </div>
  );
}

function Panel({
  title,
  visible,
  children,
}: {
  title: string;
  visible: boolean;
  children: React.ReactNode;
}) {
  return (
    <aside
      className={cn("min-h-0 flex-col bg-secondary/30", visible ? "flex" : "hidden", "lg:flex")}
    >
      <h2 className="hidden border-b px-4 py-2.5 font-heading text-sm font-semibold lg:block">
        {title}
      </h2>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </aside>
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
