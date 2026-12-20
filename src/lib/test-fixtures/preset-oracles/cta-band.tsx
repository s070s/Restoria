import { CalendarDays, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { ActionLink } from "@/components/shared/action-link";
import { Button } from "@/components/ui/button";
import type { SiteActions } from "@/lib/site-actions";
import { toneClass, type SectionTone } from "@/lib/tone";

/*
 * The FROZEN old markup of the `cta-band` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws the band from its preset, and the combination sweep of `parts-equivalence.test.ts` keeps comparing it
 * with this copy of what `CtaBand` drew before. Its class strings are literal on purpose (not the recipes), so a
 * changed recipe shows up as a difference. Test code only; never change it.
 */

interface CtaBandOracleProps {
  actions: Pick<SiteActions, "call" | "book">;
  tone: SectionTone;
  title?: string;
  text?: string;
  callLabel?: string;
  bookLabel?: string;
  as: "h1" | "h2";
}

export function CtaBandOracle({ actions, tone, title, text, callLabel, bookLabel, as: Heading }: CtaBandOracleProps) {
  const t = useTranslations("ctaBand");
  const { call, book } = actions;
  if (!title && !text && !call && !book) return null;

  return (
    <section className={toneClass(tone) || undefined}>
      <div className="mx-auto max-w-4xl px-4 section-y text-center md:px-6">
        <Heading className="text-3xl leading-tight text-balance md:text-4xl">{title || t("title")}</Heading>
        {text ? <p className="mx-auto mt-4 max-w-2xl whitespace-pre-line text-muted-foreground md:text-lg">{text}</p> : null}
        {book || call ? (
          <div className="mt-8 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-center">
            {book ? (
              <Button asChild className="m-button h-12 min-h-11 rounded-full px-8 text-sm tracking-wide">
                <ActionLink href={book.href} external={book.external}>
                  <CalendarDays aria-hidden="true" />
                  {bookLabel || book.label || t("book")}
                </ActionLink>
              </Button>
            ) : null}
            {call ? (
              <Button asChild variant="outline" className="m-button h-12 min-h-11 rounded-full px-8 text-sm tracking-wide">
                <a href={call.href}>
                  <Phone aria-hidden="true" />
                  {callLabel || t("call")}
                </a>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
