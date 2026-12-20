import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ActionLink } from "@/components/shared/action-link";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { SectionHeading } from "./section-heading";
import type { LogoStripEntry, LogoStripLayout } from "@/lib/logo-strip";
import { headingText } from "@/lib/section-heading-text";
import { toneClass, type SectionTone } from "@/lib/tone";

/*
 * The FROZEN old markup of the `logo-strip` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws the strip from its preset, and `parts-equivalence.test.ts` keeps comparing it with this copy of what
 * `LogoStrip` drew before. Its class strings are literal on purpose (not the recipes), so a changed recipe shows up
 * as a difference. Test code only; never change it.
 */

interface LogoStripOracleProps {
  entries: LogoStripEntry[];
  layout: LogoStripLayout;
  tone: SectionTone;
  kicker?: string;
  title?: string;
  as: "h1" | "h2";
}

const ROW_LOGO_CLASS =
  "h-10 w-auto grayscale opacity-80 motion-safe:transition hover:grayscale-0 hover:opacity-100 motion-reduce:transition-none";
const LIST_LOGO_CLASS = "h-8 w-auto shrink-0";
const LOGO_SIZES = "200px";

function Linked({ entry, className, children }: { entry: LogoStripEntry; className?: string; children: ReactNode }) {
  if (!entry.href) return <span className={className}>{children}</span>;
  return (
    <ActionLink href={entry.href} external={entry.external} className={className}>
      {children}
    </ActionLink>
  );
}

function Logo({ entry, className }: { entry: LogoStripEntry; className: string }) {
  return (
    <ResponsiveImage
      src={entry.src}
      url={entry.url}
      alt={entry.name}
      width={entry.width}
      height={entry.height}
      sizes={LOGO_SIZES}
      className={className}
    />
  );
}

export function LogoStripOracle({ entries, layout, tone, kicker, title, as }: LogoStripOracleProps) {
  const t = useTranslations("logoStrip");
  if (entries.length === 0) return null;
  const heading = headingText(kicker, title, { kicker: t("kicker"), title: t("title") });

  return (
    <section className={toneClass(tone) || undefined}>
      <div className="mx-auto max-w-6xl px-4 section-y md:px-6">
        <SectionHeading kicker={heading.kicker} title={heading.title} as={as} />
        {layout === "list" ? (
          <ul className="mx-auto mt-8 grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
            {entries.map((entry, index) => (
              <li key={`${entry.name}-${index}`} className="min-w-0">
                <Linked entry={entry} className="flex min-h-11 items-center gap-4">
                  {entry.url ? <Logo entry={{ ...entry, name: "" }} className={LIST_LOGO_CLASS} /> : null}
                  {entry.name ? <span>{entry.name}</span> : null}
                </Linked>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
            {entries.map((entry, index) => (
              <li key={`${entry.name}-${index}`} className="min-w-0">
                <Linked entry={entry} className="flex min-h-11 items-center">
                  {entry.url ? <Logo entry={entry} className={ROW_LOGO_CLASS} /> : <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{entry.name}</span>}
                </Linked>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
