import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FormErrorSummary } from "@/components/shared/form-error-summary";

/** RS-UI-C07: the contact form's list of errors. */

const draw = (items: { fieldId: string; text: string }[]) => renderToStaticMarkup(createElement(FormErrorSummary, { title: "Ελέγξτε τα παρακάτω", items }));

test("a focusable box with a heading and one link per field in error, and no alert", () => {
  const markup = draw([{ fieldId: "x-name", text: "Γράψτε το ονοματεπώνυμό σας" }]);
  const box = markup.match(/^<div tabindex="-1" aria-labelledby="([^"]+)" class="[^"]*">/i);
  assert.ok(box, markup);
  assert.ok(markup.includes(`<h3 id="${box[1]}" class="text-base font-medium text-foreground">Ελέγξτε τα παρακάτω</h3>`));
  assert.match(markup, /<ul class="[^"]*"><li><a href="#x-name" class="[^"]*">Γράψτε το ονοματεπώνυμό σας<\/a><\/li><\/ul>/);
  assert.ok(!markup.includes('role="alert"'));
});

test("with nothing wrong it draws nothing", () => {
  assert.equal(draw([]), "");
});

test("the title is an h3 unless the form's section opens with the h1: then it is an h2", () => {
  const items = [{ fieldId: "x-name", text: "Γράψτε το ονοματεπώνυμό σας" }];
  const withHeading = (heading: "h2" | "h3") => renderToStaticMarkup(createElement(FormErrorSummary, { title: "Ελέγξτε", items, heading }));
  assert.match(withHeading("h2"), /<h2 id="[^"]+" class="[^"]*">Ελέγξτε<\/h2>/);
  assert.match(withHeading("h3"), /<h3 id="[^"]+" class="[^"]*">Ελέγξτε<\/h3>/);
  assert.match(draw(items), /<h3 /, "no level given: h3 as before");
});
