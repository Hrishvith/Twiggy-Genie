"use client";
/**
 * Profile: diet, allergies, city, address and usual budget, which Genie and the server apply to
 * every search and order. Also: a token for Claude Desktop or Cursor, and log out.
 */
import { Copy, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorText } from "@/components/auth-shell";
import { AppHeader } from "@/components/genie/app-header";
import { AllergenPicker, CityPicker, type Diet, DietPicker } from "@/components/profile-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type Me } from "@/lib/ui/api-client";

const MCP_URL = process.env.NEXT_PUBLIC_MCP_URL ?? "http://localhost:4000/mcp";

export default function ProfilePage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [diet, setDiet] = useState<Diet | null>(null);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [budget, setBudget] = useState("");
  const [status, setStatus] = useState<{ error?: string; saved?: boolean }>({});
  const [token, setToken] = useState("");

  useEffect(() => {
    api<Me>("/me").then(
      (data) => {
        setMe(data);
        setDiet(data.profile.diet);
        setAllergens(data.profile.allergens);
        setCity(data.profile.city);
        setAddress(data.profile.address_line);
        setBudget(data.profile.default_budget?.toString() ?? "");
      },
      (error: unknown) =>
        error instanceof ApiError && error.status === 401 && router.replace("/login"),
    );
  }, [router]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setStatus({});
    try {
      const body = {
        diet,
        allergens,
        city,
        address_line: address,
        default_budget: budget ? Number(budget) : null,
      };
      setMe(await api<Me>("/me/profile", { method: "PUT", body }));
      setStatus({ saved: true });
    } catch (error) {
      setStatus({ error: (error as Error).message });
    }
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login");
  }

  if (!me) return <AppHeader />;
  return (
    <div className="min-h-dvh">
      <AppHeader me={me}>
        <Button variant="ghost" size="sm" onClick={logout}>
          <LogOut /> Log out
        </Button>
      </AppHeader>
      <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-8">
        <div>
          <h1 className="font-heading text-3xl font-semibold">Your profile</h1>
          <p className="text-sm text-muted-foreground">
            {me.name} · {me.email}. Genie and the server apply this to every search and order.
          </p>
        </div>
        <form onSubmit={save} className="flex flex-col gap-5 rounded-3xl border bg-card p-5">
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
            />
            <p className="text-xs text-muted-foreground">
              Orders are always delivered here. Nobody, not even Genie, can change it during an
              order. Delivery times are worked out from the centre of your city.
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
            />
            <p className="text-xs text-muted-foreground">
              Genie tells you before you confirm an order above it.
            </p>
          </div>
          <ErrorText text={status.error ?? ""} />
          {status.saved && <p className="text-sm font-medium text-veg">Saved.</p>}
          <div className="flex gap-2">
            <Button type="submit" size="lg">
              Save
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link href="/chat">Back to chat</Link>
            </Button>
          </div>
        </form>

        <section className="flex flex-col gap-3 rounded-3xl border bg-card p-5">
          <h2 className="font-heading text-xl font-semibold">Use Twiggy from Claude or Cursor</h2>
          <p className="text-sm text-muted-foreground">
            Create a token for an MCP client. It can search, fill your cart and order (with the same
            safety rules), but cannot change your profile. It is shown once.
          </p>
          {token ? (
            <>
              <div className="flex items-center gap-2">
                <code className="flex-1 overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-xs">
                  {token}
                </code>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Copy token"
                  onClick={() => navigator.clipboard.writeText(token)}
                >
                  <Copy />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                MCP URL: <code>{MCP_URL}</code>, header{" "}
                <code>Authorization: Bearer &lt;token&gt;</code>. Setup steps are in
                docs/CONNECT.md.
              </p>
            </>
          ) : (
            <Button
              variant="secondary"
              className="w-fit"
              onClick={async () =>
                setToken((await api<{ token: string }>("/me/mcp-token", { method: "POST" })).token)
              }
            >
              Create MCP token
            </Button>
          )}
        </section>
      </main>
    </div>
  );
}
