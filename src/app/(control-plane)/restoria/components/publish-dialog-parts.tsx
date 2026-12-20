"use client";

import { Check } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode, type RefObject } from "react";
import { AUTOFOCUS } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { Banner, Spinner, StatusPill } from "@/app/admin/ui-kit";
import { errorSentence, LOCAL_SENTENCES } from "@/lib/publish-status";
import { ui } from "@/lib/ui-text";
import { NewTabNote } from "./new-tab-note";
import { printBuildKeySheet } from "./build-key-sheet-print";
import { PRINT_FAILED_SENTENCE } from "./print-html";
import {
  badgeLabel,
  badgeText,
  guessOnlineHint,
  badgeTone,
  CHECK_STATUS_LABEL,
  DOCTOR_KEY_CHECK,
  DOCTOR_KEY_FOLD_LABEL,
  DOCTOR_KEY_HINT,
  DOCTOR_KEY_LABEL,
  refusalNextStep,
  type RefusalCommand,
  TEST_PUBLISH_HINT,
  TEST_PUBLISH_LABEL,
  FIELD_LINKS_EDITOR_INTRO,
  FIELD_LINKS_INTRO,
  WARNING_LINKS_INTRO,
  GO_TO_FIELD_LABEL,
  namesPublishSettings,
  SETTINGS_LABEL,
  type SitePublishInfo,
} from "../lib/publish-copy";
import { PRINT_SHEET_LABEL } from "../lib/attention-copy";
import { editorFieldUrl } from "../lib/editor-field-url";
import { KEY_WIDENING_STEPS, KEY_WIDENING_TITLE } from "../lib/key-widening";
import { CLOUDFLARE_TOKENS_URL } from "./key-permissions-list";
import type { MissingEditor } from "../lib/missing-copy";
import type { FieldLink } from "../publish/field-places";
import { stepStateLabel, type PublishOperation, type OperationPlan, type OperationRequest, type OperationResponse, type PublishBadge, type StepReport } from "../publish/types";
import { FieldGo } from "./leftover-list";
import type { ApiResultWithBody } from "./site-api";
import { BADGE_STYLES } from "./publish-dialog-styles";

/** What the finished operation offers next (a publish: «Κατάσταση δημοσίευσης…»), chosen from its answer. */
export type DoneAction = { label: string; onSelect: () => void };

export interface PublishSite {
  readonly slug: string;
  readonly displayName: string;
}

export type SiteFlowKind =
  | "publish"
  | "provision"
  | "invite"
  | "status"
  | "rollback"
  | "offline"
  | "online"
  | "upgrade"
  /** «Επαναφορά προηγούμενης μηχανής…» (RS-UPG-SAFE). */
  | "engineRollback"
  /** The pictures of the live pages that differ after an upgrade (RS-UPG-SAFE), to look at only. */
  | "liveDifferences"
  | "audit"
  | "domain"
  | "handover"
  | "brevoKey"
  /** «Δημοσίευση στο Google…» (RS-ONBOARD-05): the guide's one step that opens the site to search engines. */
  | "goPublic"
  /** «Τι λείπει πριν τη δημοσίευση» (RS-UX-FIX-04): the pre-publish checks as a list, no key needed. */
  | "missing";

/** Every flow but the settings: the ones that can ask for them (`SettingsFlow.returnTo`) and be shown again after. */
export type ReturnableFlow =
  /**
   * `afterPublish`: a publish just ended (its build is followed); `retry`: the card's «Νέα κατασκευή» (built again first).
   */
  | {
      kind: SiteFlowKind;
      site: PublishSite;
      info: SitePublishInfo;
      afterPublish?: boolean;
      retry?: boolean;
      /** The publish plan opens with «Δοκιμαστική δημοσίευση» ticked (the list's and the menu's «Δοκιμαστική δημοσίευση…»). */
      test?: boolean;
      /**
       * «Δημοσίευση στο Google…» opened this publish after saving «Εκτός μηχανών αναζήτησης» off (the revision of that
       * save): a publish that is closed or refused puts the switch back on (`goPublicUndoRequest`).
       */
      goPublic?: { revision: number };
      /** The activity tray's «Λεπτομέρειες»: the operation's dialog opens on this answer (plan 62 Phase 5). */
      answered?: ApiResultWithBody<OperationResponse>;
      /**
       * With `answered`: the tray row it came from and the plan that run confirmed. A run stopped on page differences is
       * resolved there: «Άκυρο» marks the row cancelled, «Αποδοχή αυτών των διαφορών» runs the plan again in the tray.
       */
      fromTray?: { readonly trayId: number; readonly plan: OperationPlan | null };
      /** Set when the flow comes back from «Ρυθμίσεις δημοσίευσης…» (`returnTo`): it mounts anew and asks again. */
      returned?: number;
      /** «Τι λείπει»: opened from an editor, which lets «Μετάβαση» open the field in place and «Άδειασμα όλων» work on its document (UXF-12). */
      missingEditor?: MissingEditor;
      /** «Κλειδί Brevo…» opened for a contact form without a newsletter: «Μόνο έλεγχος Turnstile» takes the focus (UXF2-B4-D review R5). */
      turnstileFirst?: boolean;
      /** The handover guide opened this flow (UXF3-M): closing it opens the guide again, its facts read anew (`comeBack`). */
      returnTo?: ReturnableFlow;
    }
  | { kind: "upgradeAll"; returned?: number }
  | { kind: "restoreBackup"; returned?: number };

/** `returnTo`: the dialog that asked for the settings (a message named them); closing the settings opens it again. */
export type SettingsFlow = { kind: "settings"; returnTo?: ReturnableFlow };

export type PublishFlow = ReturnableFlow | SettingsFlow;

/**
 * What the settings sheet's closing button says when it goes back to the dialog that asked for it (UXF3-S, C3-08): the
 * dialog's name for the two publish dialogs, a plain «Επιστροφή» for the rest; `null` (the usual «Κλείσιμο») when it was opened on its own.
 */
export function settingsReturnLabel(returnTo: ReturnableFlow | undefined): string | null {
  if (!returnTo) return null;
  if (returnTo.kind !== "publish") return "Επιστροφή";
  return returnTo.info.provisioned ? "Επιστροφή στη «Δημοσίευση»" : "Επιστροφή στην «Πρώτη δημοσίευση»";
}

/**
 * `next`, the flow a dialog opens in place of `from`, keeps the editor `from` was opened from (UXF-12): a command of the
 * handover guide, a follow-up of a publish. Without it «Μετάβαση» there would reload the editor, and «Άδειασμα όλων»
 * would not be offered.
 */
export function carryMissingEditor(next: ReturnableFlow, from: PublishFlow): ReturnableFlow {
  const editor = "missingEditor" in from ? from.missingEditor : undefined;
  if (!editor || !("site" in next)) return next;
  return { ...next, missingEditor: editor };
}

export type OperationRunner = (body: OperationRequest & Record<string, unknown>) => Promise<ApiResultWithBody<OperationResponse>>;

export const CLOSE = "Κλείσιμο";
export const CANCEL = "Άκυρο";
export const LOADING = "Γίνεται έλεγχος· τίποτα δεν αλλάζει ακόμη…";
export const RUNNING = "Εκτελείται· μην κλείσετε τον επεξεργαστή…";
export const RUNNING_KEPT_OPEN =
  "Η ενέργεια συνεχίζεται, οπότε το παράθυρο μένει ανοιχτό μέχρι να τελειώσει, για να δείτε το αποτέλεσμα. Μην κλείσετε τον επεξεργαστή…";
export const CHECK_AGAIN = "Έλεγχος ξανά";

/** A menu label as a dialog title: in the interface language, without the «…» that says a dialog opens. */
export function menuTitle(label: string): string {
  return ui(label).replace("…", "");
}

// ---------------------------------------------------------------------------------------------------------
// Small parts

/** Focus the element marked `AUTOFOCUS` inside `ref` whenever `key` changes (the dialog's body was replaced). */
export function useFocusOnChange(ref: RefObject<HTMLElement | null>, key: string): void {
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(`[${AUTOFOCUS}]`)?.focus();
  }, [ref, key]);
}

/**
 * The site's publish state as the kit's pill (plan 62 Phase 5), named «Δημοσίευση: …» for a screen reader. `guess`
 * (given while no status check has read the state) makes an «Online» say in words that it is the last publish's word,
 * with the time (`now`: `null` where there is no clock), and its tooltip says where it comes from (UXF-24).
 */
export function PublishBadgeChip({
  badge,
  guess,
  checkable = false,
  dot = false,
}: {
  badge: PublishBadge;
  /** The pill starts with its colour's dot instead of ending with the tick (a site's row, RS-UI-E16). */
  dot?: boolean;
  guess?: { info: Pick<SitePublishInfo, "lastPublishedAt">; now: number | null };
  /** «Έλεγχος τώρα» is beside the chip: its tooltip names that button; without it the tooltip does not (UXF-24 review). */
  checkable?: boolean;
}) {
  const unchecked = guess !== undefined && badge === "online";
  return (
    <p className="cp-publish-badge" title={unchecked ? guessOnlineHint(checkable) : undefined} suppressHydrationWarning={unchecked}>
      <style href="cp-publish-badge" precedence="default">
        {BADGE_STYLES}
      </style>
      <StatusPill tone={badgeTone(badge)} dot={dot}>
        <span className="cp-visually-hidden">{ui("Δημοσίευση:")} </span>
        {guess ? badgeText(badge, false, guess.info, guess.now) : ui(badgeLabel(badge))}
        {/* The tick is an icon, not a character of the word (UXF2-B5-B, B5-31); a guessed «Online» was not checked, so it has none. */}
        {badge === "online" && !unchecked && !dot ? <Check aria-hidden="true" size={14} /> : null}
      </StatusPill>
    </p>
  );
}

/** The steps, each with its state in the words its operation calls for (`stepStateLabel`). */
export function StepList({ steps, operation }: { steps: readonly StepReport[]; operation: PublishOperation | null }) {
  if (steps.length === 0) return null;
  return (
    <ol className="cp-steps">
      {steps.map((step) => (
        <li key={step.id} className={`cp-step cp-step-${step.state}`}>
          <span className="cp-step-title">{ui(step.title)}</span>
          <span className="cp-step-state">{ui(stepStateLabel(step.state, operation))}</span>
          {step.detail ? <span className="cp-step-detail">{ui(step.detail)}</span> : null}
          {step.manual ? (
            <span className="cp-step-manual">
              {ui(step.manual.instructions)}
              {step.manual.url ? (
                <>
                  {" "}
                  <a href={step.manual.url} target="_blank" rel="noopener noreferrer">
                    {ui("Άνοιγμα της σελίδας")}
                    <NewTabNote />
                  </a>
                </>
              ) : null}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** `id`: a control's `aria-describedby` names the list, so a screen reader speaks it with the control. */
export function Sentences({ lines, id }: { lines: readonly string[]; id?: string }) {
  if (lines.length === 0) return null;
  return (
    <ul className="cp-sentences" id={id}>
      {lines.map((line) => (
        <li key={line}>{ui(line)}</li>
      ))}
    </ul>
  );
}

export function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

/** The steps a refusal carries (`details.steps`), when they look like steps. */
export function refusalSteps(body: Record<string, unknown> | null): StepReport[] {
  const steps = body?.steps;
  if (!Array.isArray(steps)) return [];
  return steps.filter((step): step is StepReport => typeof step === "object" && step !== null && "id" in step && "state" in step);
}

/**
 * The one-time «All accounts» prompt (`key-widening.ts`) as a banner (E18): its title, the problem in one sentence, the
 * exact clicks folded under «Βήματα», and the one action: the page of Cloudflare's keys, where they are made.
 */
export function KeyWideningNote({ problem }: { problem: string }) {
  return (
    <Banner
      tone="warn"
      role="note"
      title={ui(KEY_WIDENING_TITLE)}
      action={
        <a className="admin-dialog-button cp-link-button" href={CLOUDFLARE_TOKENS_URL} target="_blank" rel="noopener noreferrer">
          {ui("Άνοιγμα της σελίδας")}
          <NewTabNote />
        </a>
      }
    >
      <p>{ui(problem)}</p>
      <details className="cp-banner-steps">
        <summary>{ui("Βήματα")}</summary>
        <p>{ui(KEY_WIDENING_STEPS)}</p>
      </details>
    </Banner>
  );
}

/** A server sentence in the interface language: a code's own sentence arrives filled in Greek, so it is looked up by its code. */
export function refusalWords(code: string | null, message: string): string {
  if (code !== null && LOCAL_SENTENCES[code as keyof typeof LOCAL_SENTENCES] === message) return errorSentence(code) ?? ui(message);
  return ui(message);
}

/** A single action's wait (E12): the small spinner, then the words; the caller's live region says them. */
export function Working({ text }: { text: string }) {
  return (
    <p className="admin-dialog-text cp-working">
      <Spinner size={16} />
      {text}
    </p>
  );
}

/** The fields a `checks_failed` refusal names (`details.fields`), when they look like fields. */
export function refusalFields(body: Record<string, unknown> | null): FieldLink[] {
  const fields = body?.fields;
  if (!Array.isArray(fields)) return [];
  return fields.filter((field): field is FieldLink => typeof field === "object" && field !== null && typeof field.label === "string" && Array.isArray(field.path));
}

/**
 * «Μετάβαση» to each field a refused publish names: from an editor (`editor`) the field opens in place, on the
 * dashboard the editor opens at it (`editorFieldUrl`). Each says where it goes, for a screen reader.
 */
export function FieldLinks({ slug, fields, intro, editor }: { slug: string; fields: readonly FieldLink[]; intro?: string; editor?: MissingEditor }) {
  if (fields.length === 0) return null;
  // Inside the editor the button is the editor's own, not a card on the dashboard (B5-33).
  const text = intro ?? (editor ? FIELD_LINKS_EDITOR_INTRO : FIELD_LINKS_INTRO);
  return (
    <>
      <p className="admin-dialog-text">{ui(text)}</p>
      <ul className="cp-field-links">
        {fields.map((field) => (
          <li key={field.label}>
            <span>{ui(field.label)}</span>{" "}
            {editor ? (
              <FieldGo className="cp-go" slug={slug} path={field.path} where={field.label} editor={editor} />
            ) : (
              <a href={editorFieldUrl(slug, field.path)} aria-label={ui("Μετάβαση: {where}", { where: ui(field.label) })}>
                {ui(GO_TO_FIELD_LABEL)}
              </a>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The new plan a `plan_changed` refusal carries (`details.plan`). */
export function refusalPlan(body: Record<string, unknown> | null): OperationPlan | null {
  const plan = body?.plan;
  return typeof plan === "object" && plan !== null && "planHash" in plan && "steps" in plan ? (plan as OperationPlan) : null;
}

/**
 * «Δοκιμαστική δημοσίευση» with its one-line hint: changing it asks for a new plan
 * at once, since the checks and the plan depend on it.
 */
export function TestPublishChoice({ id, checked, onChange }: { id: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <div className="cp-test-choice">
      <label className="cp-choice">
        <input type="checkbox" checked={checked} aria-describedby={`${id}-test-hint`} onChange={(event) => onChange(event.target.checked)} />
        <span>{ui(TEST_PUBLISH_LABEL)}</span>
      </label>
      <p id={`${id}-test-hint`} className="admin-dialog-hint">
        {ui(TEST_PUBLISH_HINT)}
      </p>
    </div>
  );
}

/**
 * «Κλειδί κατασκευής του ιατρού» (plan 66): the key the Doctor made, pasted here. It stays only in this dialog and
 * goes with every request of the run; «Έλεγχος κλειδιού» asks for the plan again with it.
 */
export function DoctorKeyField({ id, value, onChange, onCheck }: { id: string; value: string; onChange: (value: string) => void; onCheck: () => void }) {
  const [printFailed, setPrintFailed] = useState(false);
  const canCheck = value.trim() !== "";
  /** Prints the guide the Doctor follows; a print that did not open says so, never nothing. */
  const printGuide = async () => {
    const printed = await printBuildKeySheet();
    setPrintFailed(!printed.ok);
  };
  return (
    <div className="admin-dialog-field">
      <label htmlFor={`${id}-doctor-key`} className="admin-dialog-label">
        {ui(DOCTOR_KEY_LABEL)}
      </label>
      <input
        id={`${id}-doctor-key`}
        type="password"
        className={`admin-dialog-input ${fieldSizeClass("token", "text")}`}
        value={value}
        autoComplete="off"
        spellCheck={false}
        aria-describedby={`${id}-doctor-key-hint`}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Enter here checks the key; inside the run's form it would start the run instead (UXF3-L, C3-05).
          if (event.key !== "Enter") return;
          event.preventDefault();
          if (canCheck) onCheck();
        }}
      />
      <p id={`${id}-doctor-key-hint`} className="admin-dialog-hint">
        {ui(DOCTOR_KEY_HINT)}
      </p>
      <button type="button" className="admin-dialog-button" onClick={() => void printGuide()}>
        {ui(PRINT_SHEET_LABEL)}
      </button>
      {/* The live region stays in the page, so a print that did not open is read out when its sentence appears. */}
      <div role="status">
        {printFailed ? <p className="admin-dialog-hint">{ui(PRINT_FAILED_SENTENCE)}</p> : null}
      </div>
      <button type="button" className="admin-dialog-button" onClick={onCheck} disabled={!canCheck}>
        {ui(DOCTOR_KEY_CHECK)}
      </button>
    </div>
  );
}

/**
 * The Doctor's key field: drawn itself when it is needed (`open`, see `doctorKeyOpen`), else inside a closed fold, so a
 * first publish shows no password box nobody asked for. The field stays in the page either way: a key typed in it goes
 * with every request.
 */
export function DoctorKeySection({ open, ...field }: { id: string; value: string; open: boolean; onChange: (value: string) => void; onCheck: () => void }) {
  if (open) return <DoctorKeyField {...field} />;
  return (
    <details className="cp-doctor-key-fold">
      <summary>{ui(DOCTOR_KEY_FOLD_LABEL)}</summary>
      <DoctorKeyField {...field} />
    </details>
  );
}

/**
 * The refusal's way on: the command its code and reason name (`refusalNextStep`: «Επανεμφάνιση στο κοινό…»,
 * «Κατάσταση δημοσίευσης…», «Πρώτη δημοσίευση…») when the opener can open it, else «Έλεγχος ξανά» (after a lost answer
 * «Έλεγχος κατάστασης»: the same check, named for what it finds out).
 */
export function RefusalNextButton({
  code,
  reason = null,
  lost,
  onCommand,
  onCheckAgain,
}: {
  code: string | null;
  reason?: string | null;
  lost: boolean;
  onCommand?: (command: RefusalCommand) => void;
  onCheckAgain: () => void;
}) {
  const next = onCommand ? refusalNextStep(code, reason) : null;
  if (next && onCommand) {
    return (
      <button type="button" className="admin-dialog-button" onClick={() => onCommand(next.command)}>
        {ui(next.label)}
      </button>
    );
  }
  return (
    <button type="button" className="admin-dialog-button" onClick={onCheckAgain}>
      {ui(lost ? CHECK_STATUS_LABEL : CHECK_AGAIN)}
    </button>
  );
}

/** Every sentence of `steps` (a step's detail and what the Owner must do by hand): the messages a plan or a refusal shows. */
export function stepMessages(steps: readonly StepReport[]): string[] {
  return steps.flatMap((step) => [step.detail, step.manual?.instructions]).filter((text): text is string => Boolean(text));
}

/**
 * What opens «Ρυθμίσεις δημοσίευσης…» from the dialog being shown (`PublishDialogs` provides it per flow): the settings
 * come up, and once they are closed this dialog again (`PublishFlow` `settings.returnTo`). `null` outside
 * `PublishDialogs`, where the dialogs have their own way to the settings.
 */
export const SettingsOpenerContext = createContext<(() => void) | null>(null);

/**
 * «Ρυθμίσεις δημοσίευσης…» beside a message that names them (UX-022, `namesPublishSettings`): any dialog shows its
 * messages through this, so no sentence sends the Owner to a place without a button to it.
 */
export function SettingsForMessages({
  messages,
  codes = [],
  alone = false,
  className = "admin-dialog-button",
  otherwise = null,
}: {
  /** Shown instead when no message names the settings (a banner's one action is then its refusal's way on). */
  otherwise?: ReactNode;
  messages: readonly (string | null | undefined)[];
  /** The refusal codes of the messages: «not_configured» says it, whatever the words; otherwise a message that names the settings does. */
  codes?: readonly (string | null | undefined)[];
  alone?: boolean;
  className?: string;
}) {
  const open = useContext(SettingsOpenerContext);
  const coded = codes.filter(Boolean);
  const needed = coded.includes("not_configured") || namesPublishSettings(messages);
  if (!open || !needed) return otherwise;
  const button = (
    <button type="button" className={className} onClick={open}>
      {ui(SETTINGS_LABEL)}
    </button>
  );
  // `alone`: not inside a row of buttons already, so it gets its own.
  return alone ? <div className="admin-dialog-actions">{button}</div> : button;
}

/**
 * The finished operation's buttons (E06): «Κλείσιμο» is the one filled button and takes the focus; the next step, when
 * there is one, is the quiet one.
 */
export function DoneActions({ action, close }: { action: DoneAction | undefined; close: (focus: boolean, weight: "quiet" | "main") => ReactNode }) {
  return (
    <div className="admin-dialog-actions">
      {action ? (
        <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={action.onSelect}>
          {ui(action.label)}
        </button>
      ) : null}
      {close(true, "main")}
    </div>
  );
}
