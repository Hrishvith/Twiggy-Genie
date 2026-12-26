"use client";
/**
 * Profile: diet, allergies, city, address and usual budget, which Genie and the server apply to
 * every search and order. Also: a token for Claude Desktop or Cursor, and log out.
 */
import { ArrowLeft, Check, LogOut, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorText } from "@/components/auth-shell";
import { AppHeader } from "@/components/genie/app-header";
import { McpTokenPanel } from "@/components/mcp-token-panel";
import { PageError, PageLoading } from "@/components/page-states";
import { AllergenPicker, CityPicker, type Diet, DietPicker } from "@/components/profile-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type Me } from "@/lib/ui/api-client";
import { useMe } from "@/lib/ui/use-me";

export default function ProfilePage() {
  const router = useRouter();
  const user = useMe();

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login");
  }

  return (
    <div className="min-h-dvh">
      <AppHeader>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/orders">
            <ReceiptText /> Orders
          </Link>
        </Button>
        <Button variant="ghost" size="sm" onClick={logout}>
          <LogOut /> Log out
        </Button>
      </AppHeader>
      {user.state === "loading" && <PageLoading label="Loading your profile…" />}
      {user.state === "error" && <PageError onRetry={user.retry} />}
      {user.state === "ready" && (
        <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
          <div className="flex flex-col gap-1">
            <Link
              href="/chat"
              className="touch-target flex w-fit items-center gap-1 rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              <ArrowLeft className="size-4" aria-hidden /> Back to chat
            </Link>
            <h1 className="text-3xl">Your profile</h1>
            <p className="text-muted-foreground">
              {user.me.name} · {user.me.email}
            </p>
          </div>
          <ProfileForm me={user.me} onSaved={user.setMe} />
          <McpTokenPanel />
        </main>
      )}
    </div>
  );
}

/** The editable profile. Starts from the saved values; the server validates every field again. */
function ProfileForm({ me, onSaved }: { me: Me; onSaved: (me: Me) => void }) {
  const router = useRouter();
  const [diet, setDiet] = useState<Diet | null>(me.profile.diet);
  const [allergens, setAllergens] = useState<string[]>(me.profile.allergens);
  const [city, setCity] = useState(me.profile.city);
  const [address, setAddress] = useState(me.profile.address_line);
  const [budget, setBudget] = useState(me.profile.default_budget?.toString() ?? "");
  const [status, setStatus] = useState<{ error?: string; saved?: boolean; busy?: boolean }>({});

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus({ busy: true });
    try {
      const body = {
        diet,
        allergens,
        city,
        address_line: address,
        default_budget: budget ? Number(budget) : null,
      };
      onSaved(await api<Me>("/me/profile", { method: "PUT", body }));
      setStatus({ saved: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) router.replace("/login?expired=1");
      else setStatus({ error: (error as Error).message });
    }
  }

  return (
    <form
      onSubmit={save}
      aria-labelledby="safety-heading"
      className="flex flex-col gap-6 rounded-2xl border bg-card p-5 shadow-card"
    >
      <div>
        <h2 id="safety-heading" className="text-xl">
          What Genie follows
        </h2>
        <p className="text-muted-foreground">
          Genie and the server apply this to every search, cart and order.
        </p>
      </div>
      <DietPicker value={diet} onChange={setDiet} />
      <AllergenPicker value={allergens} onChange={setAllergens} />
      <CityPicker value={city} onChange={setCity} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="address">Delivery address</Label>
        <Input
          id="address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          minLength={3}
          required
          aria-describedby="address-help"
        />
        <p id="address-help" className="text-sm text-muted-foreground">
          Orders always go here. Nobody, not even Genie, can change it during an order. Delivery
          times are worked out from the centre of your city.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="budget">Usual budget per order (₹, optional)</Label>
        <Input
          id="budget"
          type="number"
          min={1}
          inputMode="numeric"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          aria-describedby="budget-help"
          className="max-w-48"
        />
        <p id="budget-help" className="text-sm text-muted-foreground">
          Genie warns you before you confirm an order above it.
        </p>
      </div>
      <ErrorText text={status.error ?? ""} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={status.busy}>
          {status.busy ? "Saving…" : "Save changes"}
        </Button>
        <p role="status" className="flex items-center gap-1 font-semibold text-success">
          {status.saved && (
            <>
              <Check className="size-4" aria-hidden /> Saved
            </>
          )}
        </p>
      </div>
    </form>
  );
}
