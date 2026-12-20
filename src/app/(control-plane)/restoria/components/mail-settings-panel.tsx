"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { ui } from "@/lib/ui-text";
import { PASSWORD_MISSING, PASSWORD_STORED, MAIL_SETTINGS_INTRO, MAIL_SETTINGS_TITLE, SAVE_LABEL, SAVED_NOTICE, SAVING_LABEL } from "../lib/clients-copy";
import { createLatestRequest, revealAndFocus } from "../lib/mail-panel-helpers";
import {
  mailerMissingSentence,
  OTHER_PROVIDER_LABEL,
  PASSWORD_FOR_OTHER_SERVER,
  PROVIDER_HINT,
  PROVIDER_LABEL,
  TEST_LABEL,
  TESTING_LABEL,
} from "../lib/mail-send-copy";
import {
  cleanMailSettings,
  MAIL_PROVIDERS,
  MAIL_SETTINGS_HINTS,
  MAIL_SETTINGS_LABELS,
  mailSettingsProblems,
  OTHER_PROVIDER_ID,
  providerIdOf,
  requiredMailSettingsFields,
  storedPasswordFits,
  type MailSettingsField,
} from "../lib/mail-settings-rules";
import { mailSettingsRequest, saveMailSettingsRequest, testMailConnectionRequest, type MailSettingsAnswer, type MailTestAnswer } from "./client-api";
import { useShownFields } from "./shown-fields";

/**
 * «Ρυθμίσεις email» of «Πελάτες» (plan 39 task 6): the Owner's mailbox for «Αποστολή». The password field starts
 * empty every time (it never comes back from the server); empty keeps the stored one, but only for the server it was
 * stored with. «Πάροχος» fills the server and port (those two and the optional SMTP login sit under «Για προχωρημένους»);
 * «Δοκιμή σύνδεσης» logs in without saving or sending anything. When the email package is missing, the panel says the
 * technician must set it up. «Κλείσιμο» or Esc closes it.
 */

type Values = Record<MailSettingsField, string>;

const FIELDS: readonly { field: MailSettingsField; type: string; autoComplete: string }[] = [
  { field: "user", type: "email", autoComplete: "email" },
  { field: "password", type: "password", autoComplete: "new-password" },
  { field: "senderName", type: "text", autoComplete: "name" },
  { field: "host", type: "text", autoComplete: "off" },
  { field: "port", type: "text", autoComplete: "off" },
  { field: "login", type: "text", autoComplete: "off" },
];

/** The fields a provider fills in, and the optional login: they sit under «Για προχωρημένους». */
const ADVANCED_FIELDS: ReadonlySet<MailSettingsField> = new Set(["host", "port", "login"]);

/** The two a provider choice sets; typing either by hand may change the choice. */
const PRESET_FIELDS: ReadonlySet<MailSettingsField> = new Set(["host", "port"]);

/** The order the fields are shown in, so the first wrong one takes the focus. */
const FIELD_ORDER: readonly MailSettingsField[] = FIELDS.map((entry) => entry.field);

/** A first start offers Gmail (the commonest mailbox), so the server and port are filled before anything is typed. */
const DEFAULT_PROVIDER = MAIL_PROVIDERS[0];
const EMPTY: Values = { host: DEFAULT_PROVIDER.host, port: String(DEFAULT_PROVIDER.port), user: "", login: "", senderName: "", password: "" };

function valuesOf(answer: MailSettingsAnswer): Values {
  const settings = answer.settings;
  if (!settings) return EMPTY;
  return { host: settings.host, port: String(settings.port), user: settings.user, login: settings.login, senderName: settings.senderName, password: "" };
}

type FieldEntry = (typeof FIELDS)[number];

function MailSettingsPanelHeader({ id, headingRef, onClose }: { id: string; headingRef: RefObject<HTMLHeadingElement | null>; onClose: () => unknown }) {
  return (
    <div className="cp-clients-mail-head">
      <h2 id={`${id}-heading`} ref={headingRef} tabIndex={-1}>
        {ui(MAIL_SETTINGS_TITLE)}
      </h2>
      <button type="button" className="cp-button" onClick={onClose}>
        {ui("Κλείσιμο")}
      </button>
    </div>
  );
}

function MailSettingsPanelProvider({
  id,
  provider,
  providerHint,
  onChoose,
}: {
  id: string;
  provider: string;
  providerHint: string | undefined;
  onChoose: (choice: string) => unknown;
}) {
  return (
    <div className="cp-clients-field cp-clients-wide">
      <label htmlFor={`${id}-provider`}>{ui(PROVIDER_LABEL)}</label>
      <select id={`${id}-provider`} className={`cp-input ${fieldSizeClass("", "select")}`} value={provider} aria-describedby={`${id}-provider-hint`} onChange={(event) => onChoose(event.target.value)}>
        {MAIL_PROVIDERS.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {entry.label}
          </option>
        ))}
        <option value={OTHER_PROVIDER_ID}>{ui(OTHER_PROVIDER_LABEL)}</option>
      </select>
      <span id={`${id}-provider-hint`} className="cp-clients-hint">
        {ui(providerHint ?? PROVIDER_HINT)}
      </span>
    </div>
  );
}

/** One field: its label, box, hint and problem line. */
function MailSettingsPanelField({
  fieldId,
  entry,
  value,
  required,
  wrong,
  hintSuffix,
  onBlur,
  onChange,
}: {
  fieldId: string;
  entry: FieldEntry;
  value: string;
  required: boolean;
  wrong: string | null;
  hintSuffix: string;
  onBlur: () => unknown;
  onChange: (typed: string) => unknown;
}) {
  const { field, type, autoComplete } = entry;
  return (
    <div className="cp-clients-field">
      <label htmlFor={fieldId}>
        {ui(MAIL_SETTINGS_LABELS[field])}
        {required ? <RequiredMark /> : null}
      </label>
      <input
        id={fieldId}
        aria-required={required || undefined}
        className={`cp-input ${fieldSizeClass(field, type === "email" ? "email" : "text")}`}
        type={type}
        inputMode={field === "port" ? "numeric" : undefined}
        autoComplete={autoComplete}
        spellCheck={false}
        value={value}
        aria-invalid={wrong !== null || undefined}
        aria-describedby={wrong ? `${fieldId}-hint ${fieldId}-error` : `${fieldId}-hint`}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
      />
      <span id={`${fieldId}-hint`} className="cp-clients-hint">
        {ui(MAIL_SETTINGS_HINTS[field])}
        {hintSuffix}
      </span>
      {wrong ? (
        <p id={`${fieldId}-error`} className="cp-clients-error" role="alert">
          {ui(wrong)}
        </p>
      ) : null}
    </div>
  );
}

function MailSettingsPanelAdvanced({ open, onToggle, children }: { open: boolean; onToggle: (open: boolean) => unknown; children: ReactNode }) {
  return (
    <details className="cp-clients-advanced cp-clients-wide" open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary>{ui("Για προχωρημένους")}</summary>
      <div className="cp-clients-form">{children}</div>
    </details>
  );
}

function MailSettingsPanelActions({ busy, testing, saved, onTest }: { busy: boolean; testing: boolean; saved: boolean; onTest: () => unknown }) {
  return (
    <div className="cp-clients-wide cp-dash-actions">
      <button type="submit" className="cp-button cp-button-primary" aria-disabled={busy || undefined}>
        {ui(busy ? SAVING_LABEL : SAVE_LABEL)}
      </button>
      <button type="button" className="cp-button" aria-disabled={testing || busy || undefined} onClick={onTest}>
        {ui(testing ? TESTING_LABEL : TEST_LABEL)}
      </button>
      <p role="status" className="cp-muted">
        {saved ? ui(SAVED_NOTICE) : ""}
      </p>
    </div>
  );
}

export function MailSettingsPanel({ onClose }: { onClose: () => void }) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [answer, setAnswer] = useState<MailSettingsAnswer | null>(null);
  const [values, setValues] = useState<Values>(EMPTY);
  /** A refusal of the route (the form's own rules passed, the server's did not). */
  const [refusal, setRefusal] = useState<{ field: MailSettingsField; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = useShownFields<MailSettingsField>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [provider, setProvider] = useState(DEFAULT_PROVIDER.id);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testAnswer, setTestAnswer] = useState<MailTestAnswer | null>(null);
  /** Numbers the test requests: an edit while one runs makes its answer stale, so it is dropped. */
  const [latestTest] = useState(createLatestRequest);

  /** Any edit: the answer shown (or still on its way) was for other values. */
  const forgetTestAnswer = () => {
    latestTest.cancel();
    setTesting(false);
    setTestAnswer(null);
  };

  // The panel opens under the header's button: the focus moves to it, so Esc and the fields are one Tab away.
  useEffect(() => {
    heading.current?.focus();
  }, []);

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    onClose();
  };

  useEffect(() => {
    void mailSettingsRequest().then((result) => {
      if (!result.ok) return setError(result.message);
      const loaded = valuesOf(result.value);
      setAnswer(result.value);
      setValues(loaded);
      setProvider(providerIdOf(loaded.host, Number(loaded.port)));
    });
  }, []);

  const required = requiredMailSettingsFields();
  /** Every problem of the values now; a field shows its own once it was left or «Αποθήκευση» was pressed. */
  const cleaned = cleanMailSettings(values);
  // A stored password belongs to the server it was stored with: after the server changes it must be typed again.
  const retypePassword = answer !== null && answer.passwordSet && answer.settings !== null && !storedPasswordFits(answer.settings, cleaned.host);
  const problems: Partial<Record<MailSettingsField, string>> = {
    ...mailSettingsProblems(cleaned),
    ...(retypePassword && cleaned.password === "" ? { password: PASSWORD_FOR_OTHER_SERVER } : {}),
  };
  const isRequired = (field: MailSettingsField) => required.has(field) || (field === "password" && retypePassword);
  const problemOf = (field: MailSettingsField): string | null => {
    if (refusal?.field === field) return refusal.message;
    return shown.isShown(field) ? (problems[field] ?? null) : null;
  };

  /** Shows every problem and moves to the first wrong field; `true` when all is right. */
  const checkForm = (): boolean => {
    shown.submit();
    setRefusal(null);
    const firstWrong = FIELD_ORDER.find((field) => problems[field] !== undefined);
    if (!firstWrong) return true;
    // The fold of a wrong server or port opens on the next render: focus after it; a fold the Owner closed is opened first.
    setTimeout(() => revealAndFocus(document.getElementById(`${id}-${firstWrong}`)), 0);
    return false;
  };

  const chooseProvider = (choice: string) => {
    setProvider(choice);
    setSaved(false);
    forgetTestAnswer();
    setRefusal(null);
    const preset = MAIL_PROVIDERS.find((candidate) => candidate.id === choice);
    if (!preset) return setAdvancedOpen(true);
    setValues((current) => ({ ...current, host: preset.host, port: String(preset.port) }));
  };

  const testConnection = async () => {
    if (busy || testing) return;
    setError(null);
    forgetTestAnswer();
    if (!checkForm()) return;
    const ticket = latestTest.start();
    setTesting(true);
    const result = await testMailConnectionRequest(cleaned);
    if (!latestTest.isCurrent(ticket)) return;
    setTesting(false);
    if (!result.ok) return setError(result.message);
    setTestAnswer(result.value);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSaved(false);
    setError(null);
    if (!checkForm()) return;
    setBusy(true);
    const result = await saveMailSettingsRequest(cleaned);
    setBusy(false);
    if (!result.ok) {
      const field = result.body?.field;
      if (typeof field === "string" && field in MAIL_SETTINGS_LABELS) return setRefusal({ field: field as MailSettingsField, message: result.message });
      return setError(result.message);
    }
    setAnswer(result.value);
    setValues(valuesOf(result.value));
    setSaved(true);
  };

  /** One field: its label, box, hint and problem line. */
  const renderField = (entry: FieldEntry) => {
    const { field } = entry;
    const fieldId = `${id}-${field}`;
    const changeField = (typed: string) => {
      setSaved(false);
      forgetTestAnswer();
      if (refusal?.field === field) setRefusal(null);
      setValues((current) => ({ ...current, [field]: typed }));
      // Typing the server or port by hand makes the choice «Άλλος», unless the two are still a preset.
      if (PRESET_FIELDS.has(field)) setProvider(providerIdOf(field === "host" ? typed : values.host, Number(field === "port" ? typed : values.port)));
    };
    return (
      <MailSettingsPanelField
        key={field}
        fieldId={fieldId}
        entry={entry}
        value={values[field]}
        required={isRequired(field)}
        wrong={problemOf(field)}
        hintSuffix={field === "password" && answer ? ` ${ui(retypePassword ? PASSWORD_FOR_OTHER_SERVER : answer.passwordSet ? PASSWORD_STORED : PASSWORD_MISSING)}` : ""}
        onBlur={() => shown.leave(field)}
        onChange={changeField}
      />
    );
  };

  const advancedHasProblem = FIELDS.some(({ field }) => ADVANCED_FIELDS.has(field) && problemOf(field) !== null);
  const providerHint = MAIL_PROVIDERS.find((candidate) => candidate.id === provider)?.hint;

  return (
    <section className="cp-clients-panel cp-clients-mail" aria-labelledby={`${id}-heading`} onKeyDown={closeOnEscape}>
      <MailSettingsPanelHeader id={id} headingRef={heading} onClose={onClose} />
      <p className="cp-clients-hint">{ui(MAIL_SETTINGS_INTRO)}</p>
      {answer && !answer.mailerInstalled ? <p className="cp-notice">{mailerMissingSentence()}</p> : null}
      <form className="cp-clients-form" onSubmit={submit} noValidate>
        <div className="cp-clients-wide">
          <RequiredLegend />
        </div>
        <MailSettingsPanelProvider id={id} provider={provider} providerHint={providerHint} onChoose={chooseProvider} />
        {FIELDS.filter(({ field }) => !ADVANCED_FIELDS.has(field)).map(renderField)}
        <MailSettingsPanelAdvanced
          open={advancedOpen || provider === OTHER_PROVIDER_ID || providerHint !== undefined || advancedHasProblem}
          onToggle={setAdvancedOpen}
        >
          {FIELDS.filter(({ field }) => ADVANCED_FIELDS.has(field)).map(renderField)}
        </MailSettingsPanelAdvanced>
        <MailSettingsPanelActions busy={busy} testing={testing} saved={saved} onTest={() => void testConnection()} />
        <p className={testAnswer?.works === false ? "cp-notice cp-notice-error cp-clients-wide" : "cp-muted cp-clients-wide"} role="status">
          {testAnswer ? ui(testAnswer.message) : ""}
        </p>
      </form>
      {error ? (
        <p className="cp-notice cp-notice-error" role="alert">
          {ui(error)}
        </p>
      ) : null}
    </section>
  );
}
