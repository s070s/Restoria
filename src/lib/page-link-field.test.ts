import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { PageLinkOptionsContext } from "@/app/admin/editor-context";
import { PageLinkField } from "@/app/admin/field-kit-lists";
import { LinkTargetField } from "@/app/admin/link-target-field";
import { SpecEditor } from "@/app/admin/spec-editor";
import { FIELD_SPECS } from "@/lib/field-specs";
import { pageLinkOptions, type PageLinkOption } from "@/lib/freeform-values";
import { DOCTOR_EXAMPLE, editorHtml, loadContent, widgetAt } from "@/lib/test-fixtures/spec-harness";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

/**
 * The intro video's «Διεύθυνση κουμπιού» is a page picker with «Εξωτερικός σύνδεσμος», like the freeform buttons
 * (plan 40): the spec flags the field `pageLink`, the spec editor draws `PageLinkField`, the frame provides the
 * pages. What is stored is what it always was: a path (`/about`) or a full address.
 */

const PATH = "sections.intro-video.linkHref";
const DOCTOR = loadContent(DOCTOR_EXAMPLE);
/** The example with its gallery page switched off: a disabled page is a 404, so it is no choice. */
const options: readonly PageLinkOption[] = pageLinkOptions(DOCTOR.pages.map((page) => (page.slug === "gallery" ? { ...page, enabled: false } : page)));

/** The field as the editor draws it: the picker's markup, with the frame's page list. */
const field = (value: string, pages: readonly PageLinkOption[] = options) =>
  editorHtml(createElement(PageLinkOptionsContext, { value: pages }, createElement(PageLinkField, { path: PATH, value, onChange: () => {} })));
const optionTexts = (html: string) => [...html.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((match) => [match[1], match[2]]);
const selectedValue = (html: string) => html.match(/<option value="([^"]*)" selected=""/)?.[1];

test("the spec marks the button address of the intro video and the doctor's bio as a link: a page picker, nothing else about the field changed", () => {
  for (const type of ["intro-video", "about-doctor"] as const) {
    const linkHref = FIELD_SPECS[type].fields.find((spec) => spec.name === "linkHref");
    assert.ok(linkHref && linkHref.kind === "text" && !linkHref.localized, type);
    assert.equal(linkHref.pageLink, true, type);
    assert.equal(linkHref.label, "Διεύθυνση κουμπιού", "the name stays: two words, and the guide, tests and English use it");
    assert.match(linkHref.description ?? "", /«Εξωτερικός σύνδεσμος»/);
  }
  // Only those fields are pickers.
  const pickers = Object.entries(FIELD_SPECS).flatMap(([type, spec]) => spec.fields.filter((spec) => spec.kind === "text" && !spec.localized && spec.pageLink).map((spec) => `${type}.${spec.name}`));
  // The concerns card's button address is the same picker (RS-UI-S01).
  // The text's «Τίτλος αριστερά» button (RS-UI-V10).
  // And the insurance strip's button (RS-UI-S03), the gallery mosaic's (RS-UI-S19) and the numbered steps' two buttons (RS-UI-S05).
  assert.deepEqual(pickers, ["about-doctor.linkHref", "intro-video.linkHref", "insurance.linkHref", "photo-gallery.linkHref", "prose.linkHref", "steps.primaryHref", "steps.secondaryHref", "concerns.cardButtonHref"]);
});

test("the spec editor draws it with the page picker, under the same path as before", () => {
  const spec = FIELD_SPECS["intro-video"];
  const tree = SpecEditor({ spec, props: { linkHref: "/about" }, onChange: () => {} });
  const widget = widgetAt(tree, PATH);
  assert.ok(widget, "the widget keeps its path, so the section-editors parity and «Μετάβαση» still find it");
  assert.equal(widget.type, PageLinkField);
  assert.equal(widget.props.value, "/about");
});

test("the dropdown lists «— καμία —», the enabled pages by name, and «Εξωτερικός σύνδεσμος» last", () => {
  const html = field("");
  assert.match(html, /Διεύθυνση κουμπιού/, "under the field's own label");
  const listed = optionTexts(html);
  assert.deepEqual(listed[0], ["", "— καμία —"]);
  assert.deepEqual(listed[listed.length - 1], ["external", "Εξωτερικός σύνδεσμος"]);
  const pages = listed.slice(1, -1);
  assert.deepEqual(pages.map(([, label]) => label), options.map((option) => option.label));
  assert.ok(pages.some(([value, label]) => value === "/about" && label === "Ο ιατρός"));
  assert.ok(pages.some(([value]) => value === "/"), "the home page is the site's root");
  assert.ok(!pages.some(([value]) => value === "/gallery"), "a disabled page is no choice");
  assert.equal(selectedValue(html), "", "nothing stored: «— καμία —»");
  assert.doesNotMatch(html, /<input/, "no address field until «Εξωτερικός σύνδεσμος» is chosen");
});

test("a stored page opens on that page; a typed address or a page that is no choice opens on «Εξωτερικός σύνδεσμος», showing it", () => {
  const onPage = field("/about");
  assert.equal(selectedValue(onPage), "/about");
  assert.doesNotMatch(onPage, /<input/);

  const typed = field("https://example.gr/viografiko");
  assert.equal(selectedValue(typed), "external");
  assert.match(typed, /<input[^>]*value="https:\/\/example\.gr\/viografiko"/, "the address is shown for editing");
  assert.match(typed, />Διεύθυνση</, "under the same label the freeform buttons give a typed address");

  const gone = field("/gallery");
  assert.equal(selectedValue(gone), "external", "what is stored is what is shown: the switched-off page's path");
  assert.match(gone, /<input[^>]*value="\/gallery"/);

  // No page list at all (a frame that gave none): still the two ways out, and a stored value is kept in view.
  assert.deepEqual(optionTexts(field("", [])).map(([value]) => value), ["", "external"]);
  assert.match(field("tel:+302101234567", []), /<input[^>]*value="tel:\+302101234567"/);
});

test("a typed address is warned about when the site would drop it, like every link field", () => {
  assert.match(field("javascript:alert(1)"), /δεν θα χρησιμοποιηθεί στον ιστότοπο/);
  assert.doesNotMatch(field("https://example.gr"), /δεν θα χρησιμοποιηθεί/);
});

test("the freeform buttons keep their own picker label, «Προορισμός»", () => {
  const html = editorHtml(createElement(LinkTargetField, { href: "", pages: options, onChange: () => {} }));
  assert.match(html, /Προορισμός/);
  assert.doesNotMatch(html, /Διεύθυνση κουμπιού/);
});

test("the editor frame provides the pages to every tab, from the document", () => {
  const shell = editorShellSource();
  assert.match(shell, /const pageLinks = useMemo\(\(\) => pageLinkOptions\(content\.pages\), \[content\.pages\]\);/);
  assert.match(shell, /<PageLinkOptionsContext value=\{pageLinks\}>/);
  assert.match(shell, /<\/PageLinkOptionsContext>/);
});
