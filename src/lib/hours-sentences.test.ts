import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import compile from "icu-minify/compile";
import format from "icu-minify/format";
import { hoursSentences, type HoursSentence } from "@/lib/hours-sentences";
import el from "../messages/el.json";
import en from "../messages/en.json";

const FORMATTERS = {
  getDateTimeFormat: (...args: ConstructorParameters<typeof Intl.DateTimeFormat>) => new Intl.DateTimeFormat(...args),
  getNumberFormat: (...args: ConstructorParameters<typeof Intl.NumberFormat>) => new Intl.NumberFormat(...args),
  getPluralRules: (...args: ConstructorParameters<typeof Intl.PluralRules>) => new Intl.PluralRules(...args),
};

/** What the site build does with a message (`precompile` in next.config.ts): compile it, then format the compiled data. */
const builtSentence = (catalogue: typeof el, locale: string) => (key: HoursSentence, values: Record<string, string>) =>
  String(format(compile(catalogue.hours[key]), locale, values, { formatters: FORMATTERS }));

test("UXF3 drk deploy: in the built site a message with a placeholder is data, not text, so the hours list cannot be given `raw()`", () => {
  assert.notEqual(typeof compile(el.hours.opensOn), "string", "the precompiled «opensOn» is ready-to-format data");
});

test("UXF3 drk deploy: the «open now» sentences reach the hours list as text that keeps every placeholder, from precompiled messages too", () => {
  for (const [catalogue, locale] of [[el, "el"], [en, "en"]] as const) {
    const sentences = hoursSentences(builtSentence(catalogue, locale));
    for (const [key, text] of Object.entries(sentences)) {
      assert.equal(typeof text, "string", `${locale} ${key} is text`);
      assert.equal(text, catalogue.hours[key as HoursSentence], `${locale} ${key} keeps its words and placeholders`);
    }
  }
});

test("UXF3 drk deploy: no site or editor code reads a message with `raw()`, which returns data in the precompiled site build", () => {
  const offenders: string[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && /\bt\w*\.raw\(/.test(readFileSync(path, "utf8"))) offenders.push(path);
    }
  };
  walk(join(process.cwd(), "src"));
  assert.deepEqual(offenders, []);
});
