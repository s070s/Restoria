import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { AbstractIntlMessages } from "next-intl";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { useFormErrorTexts } from "@/components/parts/form-error-texts";
import { registry } from "@/components/sections";
import { createReaders } from "@/lib/readers";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";
import { CLIENT_NAMESPACES, clientMessages } from "./message-namespaces";

/**
 * The browser gets only the message namespaces client components read (`message-namespaces.ts`, plan 36 WP5).
 * A client component reading a namespace the layout does not send would show its raw key to a visitor, and no
 * build, golden or route audit notices (the text is rendered in the browser), so this scans the code instead.
 */
const SOURCE_ROOT = path.resolve("src");
const SENT = new Set<string>(CLIENT_NAMESPACES);
const IMPORT_PATTERN = /^\s*(?:import|export)\s+(?!type\s)[^;]*?from\s+["']([^"']+)["']/gm;
const TRANSLATIONS_PATTERN = /useTranslations\(\s*([^)]*?)\s*\)/g;

const load = (locale: string) =>
  JSON.parse(fs.readFileSync(path.resolve("src/messages", `${locale}.json`), "utf8")) as AbstractIntlMessages;

/** Every source file under `dir`, recursively, except tests. */
function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (/\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")) files.push(full);
  }
  return files;
}

/** The project file an import specifier points at, or null for a package. */
function resolveImport(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = path.join(SOURCE_ROOT, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(fromFile), specifier);
  else return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")];
  return candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ?? null;
}

/** Public client code: every `"use client"` file outside the editor and the control plane, plus what it imports. */
function publicClientFiles(): string[] {
  const isEditorOnly = (file: string) => file.includes(`${path.sep}admin${path.sep}`) || file.includes("(control-plane)");
  const entries = sourceFiles(SOURCE_ROOT).filter(
    (file) => !isEditorOnly(file) && /^\s*["']use client["']/.test(fs.readFileSync(file, "utf8")),
  );
  const seen = new Set<string>();
  const pending = [...entries];
  while (pending.length > 0) {
    const file = pending.pop()!;
    if (seen.has(file) || isEditorOnly(file)) continue;
    seen.add(file);
    for (const match of fs.readFileSync(file, "utf8").matchAll(IMPORT_PATTERN)) {
      const resolved = resolveImport(file, match[1]);
      if (resolved) pending.push(resolved);
    }
  }
  return [...seen];
}

test("every namespace public client code translates with is sent to the browser", () => {
  const problems: string[] = [];
  for (const file of publicClientFiles()) {
    for (const match of fs.readFileSync(file, "utf8").matchAll(TRANSLATIONS_PATTERN)) {
      const where = path.relative(SOURCE_ROOT, file);
      const literal = /^"([^"]+)"$/.exec(match[1]);
      if (!literal) {
        problems.push(`${where}: useTranslations(${match[1]}) — use a literal namespace so this check can read it`);
        continue;
      }
      const namespace = literal[1].split(".")[0];
      if (!SENT.has(namespace)) problems.push(`${where}: "${namespace}" is not in CLIENT_NAMESPACES`);
    }
  }
  assert.deepEqual(problems, []);
});

test("every sent namespace exists in both catalogues", () => {
  for (const locale of ["el", "en"]) {
    const messages = load(locale);
    for (const namespace of SENT) assert.ok(namespace in messages, `${locale}.json has no "${namespace}"`);
  }
});

test("the browser gets exactly the client namespaces, as the catalogue holds them", () => {
  for (const locale of ["el", "en"]) {
    const messages = load(locale);
    const sent = clientMessages(messages);
    assert.deepEqual(Object.keys(sent).sort(), [...CLIENT_NAMESPACES].sort());
    for (const namespace of CLIENT_NAMESPACES) assert.deepEqual(sent[namespace], messages[namespace]);
    assert.ok(!("meta" in sent) && !("notFound" in sent), "server-only namespaces stay on the server");
  }
});

test("the catalogue passed in is never changed", () => {
  const messages = load("el");
  const before = JSON.stringify(messages);
  clientMessages(messages);
  assert.equal(JSON.stringify(messages), before);
});

/** The `forms` messages the browser carried before ENGINE-04 (cdd4f553): the four refusal texts moved to `formErrors`. */
const FORMS_KEYS_AT_BASE = ["deliveryDisabled", "success", "error", "uploadTooLarge", "submit", "selectOption", "invalid", "tooLong", "noScript"];
// `purposeNotice`: the line a form without a required consent box shows before the privacy link (AUD-16-b-003).
const REFUSAL_KEYS = ["unsupportedFile", "turnstileFailed", "rateLimited", "validationFailed", "turnstileSlow", "sending", "requiredMarker", "contactPhone", "contactEmail",
  "purposeNotice", "summaryTitle", "fixName", "fixEmail", "fixEmailFormat", "fixPhone", "fixMessage", "fixChoice", "fixDate", "fixFile", "fixConsent", "fixField"];

test("a site without forms ships the browser catalogue it shipped before the form refusal texts: the same `forms` keys, no `formErrors` (ENGINE-04)", () => {
  for (const locale of ["el", "en"]) {
    const messages = load(locale);
    const sent = clientMessages(messages);
    assert.deepEqual(Object.keys(sent.forms as object), FORMS_KEYS_AT_BASE, `${locale}: the forms keys`);
    assert.ok(!("formErrors" in sent), `${locale}: formErrors is not a client namespace`);
    assert.ok(!(CLIENT_NAMESPACES as readonly string[]).includes("formErrors"));
    assert.deepEqual(Object.keys(messages.formErrors as object), REFUSAL_KEYS, `${locale}: the refusal texts live in formErrors`);
    // Byte for byte what the catalogue without `formErrors` sends.
    const withoutRefusals = { ...messages };
    delete withoutRefusals.formErrors;
    assert.equal(JSON.stringify(sent), JSON.stringify(clientMessages(withoutRefusals)), `${locale}: the browser catalogue`);
  }
});

test("a page without a form renders none of the refusal texts; the server hook the form's parent calls reads exactly `formErrors` (ENGINE-04)", () => {
  const messages = load("el");
  const readers = createReaders(loadContent(DOCTOR_EXAMPLE), { assertSample: false });
  const refusals = Object.values(messages.formErrors as Record<string, string>);
  const draw = (node: ReactNode) =>
    renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "el", messages, timeZone: "Europe/Athens" } as never, node));

  const prose = draw(registry.prose({ props: { body: "Καλημέρα" }, locale: "el", as: "h2", readers }));
  for (const text of refusals) assert.ok(!prose.includes(text), `a prose page does not carry «${text}»`);

  let seen: Record<string, string> | undefined;
  const Probe = () => {
    seen = useFormErrorTexts();
    return null;
  };
  draw(createElement(Probe));
  assert.deepEqual(seen, messages.formErrors, "the server hook reads exactly the formErrors namespace");
});

/** The `consent` keys the browser carried before ENGINE2-14 (plus UXF-37's `mapOpen`, the map link's words, and AUD-15-c-001's three booking-card texts): the video file's name and its captions' label live in `mediaLabels`. */
const CONSENT_KEYS_AT_BASE = ["mapLabel", "mapDescription", "mapButton", "mapOpen", "videoLabel", "videoDescription", "videoButton", "bookingLabel", "bookingDescription", "bookingButton", "newsletterNotice", "privacyLink"];

test("the browser catalogue keeps exactly the `consent` keys it had; the video file's texts stay on the server in `mediaLabels` (ENGINE2-14)", () => {
  for (const locale of ["el", "en"]) {
    const messages = load(locale);
    const sent = clientMessages(messages);
    assert.deepEqual(Object.keys(sent.consent as object), CONSENT_KEYS_AT_BASE, `${locale}: the consent keys`);
    assert.ok(!("mediaLabels" in sent), `${locale}: mediaLabels is not a client namespace`);
    assert.ok(!JSON.stringify(sent).includes("videoFileLabel"), `${locale}: no media label reaches the browser`);
    assert.deepEqual(Object.keys(messages.mediaLabels as object), ["videoFileLabel", "captionsLabel"], `${locale}: the texts live in mediaLabels`);
  }
});
