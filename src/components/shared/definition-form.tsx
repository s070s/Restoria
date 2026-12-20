"use client";

import { CircleCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast, useToasterArea } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { Link } from "@/i18n/navigation";
import { useEditorSurface } from "@/components/shared/editor-surface";
import { NewTabNotice, useNewTabNotice } from "@/components/shared/new-tab-notice";
import { TurnstileWidget } from "@/components/shared/turnstile-widget";
import { useHydrated } from "@/components/shared/use-hydrated";
import { createBlurCheckGate } from "@/lib/blur-check-gate";
import { L } from "@/lib/content-resolve";
import { ATTACHMENT_ACCEPT } from "@/lib/form-attachments";
import {
  MAX_UPLOAD_BYTES,
  buildSubmissionSchema,
  createTypedKeys,
  defaultValuesFor,
  maxCharsFor,
  submissionResolver,
  toFormData,
  totalUploadBytes,
} from "@/lib/form-submission-schema";
import type { FormDefinition } from "@/lib/schema";
import { submitOnce } from "@/lib/send-guard";
import { phoneDisplay, phoneHref } from "@/lib/shop-pure";
import { formErrorMessageKey, isFormErrorTextKey, noticeShowsContact, submitToWorker, type FormErrorMessageKey, type FormErrorTexts } from "@/lib/submit";
import { createTokenGate, sendWithToken } from "@/lib/turnstile-token";
import type { Locale } from "@/lib/types";

type Values = Record<string, unknown>;

interface DefinitionFormProps {
  /** The `forms[]` entry to render — every label, placeholder and option is
   * still a bilingual `{el, en}` pair, resolved here for `locale`. */
  definition: FormDefinition;
  locale: Locale;
  /** `readers.getTurnstileSiteKey()` — threaded down from the section, since a
   * client component cannot read content itself. */
  turnstileSiteKey: string | null;
  /** `integrations.formDelivery.enabled`. While it is off the public site draws nothing but a
   * notice (and the contact lines below): no fields, no button, no Turnstile widget
   * and no request, ever (the Worker answers 503 to one anyway). The editor's preview
   * draws the form greyed out under the notice. It is just as
   * inert with no `turnstileSiteKey`: the Worker refuses every submission without a
   * Turnstile token (403), so a form that looks live would only ever fail. */
  deliveryEnabled: boolean;
  /** The site's contact e-mail and phone, shown under the notice of a form that cannot send, each only when it exists. */
  contactEmail?: string | null;
  contactPhone?: string | null;
  /** The level of the send-error summary's title: "h2" when the section's h1 is drawn above the form, else "h3". */
  summaryHeading?: "h2" | "h3";
  /** Content-driven consent wording (the section's `consentText` prop). When the
   * form has a required checkbox (the first one, if there are several) this is
   * that checkbox's label — one affirmative act, not a notice beside a second
   * box — and otherwise a notice above the button. The Privacy Policy link that
   * follows it is never overridable: it is a legal requirement, not copy
   * (`NewsletterForm`'s rule), and it follows a required checkbox's own label too. */
  consentText?: string;
  /** What the inert form says instead of `forms.deliveryDisabled`. */
  disabledNotice?: string;
  /** What the success toast says instead of the definition's own
   * `successMessage` (which itself falls back to `forms.success`). */
  successMessage?: string;
  /** The refusal texts the `forms` namespace does not carry (`formErrors` messages), translated by the server parent
   * (`useFormErrorTexts`) so a page without a form never ships them. */
  errorTexts: FormErrorTexts;
  /** RS-UI-C01 «Εύκολη χρήση»: the consent box is large and its whole line is its label; absent = today's row. */
  easyUse?: boolean;
}

/**
 * The name react-hook-form knows a field by. It reads a dot or a bare number in
 * a name as a path (`a.b` nests, `1` indexes an array) and a form's field ids
 * are free text, so the form runs on `f0`, `f1`, … and turns them back into the
 * real ids only for the DOM ids and the `FormData` it sends.
 */
const keyOf = (index: number): string => `f${index}`;

/** The id of the contact form's name field (the starter's own); it gets `autocomplete="name"`. */
const NAME_FIELD_ID = "name";

/** `definition` with every field under its `keyOf` name — what the schema and
 * the defaults are built from. */
function keyedDefinition(definition: FormDefinition): FormDefinition {
  return {
    ...definition,
    fields: definition.fields.map((field, index) => ({ ...field, id: keyOf(index) })),
  };
}

/** The ids a control's `aria-describedby` lists: its hint, then (only while it is invalid) its error. */
export function describedByIds(hintId: string, errorId: string, invalid: boolean, hasHint: boolean): string | undefined {
  const ids = [hasHint ? hintId : null, invalid ? errorId : null].filter((id): id is string => id !== null);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** What the last try said (SITE-010): a toast vanishes after a few seconds, so it also stays written under the form. */
interface Notice {
  kind: "success" | "error";
  text: string;
  /** The office's phone and e-mail follow the text: a failed send that the visitor cannot fix by editing. */
  withContact?: boolean;
}

/** Native `<select>` styled to sit beside the shared `Input`. */
const SELECT_CLASS =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 [&>option]:bg-background [&>option]:text-foreground";

/**
 * Renders any `FormDefinition` (plan 23): the fields, labels and placeholders
 * come from the definition, validation from `buildSubmissionSchema` (the same
 * rules the Worker enforces), and the submission goes out through
 * `submitToWorker` with the Turnstile token — the flow `ContactForm` has, minus
 * everything that form hard-codes. Readers-factory rule: props only, no content
 * import, so it mounts in the site and in the `/admin` preview alike.
 */
export function DefinitionForm({
  definition,
  locale,
  turnstileSiteKey,
  deliveryEnabled,
  contactEmail,
  contactPhone,
  consentText,
  disabledNotice,
  successMessage,
  errorTexts,
  easyUse = false,
  summaryHeading = "h3",
}: DefinitionFormProps) {
  const tForms = useTranslations("forms");
  const tValidation = useTranslations("validation");
  const tConsent = useTranslations("consent");
  const newTabNotice = useNewTabNotice();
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
  // Set while a send is on its way: a second press (or Enter) then starts nothing (see `submitOnce`).
  const sendingRef = useRef(false);
  // False in the server HTML and until the scripts have started: without JavaScript the form cannot send, so its button
  // stays disabled (which also blocks Enter) instead of posting to a page that answers 405.
  const hydrated = useHydrated();
  const [notice, setNotice] = useState<Notice | null>(null);
  // RS-UI-C07: the list of errors after a send with mistakes. Its code loads only then.
  const [summary, setSummary] = useState<typeof import("./form-error-summary") | null>(null);
  const loadSummary = () => void import("./form-error-summary").then(setSummary);
  const editorSurface = useEditorSurface();
  // Delivery on but no Turnstile site key: no token can ever arrive and the Worker would refuse every send.
  const live = deliveryEnabled && Boolean(turnstileSiteKey);
  // The page's toast area loads only where a form shows toasts (p30-07).
  useToasterArea();
  // One per drawn form (plan 53 CODE-007): the same form twice on a page (its section and a «Φόρμα» part or a pop-up)
  // keeps each label and error text on its own fields.
  const formInstanceId = useId();

  const keyed = useMemo(() => keyedDefinition(definition), [definition]);
  const resolver = useMemo(() => submissionResolver(buildSubmissionSchema(keyed)), [keyed]);
  const defaultValues = useMemo(() => defaultValuesFor(keyed), [keyed]);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    trigger,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<Values>({ resolver, defaultValues });
  // Which fields got any input: a field typed in and erased again is still checked when it is left.
  const [typedKeys] = useState(createTypedKeys);
  // A blur caused by a press waits for the press to settle, so the error line it adds cannot swallow the click (AUD-05-b-001).
  const [blurGate] = useState(createBlurCheckGate);
  useEffect(() => () => blurGate.cancel(), [blurGate]);

  /**
   * `register` plus the early checks (UXF-09): a field is checked when it is left after something was typed in it (not
   * when it is merely tabbed through, but also when what was typed has been erased again), and an error already shown is
   * re-checked on every change so it goes away as soon as the visitor fixes it.
   */
  function registerField(key: string) {
    return register(key, {
      onBlur: () => {
        if (typedKeys.wasTyped(key)) blurGate.run(() => void trigger(key));
      },
      onChange: () => {
        typedKeys.markTyped(key);
        if (errors[key]) void trigger(key);
      },
    });
  }

  /** The one required checkbox that is the consent act, if the form has one. */
  const consentIndex = definition.fields.findIndex((field) => field.type === "checkbox" && field.required);

  /** A field's error as what to do (once that code has loaded, which a send does), else the present short text. */
  function errorText(field: FormDefinition["fields"][number], code: unknown): string {
    const fix = summary?.fieldFixText(field, code, L(field.label, locale) || field.id, errorTexts);
    if (fix) return fix;
    switch (code) {
      case "required":
        return tValidation("required");
      case "emailInvalid":
        return tValidation("emailInvalid");
      case "consentRequired":
        return tValidation("consentRequired");
      case "tooLong":
        return tForms("tooLong", { max: maxCharsFor(field.type) });
      case "unsupportedFile":
        return errorTexts.unsupportedFile;
      default:
        return tForms("invalid");
    }
  }

  /** What every control's DOM id starts with; the field's own id follows. */
  const idPrefix = `${formInstanceId}-${definition.id}-`;

  /** The text of a refusal: a server-translated `formErrors` text, or a `forms` message. */
  function refusalText(key: FormErrorMessageKey): string {
    return isFormErrorTextKey(key) ? errorTexts[key] : tForms(key);
  }

  /** The answer as a toast and as a line under the form, which stays until the next try. */
  function report(kind: Notice["kind"], text: string, withContact = false) {
    if (kind === "success") toast.success(text);
    else toast.error(text);
    setNotice({ kind, text, withContact });
  }

  /** The Worker's own list of refused fields (definition ids), marked under their inputs like the browser's checks. */
  function markFailedFields(ids: string[]) {
    definition.fields.forEach((field, index) => {
      if (ids.includes(field.id)) setError(keyOf(index), { message: "invalid" });
    });
  }

  async function onSubmit(values: Values) {
    if (!live) return;
    setNotice(null);

    // Back from the form's own names to the definition's field ids.
    const byId = Object.fromEntries(definition.fields.map((field, index) => [field.id, values[keyOf(index)]]));
    if (totalUploadBytes(definition, byId) > MAX_UPLOAD_BYTES) {
      report("error", tForms("uploadTooLarge"));
      return;
    }

    // The editor's preview has no widget and sends nothing; a live page waits for the widget's token (ENGINE2-07).
    const attempt = await sendWithToken(tokenGate, !editorSurface, (turnstileToken) =>
      submitToWorker(definition.id, toFormData(definition, byId, turnstileToken), { editorSurface }),
    );
    if (!attempt.sent) {
      // The widget never answered (its script is blocked, or it is slow): nothing is sent, so no try is used up, and
      // the widget stays as it is: its challenge may be about to finish (RES-ENG-04). The button said «Αποστολή…»
      // for the whole wait; after TOKEN_WAIT_MS this says why it stopped.
      report("error", refusalText("turnstileSlow"));
      return;
    }
    const result = attempt.result;
    // A Turnstile token is good for one check, and the Worker spends it before it
    // looks at anything else — so whatever the answer, the next attempt needs a
    // fresh widget.
    setTurnstileRun((run) => run + 1);

    if (result.ok) {
      report("success", successMessage || L(definition.successMessage, locale) || tForms("success"));
      reset();
      typedKeys.reset();
    } else {
      if (result.error === "validation_failed") {
        markFailedFields(result.fields ?? []);
        loadSummary();
      }
      const messageKey = formErrorMessageKey(result.error);
      report("error", messageKey === "deliveryDisabled" && disabledNotice ? disabledNotice : refusalText(messageKey), noticeShowsContact(messageKey));
    }
  }

  const privacyLink = (
    // A new tab: following the link in this one would unmount the form and lose what the visitor typed.
    <Link href="/privacy" prefetch={false} target="_blank" rel="noopener noreferrer" className="text-gold underline underline-offset-2">
      {tConsent("privacyLink")}
      <NewTabNotice notice={newTabNotice} />
    </Link>
  );

  // The e-mail and phone the site really has: shown instead of a form that cannot send, and in a noscript line for a visitor
  // whose browser runs no scripts (the form cannot send without them).
  const contactLines = <DefinitionFormContactLines contactPhone={contactPhone} contactEmail={contactEmail} errorTexts={errorTexts} />;
  const unavailableNotice = (
    <div className="space-y-2">
      <p role="status" className="text-sm text-muted-foreground">
        {disabledNotice || tForms("deliveryDisabled")}
      </p>
      {contactLines}
    </div>
  );

  // On the public site a form that cannot send is not drawn dead (UXF-09): only the notice and the contact lines. The
  // editor's preview still draws it greyed out below the notice, so the Owner sees the form they are building.
  if (!live && !editorSurface) return unavailableNotice;

  return (
    <div className="space-y-4">
      {!live ? unavailableNotice : null}
      {live && (contactPhone || contactEmail) ? (
        <noscript>
          <p className="text-sm">{tForms("noScript")}</p>
          {contactLines}
        </noscript>
      ) : null}
      {/* method="post" is only a safety net: a send without scripts must not put the visitor's details in the address bar. */}
      <form
        onSubmit={(event) => void submitOnce(sendingRef, event, handleSubmit(onSubmit, loadSummary))}
        onPointerDownCapture={(event) => blurGate.pointerDown(event.currentTarget.ownerDocument)}
        method="post"
        className="space-y-5" noValidate aria-busy={isSubmitting || undefined}>
        {summary ? (
          <summary.SendErrors title={errorTexts.summaryTitle} run={submitCount} busy={isSubmitting} fields={definition.fields} errors={errors} idPrefix={idPrefix} textOf={errorText} heading={summaryHeading} />
        ) : null}
        <fieldset disabled={!live} className="mx-0 mt-0 min-w-0 space-y-5 border-0 p-0">
          {definition.fields.map((field, index) => {
            const key = keyOf(index);
            const id = idPrefix + field.id;
            const errorId = `${id}-error`;
            const code = errors[key]?.message;
            const invalid = errors[key] !== undefined;
            const label = L(field.label, locale) || field.id;
            const placeholder = L(field.placeholder, locale) || undefined;
            const hintText = L(field.hint, locale);
            const hintId = `${id}-hint`;
            const shared = {
              id,
              "aria-invalid": invalid,
              "aria-required": field.required || undefined,
              "aria-describedby": describedByIds(hintId, errorId, invalid, Boolean(hintText)),
            };
            const hint = hintText ? (
              <p id={hintId} className="text-sm text-muted-foreground">
                {hintText}
              </p>
            ) : null;
            const error = invalid ? (
              <p id={errorId} role="alert" className="text-sm text-destructive">
                {errorText(field, code)}
              </p>
            ) : null;

            const registration = registerField(key);
            if (field.type === "checkbox") {
              return (
                <DefinitionFormCheckbox
                  key={key}
                  id={id}
                  shared={shared}
                  registration={registration}
                  isConsent={index === consentIndex}
                  easyUse={easyUse}
                  label={label}
                  consentText={consentText}
                  privacyLink={privacyLink}
                  hint={hint}
                  error={error}
                />
              );
            }

            const control = (
              <DefinitionFormControl
                field={field}
                locale={locale}
                shared={shared}
                registration={registration}
                placeholder={placeholder}
                selectPlaceholder={placeholder ?? tForms("selectOption")}
              />
            );
            return (
              <DefinitionFormField key={key} id={id} label={label} requiredMarker={field.required ? errorTexts.requiredMarker : null} hint={hint} control={control} error={error} />
            );
          })}
        </fieldset>
        {/* A form without a required consent box still says why it asks and links the privacy page, even with no wording of its own (AUD-16-b-003). */}
        {consentIndex === -1 && definition.fields.length > 0 ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {consentText || errorTexts.purposeNotice} {privacyLink}
          </p>
        ) : null}
        <TurnstileWidget key={turnstileRun} siteKey={turnstileSiteKey} onToken={tokenGate.set} onExpire={onTokenExpired} />
        {/* aria-disabled, not disabled: while the send waits for its token the button keeps the keyboard focus. */}
        <Button
          type="submit"
          disabled={!live || !hydrated}
          aria-disabled={isSubmitting || undefined}
          className="h-11 rounded-full px-8 tracking-widest case-buttons aria-disabled:cursor-wait aria-disabled:opacity-50"
        >
          {isSubmitting ? errorTexts.sending : L(definition.submitLabel, locale) || tForms("submit")}
        </Button>
      </form>
      {/* Only after a try, so the form's first HTML is unchanged. A success is a panel: icon and 1 rem text. */}
      {notice ? <DefinitionFormNotice notice={notice} /> : null}
      {notice?.withContact ? contactLines : null}
    </div>
  );
}

/** The attributes every control of a field shares: its id, validity and the ids its description lists. */
interface SharedControlProps {
  id: string;
  "aria-invalid": boolean;
  "aria-required": true | undefined;
  "aria-describedby": string | undefined;
}

interface DefinitionFormContactLinesProps {
  contactPhone: string | null | undefined;
  contactEmail: string | null | undefined;
  errorTexts: FormErrorTexts;
}

/** The phone and e-mail lines, each only when the site has it. */
function DefinitionFormContactLines({ contactPhone, contactEmail, errorTexts }: DefinitionFormContactLinesProps) {
  return (
    <>
      {contactPhone ? (
        <p className="text-sm">
          {errorTexts.contactPhone}{" "}
          <a href={phoneHref({ phone: contactPhone })} className="text-gold underline underline-offset-2">
            {phoneDisplay({ phone: contactPhone })}
          </a>
        </p>
      ) : null}
      {contactEmail ? (
        <p className="text-sm">
          {errorTexts.contactEmail}{" "}
          <a href={`mailto:${contactEmail}`} className="text-gold underline underline-offset-2">
            {contactEmail}
          </a>
        </p>
      ) : null}
    </>
  );
}

interface DefinitionFormCheckboxProps {
  id: string;
  shared: SharedControlProps;
  registration: UseFormRegisterReturn;
  isConsent: boolean;
  easyUse: boolean;
  label: string;
  consentText: string | undefined;
  privacyLink: ReactNode;
  hint: ReactNode;
  error: ReactNode;
}

/** A checkbox field: the box and its words (the consent wording and Privacy Policy link for the consent box), then hint and error. */
function DefinitionFormCheckbox({ id, shared, registration, isConsent, easyUse, label, consentText, privacyLink, hint, error }: DefinitionFormCheckboxProps) {
  // «Εύκολη χρήση»: one label around a larger box and its words, so the whole line ticks it.
  const easyRow = isConsent && easyUse;
  const box = (
    <input
      type="checkbox"
      {...shared}
      {...registration}
      className={easyRow ? "mt-0.5 size-7 shrink-0 accent-gold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring" : "size-6 shrink-0 accent-gold"}
    />
  );
  const words = (
    <span className={easyRow ? "text-sm leading-relaxed text-muted-foreground" : undefined}>
      {isConsent && consentText ? consentText : label}
      {isConsent ? <> {privacyLink}</> : null}
    </span>
  );
  return (
    <div className="space-y-2">
      {easyRow ? (
        <label htmlFor={id} className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
          {box}
          {words}
        </label>
      ) : (
        <div className="flex min-h-11 items-start gap-2">
          {box}
          <Label
            htmlFor={id}
            className={
              isConsent
                ? "min-h-6 text-xs leading-relaxed font-normal text-muted-foreground"
                : "min-h-6 text-sm leading-relaxed font-normal"
            }
          >
            {words}
          </Label>
        </div>
      )}
      {hint}
      {error}
    </div>
  );
}

interface DefinitionFormFieldProps {
  id: string;
  label: string;
  requiredMarker: string | null;
  hint: ReactNode;
  control: ReactNode;
  error: ReactNode;
}

/** A field that is not a checkbox: its label (with the required marker), hint, control and error. */
function DefinitionFormField({ id, label, requiredMarker, hint, control, error }: DefinitionFormFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        {label}
        {requiredMarker !== null ? <span className="font-normal text-muted-foreground"> {requiredMarker}</span> : null}
      </Label>
      {hint}
      {control}
      {error}
    </div>
  );
}

interface DefinitionFormControlProps {
  field: FormDefinition["fields"][number];
  locale: Locale;
  shared: SharedControlProps;
  registration: UseFormRegisterReturn;
  placeholder: string | undefined;
  selectPlaceholder: string;
}

/** The control a field type draws: a textarea, a dropdown, a date, a file or a text-like input. */
function DefinitionFormControl({ field, locale, shared, registration, placeholder, selectPlaceholder }: DefinitionFormControlProps) {
  // No `maxLength` on any control: a browser cap cuts a paste without a sign, while the schema's `tooLong`
  // tells the patient the limit (AUD-05-b-002).
  switch (field.type) {
    case "message":
      return <Textarea rows={5} placeholder={placeholder} {...shared} {...registration} />;
    case "dropdown":
      return (
        <select className={SELECT_CLASS} {...shared} {...registration}>
          <option value="" disabled={field.required}>
            {selectPlaceholder}
          </option>
          {field.options.map((option) => (
            <option key={option.id} value={option.id}>
              {L(option.label, locale) || option.id}
            </option>
          ))}
        </select>
      );
    case "date":
      return <Input type="date" {...shared} {...registration} />;
    case "file":
      return <Input type="file" accept={ATTACHMENT_ACCEPT} {...shared} {...registration} />;
    case "email":
    case "phone": {
      // The one word that names the input's type, keyboard and what the browser may fill in (RS-UI-C06).
      const kind = field.type === "email" ? "email" : "tel";
      return (
        <Input
          type={kind}
          autoComplete={kind}
          inputMode={kind}
          spellCheck={kind === "email" ? false : undefined}
          placeholder={placeholder}
          {...shared}
          {...registration}
        />
      );
    }
    default:
      return (
        <Input
          type="text"
          // The name field lets the browser fill the visitor's name (plan 39 A25), which is not spell-checked
          // (RS-UI-C06); any other text field stays unannounced.
          {...(field.id === NAME_FIELD_ID ? { autoComplete: "name", spellCheck: false } : null)}
          placeholder={placeholder}
          {...shared}
          {...registration}
        />
      );
  }
}

/** The answer line under the form. Only after a try, so the form's first HTML is unchanged. A success is a panel: icon and 1 rem text. */
function DefinitionFormNotice({ notice }: { notice: Notice }) {
  return (
    <p
      role={notice.kind === "error" ? "alert" : "status"}
      className={
        notice.kind === "error"
          ? "text-sm text-destructive"
          : "flex items-start gap-2 rounded-lg border border-gold/40 bg-secondary p-4 text-base"
      }
    >
      {notice.kind === "success" ? <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gold" /> : null}
      <span>{notice.text}</span>
    </p>
  );
}
