import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  QUOTE_DATE_LINE_CLASS,
  QUOTE_REVIEW_CAPTION_CLASS,
  QUOTE_REVIEWER_CLASS,
  QUOTE_TESTIMONIAL_AUTHOR_CLASS,
  REVIEWS_AVERAGE_CLASS,
} from "@/lib/parts/recipes";

/**
 * RS-AUDIT-CONTRAST (Owner OK 2026-11-18): the teal review accents (the rating, the reviewer's initials and name, the «Περισσότερα» button
 * and a plain testimonial's author) are drawn at normal weight 400 instead of the thin body weight 300; the 7:1 house rule is for Light text only.
 * Nothing else changes weight: the grey date and platform line keeps the inherited weight.
 */
const hasClass = (classes: string, name: string) => classes.split(/\s+/).includes(name);
const WEIGHT_CLASS = /(^|\s)font-(thin|extralight|light|normal|medium|semibold|bold)(\s|$)/;

test("the review rating, the reviewer's initials and a testimonial's author are normal weight, in the same teal", () => {
  for (const classes of [REVIEWS_AVERAGE_CLASS, QUOTE_REVIEWER_CLASS, QUOTE_TESTIMONIAL_AUTHOR_CLASS]) {
    assert.ok(hasClass(classes, "font-normal"), classes);
    assert.ok(!/(^|\s)font-(thin|extralight|light|medium|semibold|bold)(\s|$)/.test(classes), `${classes}: one weight class only`);
  }
  for (const classes of [REVIEWS_AVERAGE_CLASS, QUOTE_TESTIMONIAL_AUTHOR_CLASS, QUOTE_REVIEW_CAPTION_CLASS]) {
    assert.ok(hasClass(classes, "text-gold"), classes);
  }
});

test("the caption block and the grey date line carry no weight class, so the date and platform keep the inherited weight", () => {
  for (const classes of [QUOTE_REVIEW_CAPTION_CLASS, QUOTE_DATE_LINE_CLASS]) {
    assert.ok(!WEIGHT_CLASS.test(classes), classes);
  }
});

test("the «Περισσότερα» button of a long review is normal weight, in the same teal", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/home/quote-text.tsx"), "utf8");
  const buttonClass = /<button[\s\S]*?className="([^"]*)"/.exec(source)?.[1] ?? "";
  assert.ok(hasClass(buttonClass, "font-normal"), buttonClass);
  assert.ok(hasClass(buttonClass, "text-gold"), buttonClass);
});
