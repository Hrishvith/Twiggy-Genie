/** Diet, allergy and city pickers, shared by sign-up and the profile page. */
import { ALLERGENS, CITIES, DIETS } from "@twiggy/core";
import { allergenName, dietName } from "@/components/food/diet-mark";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type Diet = (typeof DIETS)[number];

export function DietPicker({
  value,
  onChange,
}: {
  value: Diet | null;
  onChange: (diet: Diet) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">Diet</legend>
      <div className="flex flex-wrap gap-2">
        {DIETS.map((diet) => (
          <Chip key={diet} selected={value === diet} onClick={() => onChange(diet)}>
            {dietName(diet)}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

export function AllergenPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (allergens: string[]) => void;
}) {
  const toggle = (a: string) =>
    onChange(value.includes(a) ? value.filter((x) => x !== a) : [...value, a]);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-semibold">Allergies</legend>
      <div className="flex flex-wrap gap-2">
        {ALLERGENS.map((a) => (
          <Chip key={a} selected={value.includes(a)} onClick={() => toggle(a)}>
            {allergenName(a)}
          </Chip>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Dishes with these never reach your cart. Peanut and tree nut are separate: pick both for all
        nuts.
      </p>
    </fieldset>
  );
}

export function CityPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (city: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="city">City</Label>
      <select
        id="city"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 rounded-md border border-input bg-card px-3 text-base"
      >
        <option value="" disabled>
          Choose your city
        </option>
        {CITIES.map((city) => (
          <option key={city}>{city}</option>
        ))}
      </select>
    </div>
  );
}

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "touch-target min-h-10 rounded-full border px-4 py-2 text-sm font-medium capitalize transition-colors",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-card hover:border-primary",
      )}
    >
      {children}
    </button>
  );
}
