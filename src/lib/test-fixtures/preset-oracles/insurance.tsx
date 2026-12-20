import { useTranslations } from "next-intl";
import type { InsuranceFee } from "@/components/sections/insurance";
import type { ChipListVariant } from "@/components/shared/chip-list";
import { SectionHeading } from "./section-heading";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import type { SectionSizing } from "@/lib/section-size";
import { ChipListOracle } from "./chip-list";

/*
 * The FROZEN old markup of the `insurance` section and its fees table (test oracle, plan 42 phase 3,
 * DESIGN-PHASES-2-5 §3.3): as it was before the site drew it from its preset, verbatim. Test code only; never
 * change it.
 */

interface InsuranceProps {
  /** `readers.getPractice(locale).insurance` — derived by the section registry. */
  insurance: string[];
  kicker?: string;
  title?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** `chips` (default, the markup before plan 34) or `checklist` (`ChipList`). */
  style?: ChipListVariant;
  /** The list's «Μέγεθος» (`sizeProp`); unset = today's look. */
  size?: SectionSizing | null;
  /** The fees table under the insurers (`insuranceFees`); none, no table. */
  fees?: InsuranceFee[];
  /** The table's caption; empty falls back to the messages' «Τιμοκατάλογος». */
  feesTitle?: string;
  /** A short note under the table (e.g. «Οι τιμές περιλαμβάνουν ΦΠΑ.»); empty, none. */
  feesNote?: string;
}

/**
 * The fees table: a caption, a «Υπηρεσία / Τιμή» header row, one row per service, the note under it. When the
 * section's own heading already says the caption (`captionIsHeading`), the caption stays for screen readers only.
 */
function FeesTable({ fees, title, note, captionIsHeading = false }: { fees: InsuranceFee[]; title: string; note?: string; captionIsHeading?: boolean }) {
  const t = useTranslations("insurance");
  return (
    // `overflow-x-auto`: a very long price never pushes a 320 px page sideways; only the table would scroll.
    <div className="mx-auto mt-8 max-w-2xl overflow-x-auto text-left">
      <table className="w-full border-collapse text-sm">
        <caption className={captionIsHeading ? "sr-only" : "mb-4 text-center font-display text-xl"}>{title}</caption>
        <thead>
          <tr className="border-b border-border text-muted-foreground">
            <th scope="col" className="py-2 pr-4 text-left font-medium">
              {t("service")}
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              {t("price")}
            </th>
          </tr>
        </thead>
        <tbody>
          {fees.map((fee, index) => (
            <tr key={`${index}-${fee.service}`} className="border-b border-border">
              <th scope="row" className="py-3 pr-4 text-left font-normal wrap-anywhere">
                {fee.service}
              </th>
              <td className="py-3 text-right whitespace-nowrap text-foreground">{fee.price}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {note ? <p className="mt-3 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

/**
 * Accepted insurers/funds (plan 17 §3). Renders nothing when the practice
 * lists none — a private-only practice simply omits this section, rather
 * than the site inventing a claim the owner never confirmed. Ported from the
 * (now-frozen) `dr-deigmatias` fork's component of the same name; registered
 * in the section registry as `insurance` (`src/components/sections/index.tsx`).
 *
 * Plan 34 adds an optional fees table under the insurers (a private practice may list prices and no insurer):
 * the section renders when it has insurers or fees, and without fees its markup is the one before plan 34. With
 * fees and no insurer the heading is the fees title alone: «Ασφάλιση / Αποδεκτοί φορείς / ασφάλειες» over a
 * price list would tell patients that insurance is accepted, the very claim this section must never invent.
 */
export function InsuranceOracle({
  insurance,
  kicker,
  title,
  as,
  style = "chips",
  fees = [],
  feesTitle,
  feesNote,
  size,
}: InsuranceProps) {
  const t = useTranslations("insurance");
  if (insurance.length === 0 && fees.length === 0) return null;
  const tableTitle = feesTitle?.trim() || t("feesTitle");
  const feesOnly = insurance.length === 0;
  const heading = feesOnly ? { kicker: undefined, title: tableTitle } : { kicker: kicker || t("kicker"), title: title || t("title") };

  return (
    <section className="mx-auto max-w-4xl px-4 section-y text-center md:px-6">
      <SectionHeading kicker={heading.kicker} title={heading.title} as={as} />
      <SizeScope size={size}>
        <ChipListOracle items={insurance} variant={style} />
      </SizeScope>
      {fees.length > 0 ? <FeesTable fees={fees} title={tableTitle} note={feesNote?.trim()} captionIsHeading={feesOnly} /> : null}
    </section>
  );
}
