"use client";
/** Loads the signed-in user, then shows the chat. A dead session goes back to /login. */
import { ChatScreen } from "@/components/genie/chat-screen";
import { PageError, PageLoading } from "@/components/page-states";
import { useMe } from "@/lib/ui/use-me";

export default function ChatPage() {
  const user = useMe();
  if (user.state === "ready") return <ChatScreen key={user.me.id} me={user.me} />;
  if (user.state === "error") return <PageError onRetry={user.retry} />;
  return <PageLoading label="Opening Genie…" />;
}
