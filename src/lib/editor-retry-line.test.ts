import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EditorNotices } from "@/app/admin/shell/editor-notices";
import { SETTINGS_SHEET_FOCUS_ID } from "@/app/admin/panels/site-settings-sheet";
import { handOverFocus } from "@/app/admin/shell/editor-notices";
import { EDITOR_CONTENT_ID } from "@/app/admin/shell/shell-types";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";
import { siteSheetHtml } from "@/lib/test-fixtures/site-sheet";
import { showsRetryLine, type SaveFailure, type SaveState } from "@/lib/save-policy";

/**
 * UXF-18 (review L3, L5, M5): the visible half of the retry line — the countdown and «Δοκιμή τώρα» outside the alert,
 * the static «It will try again by itself» inside it, the button that stays (inert) while the try runs.
 */

const FAILURE_SENTENCE = "Η αποθήκευση απέτυχε.";

/** The sticky parts of the notices are off; only the save alert and its retry line are drawn. */
function notices(options: { failure: SaveFailure | null; saveState: SaveState; retryAt: number | null; alertText: string | null; showRetryLine?: boolean }): string {
  const props = {
    readOnly: false,
    commands: undefined,
    editorApi: {},
    content: {},
    locale: "el",
    save: { failure: options.failure, retryAt: options.retryAt, invalidPath: null },
    saveState: options.saveState,
    alertText: options.alertText,
    saveProblems: { reloadStale: () => {}, recovery: null, recoverySavedAgain: false, restoreRecovery: () => {}, discardRecovery: () => {} },
    missingMedia: [],
    gates: { ratingIssue: null, translationIssue: null, redirectIssue: null, calBookingIssue: null, contrastWarning: null, sayPublishRefused: false },
    navigation: { openSiteGroup: () => {}, goToInvalidField: () => {}, showStyleTab: () => {} },
    shownNotice: null,
    onRetryNow: () => {},
    showRetryLine: options.showRetryLine,
  };
  return renderToStaticMarkup(createElement(EditorNotices, props as never));
}

/** The text inside the `role="alert"` paragraph. */
const alertOf = (markup: string): string => /<p[^>]*role="alert"[^>]*>([\s\S]*?)<\/p>/.exec(markup)?.[1] ?? "";

test("a network failure with a planned retry: «Νέα προσπάθεια σε 10 δευτ.» and «Δοκιμή τώρα» sit outside the alert", () => {
  const markup = notices({ failure: "network", saveState: "error", retryAt: Date.now() + 10_000, alertText: FAILURE_SENTENCE });
  const alert = alertOf(markup);
  assert.ok(alert.includes(FAILURE_SENTENCE));
  assert.ok(!alert.includes("Δοκιμή τώρα") && !alert.includes("Νέα προσπάθεια"), "the ticking number is not announced");
  assert.match(markup, /Νέα προσπάθεια σε 10 δευτ\./);
  assert.match(markup, /<button[^>]*>Δοκιμή τώρα<\/button>/);
});

test("L3: the alert says once, in words, that the editor tries again by itself; the line is not a second red box", () => {
  const markup = notices({ failure: "network", saveState: "error", retryAt: Date.now() + 10_000, alertText: FAILURE_SENTENCE });
  assert.ok(alertOf(markup).includes("Θα ξαναδοκιμάσει μόνος του."));
  const line = /<p class="([^"]*)">(?:(?!<\/p>)[\s\S])*Δοκιμή τώρα/.exec(markup);
  assert.ok(line, "the retry line");
  assert.doesNotMatch(line[1], /editor-notice-error/);
});

test("a refusal (stale) says nothing about a retry: no line, no promise", () => {
  const markup = notices({ failure: "stale", saveState: "error", retryAt: null, alertText: "Άλλη καρτέλα αποθήκευσε πρώτη." });
  assert.ok(!markup.includes("Δοκιμή τώρα"));
  assert.ok(!markup.includes("Νέα προσπάθεια"));
  assert.ok(!markup.includes("Θα ξαναδοκιμάσει"));
});

test("M5: while the try runs the line stays, its button inert (aria-disabled) and the text says «Αποθήκευση…»", () => {
  const markup = notices({ failure: "network", saveState: "saving", retryAt: null, alertText: null });
  assert.match(markup, /Αποθήκευση…/);
  assert.match(markup, /<button[^>]*aria-disabled="true"[^>]*>Δοκιμή τώρα<\/button>/);
  assert.ok(!markup.includes("Νέα προσπάθεια"));
});

test("M5: behind the full modal sheet the bar draws no line (the sheet's footer does)", () => {
  const markup = notices({ failure: "network", saveState: "error", retryAt: Date.now() + 10_000, alertText: FAILURE_SENTENCE, showRetryLine: false });
  assert.ok(!markup.includes("Δοκιμή τώρα"));
});

test("M5: the line shows for a retried failure in the error and saving states only", () => {
  assert.equal(showsRetryLine("network", "error"), true);
  assert.equal(showsRetryLine("server", "saving"), true);
  assert.equal(showsRetryLine("network", "clean"), false);
  assert.equal(showsRetryLine("network", "dirty"), false);
  assert.equal(showsRetryLine("stale", "error"), false);
  assert.equal(showsRetryLine(null, "error"), false);
});

test("UXF-18 re-review F2: a line that held the keyboard hands it to its own target, not the page region behind the modal sheet", () => {
  const focused: string[] = [];
  const button = {} as HTMLElement;
  const documentWith = (active: unknown) => ({ activeElement: active as Element | null, getElementById: (id: string) => ({ focus: () => focused.push(id) }) as unknown as HTMLElement });
  handOverFocus(button, SETTINGS_SHEET_FOCUS_ID, documentWith(button));
  assert.deepEqual(focused, [SETTINGS_SHEET_FOCUS_ID]);
  handOverFocus(button, SETTINGS_SHEET_FOCUS_ID, documentWith(null));
  handOverFocus(null, SETTINGS_SHEET_FOCUS_ID, documentWith(null));
  assert.equal(focused.length, 1, "no keyboard on the button: nothing is moved");
});

test("UXF-18 re-review F2: the sheet draws the element its retry line hands the keyboard to, focusable by script", () => {
  const html = siteSheetHtml(loadContent(DOCTOR_EXAMPLE));
  assert.match(html, new RegExp(`<p id="${SETTINGS_SHEET_FOCUS_ID}" tabindex="-1"`));
  assert.notEqual(SETTINGS_SHEET_FOCUS_ID, EDITOR_CONTENT_ID);
});
