/** India's food mark: a square with a dot (veg green, egg amber) or a triangle (non-veg). */
import { cn } from "@/lib/utils";

const LABELS = { veg: "Vegetarian", egg: "Contains egg", nonveg: "Non-vegetarian" } as const;
const COLORS = {
  veg: "border-veg text-veg",
  egg: "border-egg text-egg",
  nonveg: "border-nonveg text-nonveg",
} as const;

export function DietMark({
  vegType,
  className,
}: {
  vegType: keyof typeof LABELS;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={LABELS[vegType]}
      title={LABELS[vegType]}
      className={cn(
        "inline-flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white",
        COLORS[vegType],
        className,
      )}
    >
      {vegType === "nonveg" ? (
        <span className="size-0 border-x-[3.5px] border-b-[6px] border-x-transparent border-b-current" />
      ) : (
        <span className="size-1.5 rounded-full bg-current" />
      )}
    </span>
  );
}

const DIET_NAMES = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-veg",
} as const;

export function dietName(diet: string) {
  return DIET_NAMES[diet as keyof typeof DIET_NAMES] ?? diet;
}

export function allergenName(allergen: string) {
  return allergen.replace("_", " ");
}
