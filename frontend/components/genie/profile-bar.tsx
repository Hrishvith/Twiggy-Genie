/**
 * The rules Genie is following right now (diet, allergies, city, budget), on every screen size,
 * with a link to change them. These come from the profile, which the server applies to every
 * search, cart change and order, whoever is calling.
 */
import { Pencil, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { dietName } from "@/components/food/diet-mark";
import type { Me } from "@/lib/ui/api-client";
import { rupees } from "@/lib/ui/derive";
import { allergenWord } from "@/lib/ui/filter-summary";

export function ProfileBar({ profile }: { profile: Me["profile"] }) {
  const rules = [
    profile.diet === "nonveg" ? "Non-veg (eats anything)" : `${dietName(profile.diet)} only`,
    profile.allergens.length
      ? `No ${profile.allergens.map(allergenWord).join(", ")}`
      : "No allergies set",
    profile.city,
    profile.default_budget ? `Budget ${rupees(profile.default_budget)}` : "No budget set",
  ];
  return (
    <div className="flex items-center gap-3 border-b bg-card px-4 py-2 text-sm">
      <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">Genie follows: </span>
        {rules.map((rule, i) => (
          <span key={rule}>
            {i > 0 && <span className="text-muted-foreground"> · </span>}
            {rule}
          </span>
        ))}
      </p>
      <Link
        href="/profile"
        className="touch-target inline-flex shrink-0 items-center gap-1 rounded-sm font-semibold text-primary hover:underline"
      >
        <Pencil className="size-4" aria-hidden /> Edit
      </Link>
    </div>
  );
}
