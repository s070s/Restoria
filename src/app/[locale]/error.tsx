"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { errorPageButton } from "@/components/ui/button-classes";
import { Link } from "@/i18n/navigation";
import { recoverFromChunkError } from "@/lib/chunk-recovery";

/**
 * Catches render errors below the locale layout (a bad content field, a
 * component bug). A failure inside the layout itself bubbles past this
 * boundary to the root global-error.tsx instead — which stays hardcoded,
 * because at that point the message catalogue is one of the things that may
 * be broken.
 *
 * Rendered inside NextIntlClientProvider, so it can translate: it sat in
 * hardcoded Greek until 2026-09-05, which meant an English visitor's only
 * Greek page was the one telling them something had gone wrong.
 *
 * Its buttons are drawn without `Button` (`errorPageButton`): every page of the locale loads this boundary's code, and
 * `Button` would bring `tailwind-merge` along (plan 42 audit item 7).
 */
export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("error");

  useEffect(() => {
    console.error("[locale error boundary]", error);
    // A code file that failed to load right after a publish: fetch it past the cache and reload once.
    void recoverFromChunkError(error);
  }, [error]);

  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 text-center">
      <p className="kicker">{t("kicker")}</p>
      <h1 className="mt-4 text-5xl md:text-6xl">{t("title")}</h1>
      <p className="mt-4 max-w-md text-muted-foreground">{t("body")}</p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
        <button {...errorPageButton("default")} onClick={reset}>
          {t("retry")}
        </button>
        <Link href="/" {...errorPageButton("outline")}>
          {t("home")}
        </Link>
      </div>
    </main>
  );
}
