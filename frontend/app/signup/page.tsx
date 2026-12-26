"use client";
/** Sign-up asks for diet and city up front: guessing a diet could lead to an unsafe order. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthShell, ErrorText } from "@/components/auth-shell";
import { AllergenPicker, CityPicker, type Diet, DietPicker } from "@/components/profile-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/ui/api-client";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [diet, setDiet] = useState<Diet | null>(null);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!diet || !city) return setError("Please choose your diet and city.");
    setBusy(true);
    setError("");
    try {
      await api("/auth/signup", { method: "POST", body: { ...form, diet, allergens, city } });
      router.push("/chat");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <AuthShell
      title="Create your account"
      subtitle="Genie uses this to keep every order safe for you."
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" autoComplete="name" required {...field("name")} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required {...field("email")} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-describedby="password-help"
            {...field("password")}
          />
          <p id="password-help" className="text-sm text-muted-foreground">
            At least 8 characters.
          </p>
        </div>
        <DietPicker value={diet} onChange={setDiet} />
        <AllergenPicker value={allergens} onChange={setAllergens} />
        <CityPicker value={city} onChange={setCity} />
        <ErrorText text={error} />
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          Have an account?{" "}
          <Link
            href="/login"
            className="touch-target font-semibold text-primary underline-offset-4 hover:underline"
          >
            Log in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
