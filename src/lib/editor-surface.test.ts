import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CalBooking } from "@/components/sections/cal-booking";
import { EditorSurfaceProvider } from "@/components/shared/editor-surface";
import { BOOKING_PLACEHOLDER, TURNSTILE_PLACEHOLDER } from "@/app/admin/preview/surface";
import { PREVIEW_SURFACE } from "@/lib/test-fixtures/preview-surface";
import { TurnstileWidget } from "@/components/shared/turnstile-widget";
import { parseContent, type Content } from "@/lib/schema";
import { submitNewsletter, submitToWorker } from "@/lib/submit";
import { renderPreview } from "@/lib/test-fixtures/preview-canvas";
import el from "@/messages/el.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";

await loadLazyComponents();

/**
 * The editor surface (plan 34, DESIGN §3.5): `/admin/preview` is same-origin with every route that writes a
 * site, so what it renders loads no third-party script, posts no form and calls nobody. Under the flag
 * Cal.com and Turnstile draw placeholders, the forms hand the flag to `submit.ts`, which sends nothing, and
 * the whole preview tree carries no `<script>`. Without the flag (every public page) nothing changes.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const read = (...parts: string[]) => readFileSync(join(HERE, "..", "..", ...parts), "utf8");
const COVERAGE = parseContent(JSON.parse(readFileSync(join(HERE, "test-fixtures", "golden", "coverage.content.json"), "utf8")));
const DOCTOR = parseContent(JSON.parse(read("content", "examples", "doctor.content.json")));

function renderEl(node: ReactNode, surface: boolean): string {
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(EditorSurfaceProvider, { value: surface ? PREVIEW_SURFACE : null }, node)));
}

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function countingFetch(): { calls: string[] } {
  const record = { calls: [] as string[] };
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    record.calls.push(String(input));
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return record;
}

test("submit.ts sends nothing under the editor-surface flag, and sends as before without it", async () => {
  const record = countingFetch();
  assert.deepEqual(await submitToWorker("contact", new FormData(), { editorSurface: true }), { ok: false });
  assert.deepEqual(await submitNewsletter({ email: "a@example.com" }, { editorSurface: true }), { ok: false });
  assert.deepEqual(record.calls, [], "no request left the preview");
  await submitToWorker("contact", new FormData());
  await submitNewsletter({ email: "a@example.com" });
  assert.deepEqual(record.calls, ["/api/forms/contact", "/api/newsletter"]);
});

test("every form that posts hands the flag to submit.ts", () => {
  assert.match(read("src", "components", "shared", "newsletter-form-fields.tsx"), /submitNewsletter\(signup, \{ editorSurface \}\)/);
  assert.match(read("src", "components", "shared", "definition-form.tsx"), /submitToWorker\(definition\.id, [^;]*\{ editorSurface \}\)/);
});

test("Cal.com: a placeholder under the flag, the inline widget's slot otherwise — and its loader never runs under the flag", () => {
  const calcom = { username: "example-clinic", eventType: "first-visit" };
  const preview = renderEl(createElement(CalBooking, { calcom }), true);
  assert.ok(preview.includes(BOOKING_PLACEHOLDER));
  assert.ok(!preview.includes("cal-booking-inline"));
  const site = renderEl(createElement(CalBooking, { calcom }), false);
  assert.ok(site.includes('id="cal-booking-inline"') && !site.includes(BOOKING_PLACEHOLDER));
  assert.ok(!site.includes("data-cal-booking"), "a single slot keeps its markup: only a later slot is marked (the server decides, cal-booking-slot-ids.test.ts)");
  assert.ok(!read("src", "components", "sections", "cal-booking-slot.tsx").includes("removeAttribute"), "no client code rewrites the id");
  assert.equal(renderEl(createElement(CalBooking, { calcom: { username: null, eventType: null } }), true), "");
  const slotSource = read("src", "components", "sections", "cal-booking-slot.tsx");
  assert.match(slotSource, /if \(placeholder !== null\) \{\s*return <p [^\r\n]*<\/p>;\s*\}\s*const mark/, "the placeholder is returned before the card and the calendar exist");
  assert.equal(slotSource.split("= ensureCalLoader();").length - 1, 1, "one call of the loader, inside the calendar the card's button mounts");
});

test("Turnstile: a placeholder under the flag, the challenge's container otherwise — and its script never loads under the flag", () => {
  const onToken = () => {};
  const preview = renderEl(createElement(TurnstileWidget, { siteKey: "1x00000000000000000000AA", onToken, onExpire: onToken }), true);
  assert.ok(preview.includes(TURNSTILE_PLACEHOLDER));
  const site = renderEl(createElement(TurnstileWidget, { siteKey: "1x00000000000000000000AA", onToken, onExpire: onToken }), false);
  assert.match(site, /^<div id="[^"]+"><\/div>$/);
  assert.equal(renderEl(createElement(TurnstileWidget, { siteKey: null, onToken, onExpire: onToken }), true), "");
  assert.match(read("src", "components", "shared", "turnstile-widget.tsx"), /if \(!siteKey \|\| editorSurface\) return;/);
});

test("the placeholders' sentences are the preview's own: no component a public page ships spells them out", () => {
  for (const file of [
    ["src", "components", "shared", "editor-surface.tsx"],
    ["src", "components", "sections", "cal-booking.tsx"],
    ["src", "components", "shared", "turnstile-widget.tsx"],
  ]) {
    const source = read(...file);
    assert.ok(!source.includes(BOOKING_PLACEHOLDER) && !source.includes(TURNSTILE_PLACEHOLDER), file.join("/"));
  }
});

test("the preview tree renders no <script>: booking, forms with Turnstile, newsletters", () => {
  const previewHtml = (content: Content, slug: string) => renderPreview(content, slug);
  const withForms = structuredClone(DOCTOR);
  withForms.integrations.turnstile.siteKey = "1x00000000000000000000AA";
  withForms.integrations.formDelivery.enabled = true;
  withForms.integrations.calcom = { username: "example-clinic", eventType: "first-visit" };
  const extras = previewHtml(COVERAGE, "extras");
  const contact = previewHtml(withForms, "contact");
  for (const html of [extras, contact, previewHtml(withForms, "home")]) {
    assert.doesNotMatch(html, /<script/i, "no script element at all in the preview tree");
    assert.ok(html.includes("data-section-index="), "the page is drawn in editor mode");
  }
  assert.ok(extras.includes(BOOKING_PLACEHOLDER), "the coverage page's cal-booking section is a placeholder");
  assert.ok(!extras.includes('id="cal-booking-inline"'), "no Cal.com slot to inject a widget into");
  assert.ok(contact.includes(TURNSTILE_PLACEHOLDER), "the contact form's Turnstile is a placeholder");
});
