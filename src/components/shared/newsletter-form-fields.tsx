"use client";

import { CircleCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEditorSurface } from "@/components/shared/editor-surface";
import { NewTabNotice, useNewTabNotice } from "@/components/shared/new-tab-notice";
import { TurnstileWidget } from "@/components/shared/turnstile-widget";
import { useHydrated } from "@/components/shared/use-hydrated";
import { Link } from "@/i18n/navigation";
import { checkNewsletterEmail, newsletterErrorMessageKey } from "@/lib/newsletter";
import { submitNewsletter } from "@/lib/submit";
import { createTokenGate, sendWithToken } from "@/lib/turnstile-token";

export interface NewsletterFormProps {
  /** Content-driven override for the consent notice (plan 18 §3 task 5) —
   * the Privacy Policy link that follows it is never overridable, since
   * that's a legal requirement, not copy. Falls back to `consent.newsletterNotice`. */
  consentText?: string;
  /** Content-driven override for the success message. Falls back to
   * `footer.newsletterSuccess`. */
  successMessage?: string;
  /** `readers.getTurnstileSiteKey()`, threaded down like the contact form's. Set = the Turnstile check is shown and its
   *  token goes with the address; `null` (a site with no Turnstile) = the form is exactly as before. */
  turnstileSiteKey?: string | null;
}

/** What the last try said: shown under the form, never as a toast that could cover the field on a phone. */
interface Notice {
  kind: "success" | "error";
  text: string;
}

/**
 * The newsletter form itself; pages reach it through the lazy NewsletterForm (./newsletter-form).
 * The answer is written under the form (`role="status"` for a signup, `role="alert"` for a problem), so on a 390 px
 * phone nothing covers the field or the button. While a signup is on its way the button stays focusable
 * (`aria-disabled`, not `disabled`, which would drop the keyboard focus to the page) and extra clicks do nothing.
 */
export function NewsletterFormFields({ consentText, successMessage, turnstileSiteKey = null }: NewsletterFormProps = {}) {
  const t = useTranslations("footer");
  const tConsent = useTranslations("consent");
  const newTabNotice = useNewTabNotice();
  const locale = useLocale();
  const [email, setEmail] = useState("");
  // The widget's token, and a wait for it: a send pressed before Turnstile answered holds on instead of posting an empty one.
  const [tokenGate] = useState(createTokenGate);
  // A form taken off the page stops its wait (and its timer) instead of reporting to nobody.
  useEffect(() => () => tokenGate.cancel(), [tokenGate]);
  const [turnstileRun, setTurnstileRun] = useState(0);
  // An expired token is forgotten and a fresh widget is drawn: a later send waits for a new token, never posts the old one.
  const onTokenExpired = useCallback(() => {
    tokenGate.clear();
    setTurnstileRun((run) => run + 1);
  }, [tokenGate]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, startTransition] = useTransition();
  const editorSurface = useEditorSurface();
  const hydrated = useHydrated();
  // A failed try marks the field invalid and points it at the error line, so a screen reader hears the problem
  // when it comes back to the field (as the contact forms do). Nothing is added while there is no error.
  const errorId = useId();
  const emailId = useId();
  const hasError = notice?.kind === "error";

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    // A second click (or Enter) while the first signup is still on its way sends nothing.
    if (pending) return;
    // Checked here without zod, which would load ≈64 KB on every page with the form; the Worker checks again.
    const emailCheck = checkNewsletterEmail(email);
    if (!emailCheck.ok) {
      setNotice({ kind: "error", text: t(emailCheck.messageKey) });
      return;
    }
    const trimmed = emailCheck.email;
    setNotice(null);
    startTransition(async () => {
      // The editor's preview has no widget; a live page waits for the widget's token (ENGINE2-07).
      const attempt = await sendWithToken(tokenGate, Boolean(turnstileSiteKey) && !editorSurface, (turnstileToken) => {
        // The language picks the language of the return page Brevo's confirmation link opens.
        const signup = { email: trimmed, locale, ...(turnstileSiteKey ? { turnstileToken } : {}) };
        return submitNewsletter(signup, { editorSurface });
      });
      if (!attempt.sent) {
        // The widget never answered in time: nothing is sent, so no try is used up, and the widget stays (RES-ENG-04).
        setNotice({ kind: "error", text: t("newsletterTurnstileSlow") });
        return;
      }
      const result = attempt.result;
      // A Turnstile token is good for one check: whatever the answer, the next try needs a fresh widget.
      setTurnstileRun((run) => run + 1);
      if (result.ok) {
        setNotice({ kind: "success", text: successMessage || t("newsletterSuccess") });
        setEmail("");
      } else {
        // The typed address stays in the field, so the visitor can simply try again.
        setNotice({ kind: "error", text: t(newsletterErrorMessageKey(result.error)) });
      }
    });
  }

  return (
    <div className="space-y-2">
      <noscript>
        <p className="text-sm">{t("newsletterNoScript")}</p>
      </noscript>
      <NewsletterFormFieldsForm
        onSubmit={onSubmit}
        emailId={emailId}
        errorId={errorId}
        hasError={hasError}
        email={email}
        onEmailChange={setEmail}
        label={t("newsletterLabel")}
        hydrated={hydrated}
        pending={pending}
        submitText={pending ? t("newsletterSending") : t("newsletterSubmit")}
      />
      <NewsletterFormFieldsSuccess notice={notice} />
      {hasError ? <NewsletterFormFieldsError errorId={errorId} text={notice.text} /> : null}
      <TurnstileWidget key={turnstileRun} siteKey={turnstileSiteKey} onToken={tokenGate.set} onExpire={onTokenExpired} />
      <NewsletterFormFieldsConsent noticeText={consentText || tConsent("newsletterNotice")} linkText={tConsent("privacyLink")} newTabNotice={newTabNotice} />
    </div>
  );
}

interface NewsletterFormFieldsFormProps {
  onSubmit: (event: React.FormEvent) => unknown;
  emailId: string;
  errorId: string;
  hasError: boolean;
  email: string;
  onEmailChange: (value: string) => unknown;
  label: string;
  hydrated: boolean;
  pending: boolean;
  submitText: string;
}

/** The address field with its visible label, and the send button. */
function NewsletterFormFieldsForm({ onSubmit, emailId, errorId, hasError, email, onEmailChange, label, hydrated, pending, submitText }: NewsletterFormFieldsFormProps) {
  return (
    // noValidate: the field checks itself and answers in the site's words, not in the browser's own bubble.
    // method="post" is only a safety net: a send without scripts must not put the address in the address bar.
    <form onSubmit={onSubmit} method="post" className="flex items-end gap-2" noValidate>
      {/* A visible label, not a placeholder: a placeholder disappears when the visitor starts typing (UXF2-B6-D, B6-18). */}
      <div className="min-w-0 flex-1">
        <label htmlFor={emailId} className="mb-1 block text-sm">
          {label}
        </label>
        <Input
          id={emailId}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? errorId : undefined}
          value={email}
          onChange={(event) => onEmailChange(event.target.value)}
          className="h-11 bg-secondary"
          required
        />
      </div>
      <Button
        type="submit"
        // Disabled in the server HTML until the scripts have started: without JavaScript the signup cannot be sent.
        disabled={!hydrated}
        aria-disabled={pending}
        aria-busy={pending}
        className="h-11 shrink-0 aria-disabled:cursor-wait aria-disabled:opacity-50"
      >
        {submitText}
      </Button>
    </form>
  );
}

/** The success line: always in the page (visually hidden while empty), so a screen reader hears it when it appears. */
function NewsletterFormFieldsSuccess({ notice }: { notice: Notice | null }) {
  return (
    <p
      role="status"
      className={notice?.kind === "success" ? "flex items-start gap-2 rounded-lg border border-gold/40 bg-secondary p-4 text-base" : "sr-only"}
    >
      {notice?.kind === "success" ? (
        <>
          <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold" />
          <span>{notice.text}</span>
        </>
      ) : null}
    </p>
  );
}

/** The error line the email field points at with `aria-describedby`. */
function NewsletterFormFieldsError({ errorId, text }: { errorId: string; text: string }) {
  return (
    <p id={errorId} role="alert" className="text-sm text-destructive">
      {text}
    </p>
  );
}

interface NewsletterFormFieldsConsentProps {
  noticeText: string;
  linkText: string;
  newTabNotice: string;
}

/** The consent notice and the Privacy Policy link, which opens in a new tab. */
function NewsletterFormFieldsConsent({ noticeText, linkText, newTabNotice }: NewsletterFormFieldsConsentProps) {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      {noticeText}{" "}
      <Link
        href="/privacy"
        prefetch={false}
        // A new tab: following the link in this one would unmount the form and lose the typed address.
        target="_blank"
        rel="noopener noreferrer"
        className="text-gold underline underline-offset-2"
      >
        {linkText}
        <NewTabNotice notice={newTabNotice} />
      </Link>
    </p>
  );
}
