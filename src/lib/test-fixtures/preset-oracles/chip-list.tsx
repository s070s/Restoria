import { Check } from "lucide-react";
import type { ChipListVariant } from "@/components/shared/chip-list";
import { Reveal } from "@/components/shared/reveal";

/*
 * The FROZEN old markup of `ChipList`, the chip list of `expertise` and `insurance` (test oracle, plan 42 phase 3,
 * DESIGN-PHASES-2-5 §3.3): as it was before the site drew it from its preset, verbatim. Test code only.
 */

interface ChipListProps {
  /** The names, in the owner's order (`readers.getPractice(locale).expertise` / `.insurance`). */
  items: readonly string[];
  /** `chips` (default): centred rounded chips that fade in. `checklist`: a one / two-column list with a check mark per name. */
  variant?: ChipListVariant;
}

/**
 * The list block of the expertise and insurance sections (plan 34, DESIGN §5.1). Each section keeps its
 * own wrapper (`py-12` vs `section-y`) and heading; this is only what sits under the heading. `chips` is
 * byte for byte the block both sections rendered before (`chip-list.test.ts`). `checklist` is a plain
 * `<ul>` with a base column (`grid-cols-1`, phone-safe) and no `Reveal`. An empty list renders nothing.
 */
export function ChipListOracle({ items, variant = "chips" }: ChipListProps) {
  if (items.length === 0) return null;

  if (variant === "checklist") {
    return (
      <ul className="mx-auto mt-8 grid max-w-2xl grid-cols-1 gap-x-8 gap-y-3 text-left sm:grid-cols-2">
        {items.map((name, index) => (
          <li key={`${index}-${name}`} className="flex items-start gap-3 text-foreground/85">
            <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-gold" />
            <span className="min-w-0 break-words">{name}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Reveal className="mt-8 flex flex-wrap justify-center gap-3">
      {items.map((name, index) => (
        <span
          key={`${index}-${name}`}
          className="rounded-full border border-border px-4 py-1.5 text-xs font-medium tracking-wide text-foreground/85 case-labels"
        >
          {name}
        </span>
      ))}
    </Reveal>
  );
}
