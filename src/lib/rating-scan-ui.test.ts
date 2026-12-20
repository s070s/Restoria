import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { hostUrls } from "@/app/admin/host";
import { formatFigures, isRatingScanResult, RATING_SCAN_APPLY, RatingScanDialog, ratingScanCommit } from "@/app/admin/rating-scan";
import type { RatingScanResult } from "@/lib/rating-sources";
import type { Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";
import { initUiLanguage } from "@/lib/ui-text";
import { ENGLISH } from "@/lib/ui-text/english";

/**
 * The editor's side of «Ανάγνωση αριθμών» (plan 36): «Εφαρμογή» as one undo step that
 * changes only the rating, the dialog, the answer check, and that only the local editor has it.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);
const RATING = DOCTOR.rating!;
const TODAY = "2026-10-04";

const BOTH: RatingScanResult = {
  doctorAnytime: { ok: true, figures: { count: 92, average: 4.9 } },
  google: { ok: true, figures: { count: 30, average: 4.5 } },
};
const GOOGLE_FAILED: RatingScanResult = {
  doctorAnytime: { ok: true, figures: { count: 95, average: 4.95 } },
  google: { ok: false, message: "Η σελίδα του Google Maps δεν έδειξε βαθμολογία." },
};
const NOTHING: RatingScanResult = {
  doctorAnytime: { ok: false, message: "Α." },
  google: { ok: false, message: "Β." },
};

test("the editor commits the read-out as one step that changes only the rating", () => {
  const step = ratingScanCommit(DOCTOR, BOTH, TODAY);
  assert.ok(step);
  assert.equal(step.text, "Οι αριθμοί κριτικών ενημερώθηκαν από DoctorAnytime και Google.");
  const { rating: changed, ...rest } = step.doc;
  const { rating: original, ...unchanged } = DOCTOR;
  assert.deepEqual(rest, unchanged);
  assert.notDeepEqual(changed, original);
  assert.equal(ratingScanCommit(DOCTOR, GOOGLE_FAILED, TODAY)?.text, "Οι αριθμοί κριτικών ενημερώθηκαν από DoctorAnytime.");
  assert.equal(ratingScanCommit(DOCTOR, NOTHING, TODAY), null);
  assert.equal(ratingScanCommit({ ...DOCTOR, rating: null } as Content, BOTH, TODAY), null);

  // «Εφαρμογή» goes through the frame's `commit` (one undo step with «Αναίρεση»), never a plain `setContent`.
  const source = readFileSync(join(process.cwd(), "src", "app", "admin", "rating-scan.tsx"), "utf8");
  const apply = source.match(/function apply\(\) \{([\s\S]*?)\n {2}\}/);
  assert.ok(apply, "the panel defines apply()");
  assert.equal(apply[1].match(/commit\(/g)?.length, 1);
  assert.match(apply[1], /if \(step\) commit\(step\.doc, step\.text\);/);
  assert.doesNotMatch(source, /setContent/);
});

/** The first element in a hook-free tree that `matches`. */
function findElement(node: ReactNode, matches: (props: Record<string, unknown>, type: unknown) => boolean): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, matches);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  if (matches(node.props, node.type)) return node.props;
  return findElement(node.props.children as ReactNode, matches);
}

test("the dialog shows now and found side by side; «Εφαρμογή» is the only way to write, and waits for a figure", () => {
  const applied: string[] = [];
  const tree = RatingScanDialog({ rating: RATING, result: GOOGLE_FAILED, onApply: () => applied.push("apply"), onCancel: () => undefined });
  const applyButton = findElement(tree, (props, type) => type === "button" && props.children === RATING_SCAN_APPLY);
  assert.ok(applyButton);
  assert.equal(applyButton.disabled, false);
  (applyButton.onClick as () => void)();
  assert.deepEqual(applied, ["apply"]);

  const html = renderToStaticMarkup(tree);
  assert.match(html, /DoctorAnytime:<\/strong> τώρα — → βρέθηκαν 95 κριτικές · 4,95/);
  assert.match(html, /Google:<\/strong> τώρα — → Η σελίδα του Google Maps δεν έδειξε βαθμολογία\./);
  assert.match(html, new RegExp(`Στον ιστότοπο:</strong> τώρα ${RATING.count} κριτικές · ${RATING.average.toLocaleString("el-GR")} → 95 κριτικές · 4,9`)); // rounded down: 4.95 → 4.9

  const none = RatingScanDialog({ rating: RATING, result: NOTHING, onApply: () => assert.fail("disabled"), onCancel: () => undefined });
  assert.equal(findElement(none, (props, type) => type === "button" && props.children === RATING_SCAN_APPLY)?.disabled, true);
  assert.equal(formatFigures({ count: 1, average: 5 }), "1 κριτική · 5");
});

test("UXF2-B8-B (B8-09): a platform's message that asks for the technician shows the command in «Για τον τεχνικό σας»", () => {
  const command = "npx --yes playwright --version";
  const result = { doctorAnytime: NOTHING.doctorAnytime, google: { ok: false, message: "Ζητήστε από τον τεχνικό σας.", technician: command } } as const;
  assert.ok(isRatingScanResult(result));
  assert.ok(!isRatingScanResult({ ...result, google: { ...result.google, technician: 7 } }), "a technician that is no string is refused");
  const html = renderToStaticMarkup(RatingScanDialog({ rating: RATING, result, onApply: () => undefined, onCancel: () => undefined }));
  assert.equal(html.split("<details").length - 1, 1, "one fold, for the platform that carries a command");
  assert.match(html, /Για τον τεχνικό σας/);
  assert.ok(html.includes(`<code>${command}</code>`));
});

test("UXF-40: the average of a source is written with the decimal sign of the interface language (R-177)", () => {
  try {
    initUiLanguage("el", null);
    assert.equal(formatFigures({ count: 87, average: 4.9 }), "87 κριτικές · 4,9");
    initUiLanguage("en", ENGLISH);
    assert.match(formatFigures({ count: 87, average: 4.9 }), /4\.9/);
  } finally {
    initUiLanguage("el", null);
  }
});

test("only a well-formed answer of the route opens the dialog", () => {
  assert.ok(isRatingScanResult({ ok: true, ...BOTH }));
  assert.ok(isRatingScanResult(NOTHING));
  assert.ok(!isRatingScanResult({ doctorAnytime: BOTH.doctorAnytime }));
  assert.ok(!isRatingScanResult({ doctorAnytime: { ok: true, figures: { count: "9" } }, google: NOTHING.google }));
  assert.ok(!isRatingScanResult(null));
});

test("the editor's read-out is the site's own route", () => {
  assert.equal(hostUrls({ mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Α" }).ratingScan, "/restoria/sites/dr-a/api/rating-scan");
});
