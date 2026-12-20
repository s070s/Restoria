import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/layout/site-shell";
import { JsonLd } from "@/components/shared/json-ld";
import { PrintOpenDetails } from "@/components/shared/print-open-details";
import { fontClassNames } from "@/generated/fonts";
import { routing } from "@/i18n/routing";
import { builtReaders, getLocales } from "@/lib/content";
import { BACK_SCROLL_SCRIPT } from "@/lib/back-scroll-script";
import { HEADER_FIT_SCRIPT } from "@/lib/header-fit-script";
import { clientMessages } from "@/lib/message-namespaces";
import { motionAttribute } from "@/lib/motion";
import { siteLocaleMetadata } from "@/lib/site-metadata";
import type { Locale } from "@/lib/types";
import "../globals.css";

// Only the languages the site is built in: a Greek-only site (`identity.englishEnabled: false`) has no /en pages.
export function generateStaticParams() {
  return getLocales().map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  return siteLocaleMetadata(locale as Locale);
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  // Only what client components read (message-namespaces.ts): server components translate on the server, so
  // the rest of the catalogue never has to reach the browser.
  const messages = clientMessages(await getMessages());

  return (
    // `data-motion` is written only when the theme names a level, so a site that sets none keeps its exact `<html>`.
    <html lang={locale} className={`${fontClassNames} h-full`} data-scroll-behavior="smooth" {...motionAttribute(builtReaders.content.theme)}>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider messages={messages}>
          {/* The whole chrome — theme tokens, navbar, footer, mobile bar,
              toaster, consent + beacon — composed once in SiteShell so the
              live preview (/admin/preview) mounts the very same thing with
              the draft's readers and `analytics={false}`. */}
          <SiteShell readers={builtReaders} locale={locale as Locale} analytics>
            {/* First in the page wrapper, so it follows the header in the HTML and runs while the page is parsed, before
                the first paint: a header row too full for the name never draws it (`header-fit-script.ts`). Rendered
                here, by a server component: React 19 warns about a `<script>` from client code. No CSP change:
                `public/_headers` sets no script-src, as the static export's own inline scripts need. */}
            <script dangerouslySetInnerHTML={{ __html: HEADER_FIT_SCRIPT }} />
            {/* Back/Forward land on the place left, not after a glide (`back-scroll-script.ts`). */}
            <script dangerouslySetInnerHTML={{ __html: BACK_SCROLL_SCRIPT }} />
            {/* Draws nothing: opens the folded rows while the page prints (UXF3-C14-V). */}
            <PrintOpenDetails />
            {children}
          </SiteShell>
        </NextIntlClientProvider>
        {/* Server-only and invisible — stays outside SiteShell on purpose. */}
        <JsonLd locale={locale as Locale} />
      </body>
    </html>
  );
}
