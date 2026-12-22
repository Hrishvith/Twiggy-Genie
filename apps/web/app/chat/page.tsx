"use client";
/** Loads the signed-in user, then shows the chat. A dead session goes back to /login. */
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChatScreen } from "@/components/genie/chat-screen";
import { api, ApiError, type Me } from "@/lib/ui/api-client";

export default function ChatPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<Me>("/me").then(setMe, (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) router.replace("/login");
      else setFailed(true);
    });
  }, [router]);

  if (me) return <ChatScreen key={me.id} me={me} />;
  return (
    <div className="flex h-dvh items-center justify-center text-sm text-muted-foreground">
      {failed ? (
        "Could not reach Twiggy. Please refresh."
      ) : (
        <Loader2 className="size-5 animate-spin" />
      )}
    </div>
  );
}
