import { CalendarDays, Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ActionLink } from "@/components/shared/action-link";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { builtReaders } from "@/lib/content";
import { localeNotFoundCopy } from "@/lib/not-found-copy";
import { phoneDisplay } from "@/lib/shop-pure";
import type { Locale } from "@/lib/types";

export default function NotFound() {
  const t = useTranslations("notFound");
  const tCta = useTranslations("ctaBand");
  const locale = useLocale() as Locale;
  // The title and message are `site.notFound` for this locale; the messages
  // file's `notFound.title` / `notFound.body` are the fallback for a document
  // that sets none. The button stays a neutral UI string.
  const { title, body } = localeNotFoundCopy(builtReaders.getSite().notFound, locale, {
    title: t("title"),
    body: t("body"),
  });
  // Under the home link (plan 42): the site's booking button and its phone, the links the CTA band and mobile bar use.
  const { book, call } = builtReaders.getSiteActions(locale);
  const phoneNumber = phoneDisplay(builtReaders.getContactFacts());

  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 text-center">
      <p className="kicker">404</p>
      <h1 className="mt-4 text-5xl md:text-6xl">{title}</h1>
      {body ? <p className="mt-4 max-w-md text-muted-foreground">{body}</p> : null}
      <Button asChild className="mt-8 h-11 rounded-full px-8 tracking-widest case-buttons">
        <Link href="/">{t("cta")}</Link>
      </Button>
      {book || call ? (
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {book ? (
            <Button asChild variant="outline" className="h-11 rounded-full px-8 text-sm tracking-wide">
              <ActionLink href={book.href} external={book.external}>
                <CalendarDays aria-hidden="true" />
                {book.label || tCta("book")}
              </ActionLink>
            </Button>
          ) : null}
          {call ? (
            <Button asChild variant="outline" className="h-11 rounded-full px-8 text-sm tracking-wide">
              <a href={call.href}>
                <Phone aria-hidden="true" />
                {phoneNumber}
              </a>
            </Button>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}
