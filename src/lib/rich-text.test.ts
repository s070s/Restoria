import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RichText } from "@/components/shared/rich-text";
import { contrastRatio } from "@/lib/contrast";
import { walkFields } from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs/index";
import { blocksFromDom, richHtml, type RichDomNode } from "@/lib/rich-text-dom";
import { serviceTextHeadingId } from "@/lib/service-pages";
import { SERVICE_FAQ_FIELD, SERVICE_SECTIONS_FIELD } from "@/lib/service-form";
import {
  linkFromTyped,
  paragraphsKeepingPlain,
  parseInline,
  parseRichParagraph,
  parseRichText,
  plainParagraphText,
  richPlainText,
  serializeRichText,
  splitParagraphs,
  type RichBlock,
  type RichInline,
} from "@/lib/rich-text";
import el from "@/messages/el.json";

/** Plan 42 phase 1: the rich text subset — parser, writer, the editor's markup and the site's `RichText`. */

const text = (value: string): RichInline => ({ kind: "text", text: value });
const bold = (...children: RichInline[]): RichInline => ({ kind: "bold", children });
const italic = (...children: RichInline[]): RichInline => ({ kind: "italic", children });
const link = (href: string, ...children: RichInline[]): RichInline => ({ kind: "link", href, children });
const paragraph = (...inlines: RichInline[]): RichBlock => ({ kind: "paragraph", inlines });

// --- the parser -----------------------------------------------------------------------------------------------

test("parseInline: bold, italic and links, each alone and around each other", () => {
  assert.deepEqual(parseInline("a **b** c"), [text("a "), bold(text("b")), text(" c")]);
  assert.deepEqual(parseInline("a *b* c"), [text("a "), italic(text("b")), text(" c")]);
  assert.deepEqual(parseInline("see [the page](/about)."), [text("see "), link("/about", text("the page")), text(".")]);
  assert.deepEqual(parseInline("***x***"), [bold(italic(text("x")))]);
  assert.deepEqual(parseInline("*a **b** c*"), [italic(text("a "), bold(text("b")), text(" c"))]);
  assert.deepEqual(parseInline("[**Κλείστε** *τώρα*](https://example.gr/a?b=1)"), [
    link("https://example.gr/a?b=1", bold(text("Κλείστε")), text(" "), italic(text("τώρα"))),
  ]);
  assert.deepEqual(parseInline("[mail](mailto:a@b.gr) [call](tel:+302101234567) [top](#top)"), [
    link("mailto:a@b.gr", text("mail")),
    text(" "),
    link("tel:+302101234567", text("call")),
    text(" "),
    link("#top", text("top")),
  ]);
});

test("parseInline: a mark never nests inside itself and never spans a line", () => {
  assert.deepEqual(parseInline("**a **b** c**"), [bold(text("a **b")), text(" c**")]);
  assert.deepEqual(parseInline("[a [b](/x)](/y)"), [text("[a "), link("/x", text("b")), text("](/y)")]);
  assert.deepEqual(parseInline("[**[x](/a)**](/b)"), [text("["), bold(link("/a", text("x"))), text("](/b)")], "no link inside a link");
  assert.deepEqual(parseInline("**one\ntwo**"), [text("**one\ntwo**")]);
  assert.deepEqual(parseInline("*one\ntwo*"), [text("*one\ntwo*")]);
});

test("parseInline: unsafe links keep their words and lose the link", () => {
  assert.deepEqual(parseInline("[click](javascript:alert)"), [text("click")]);
  assert.deepEqual(parseInline("[x](data:text/html,hi) y"), [text("x"), text(" y")]);
  assert.deepEqual(parseInline("[x](//evil.example)"), [text("x")]);
  assert.deepEqual(parseInline("[x](javascript:alert(1))"), [text("[x](javascript:alert(1))")], "a target with a bracket is no link at all");
});

test("parseInline: backslash escapes keep a mark literal", () => {
  assert.deepEqual(parseInline("\\*not italic\\* and \\[not\\](/link) \\\\"), [text("*not italic* and [not](/link) \\")]);
});

test("plain texts read as one untouched text: stars, dashes, brackets and numbers that are not marks", () => {
  const plain = [
    "5 * 3 = 15",
    "Τιμή 50€* και 30€*",
    "Ισχύει *μόνο",
    "Η μέθοδος - χωρίς τομές",
    "2024. Μια χρονιά",
    "[σημείωση] στο τέλος",
    "[σημείωση] (βλ. παρακάτω)",
    "C:\\path\\file",
    "α**",
    "** κενό **",
    "Γραμμή ένα\nΓραμμή δύο",
    "1990 - 2000",
  ];
  for (const value of plain) {
    assert.deepEqual(parseRichParagraph(value), paragraph(text(value)), value);
  }
});

test("parseRichParagraph: lists, a numbered start, the one sub-heading level and escaped marks", () => {
  assert.deepEqual(parseRichParagraph("- ένα\n• **δύο**"), { kind: "bullets", items: [[text("ένα")], [bold(text("δύο"))]] });
  assert.deepEqual(parseRichParagraph("3. τρία\n4. τέσσερα"), { kind: "numbered", start: 3, items: [[text("τρία")], [text("τέσσερα")]] });
  assert.deepEqual(parseRichParagraph("### Τίτλος *εδώ*"), { kind: "subheading", inlines: [text("Τίτλος "), italic(text("εδώ"))] });
  assert.equal(parseRichParagraph("#### Όχι").kind, "paragraph", "only one level");
  assert.equal(parseRichParagraph("### Τίτλος\nκείμενο").kind, "paragraph", "a sub-heading is one line");
  assert.equal(parseRichParagraph("1. ένα\nκείμενο").kind, "paragraph");
  assert.deepEqual(parseRichParagraph("\\- όχι λίστα\n- δεύτερη"), paragraph(text("- όχι λίστα\n- δεύτερη")));
  assert.deepEqual(parseRichParagraph("\\### όχι τίτλος"), paragraph(text("### όχι τίτλος")));
  assert.deepEqual(parseRichParagraph("\\1. όχι αρίθμηση"), paragraph(text("1. όχι αρίθμηση")));
});

test("splitParagraphs and paragraphsKeepingPlain: a plain text stays whole, a formatted one splits", () => {
  assert.deepEqual(splitParagraphs("A\n\nB \r\n\r\n  \n\nC\nstill C"), ["A", "B", "C\nstill C"]);
  assert.deepEqual(paragraphsKeepingPlain("Α\n\nΒ"), ["Α\n\nΒ"]);
  assert.deepEqual(paragraphsKeepingPlain(""), [""]);
  assert.deepEqual(paragraphsKeepingPlain("Α\n\n- ένα\n- δύο"), ["Α", "- ένα\n- δύο"]);
});

test("richPlainText: a search snippet reads the words without the marks", () => {
  assert.equal(richPlainText("**Α** και [β](/x)"), "Α και β");
  assert.equal(richPlainText("• ένα\n• δύο"), "ένα δύο");
  assert.equal(richPlainText("Απλό κείμενο"), "Απλό κείμενο");
});

// --- the writer -------------------------------------------------------------------------------------------------

test("serializeRichText: blocks round-trip through the stored text", () => {
  const blocks: RichBlock[] = [
    { kind: "subheading", inlines: [text("Τι είναι")] },
    paragraph(text("Κείμενο με "), bold(text("έντονα")), text(", "), italic(text("πλάγια")), text(" και "), link("/contact", text("σύνδεσμο")), text(".")),
    { kind: "bullets", items: [[text("ένα")], [bold(text("δύο"))]] },
    { kind: "numbered", start: 1, items: [[text("πρώτο")], [link("https://example.gr", text("δεύτερο"))]] },
    paragraph(text("Γραμμή ένα\nΓραμμή δύο")),
  ];
  const stored = serializeRichText(blocks);
  assert.equal(
    stored,
    "### Τι είναι\n\nΚείμενο με **έντονα**, *πλάγια* και [σύνδεσμο](/contact).\n\n• ένα\n• **δύο**\n\n1. πρώτο\n2. [δεύτερο](https://example.gr)\n\nΓραμμή ένα\nΓραμμή δύο",
  );
  assert.deepEqual(parseRichText(stored), blocks);
});

test("serializeRichText: literal marks are escaped only when they would be read as marks", () => {
  assert.equal(serializeRichText([paragraph(text("5 * 3 και τιμή*"))]), "5 * 3 και τιμή*", "an old plain text stays byte for byte");
  const literal = [paragraph(text("*όχι πλάγια* και [όχι](/link)"))];
  const stored = serializeRichText(literal);
  assert.equal(stored, "\\*όχι πλάγια\\* και \\[όχι\\](/link)");
  assert.deepEqual(parseRichText(stored), literal);
  const dashes = [paragraph(text("- όχι λίστα\n- δεύτερη"))];
  assert.deepEqual(parseRichText(serializeRichText(dashes)), dashes, "a paragraph that looks like a list stays a paragraph");
  const heading = [paragraph(text("### όχι τίτλος"))];
  assert.deepEqual(parseRichText(serializeRichText(heading)), heading);
});

test("serializeRichText: spaces move outside the marks, empty blocks are left out, an italic inside a word is written plain", () => {
  assert.equal(serializeRichText([paragraph(text("α"), bold(text(" β ")), text("γ"))]), "α **β** γ");
  assert.equal(serializeRichText([paragraph(), { kind: "bullets", items: [[], [text("ένα")]] }, paragraph(text("  "))]), "• ένα");
  assert.equal(serializeRichText([paragraph(text("α"), italic(text("β")), text("γ"))]), "αβγ");
  assert.equal(serializeRichText([paragraph(bold(text("ένα\nδύο")))]), "**ένα**\n**δύο**", "a mark never spans a line");
  assert.equal(serializeRichText([paragraph(link("https://x.gr/a b(c)", text("x")))]), "[x](https://x.gr/a%20b%28c%29)");
});

test("serializeRichText: every old plain long text of the example round-trips byte for byte", () => {
  for (const value of longTexts()) {
    const blocks = parseRichText(value);
    assert.equal(serializeRichText(blocks), splitParagraphs(value).join("\n\n"), value.slice(0, 60));
  }
});

test("linkFromTyped: what the operator types becomes a safe link", () => {
  assert.equal(linkFromTyped("www.example.gr"), "https://www.example.gr");
  assert.equal(linkFromTyped("example.gr/page?x=1"), "https://example.gr/page?x=1");
  assert.equal(linkFromTyped("info@example.gr"), "mailto:info@example.gr");
  assert.equal(linkFromTyped("+30 210 123 4567"), "tel:+302101234567");
  assert.equal(linkFromTyped("/contact"), "/contact");
  assert.equal(linkFromTyped("https://example.gr"), "https://example.gr");
  assert.equal(linkFromTyped("javascript:alert(1)"), undefined);
  assert.equal(linkFromTyped("//evil.example"), undefined);
  assert.equal(linkFromTyped("κάτι"), undefined);
  assert.equal(linkFromTyped("  "), undefined);
});

// --- the «Πληροφορία» note (RS-UI-C02) ---------------------------------------------------------------------

test("a paragraph starting with «!> » is a note, with its links and line breaks", () => {
  assert.deepEqual(parseRichParagraph("!> Φέρτε τις εξετάσεις σας"), { kind: "note", inlines: [{ kind: "text", text: "Φέρτε τις εξετάσεις σας" }] });
  const note = parseRichParagraph("!> Φέρτε [εδώ](/contact)\nδεύτερη γραμμή");
  assert.equal(note.kind, "note");
  assert.ok(note.kind === "note" && note.inlines.some((inline) => inline.kind === "link"));
  assert.ok(JSON.stringify(note).includes("\\nδεύτερη γραμμή"));
});

test("an escaped, unspaced or mid-line «!>» stays a paragraph", () => {
  assert.deepEqual(parseRichParagraph("\\!> x"), { kind: "paragraph", inlines: [{ kind: "text", text: "!> x" }] });
  assert.equal(parseRichParagraph("!>x").kind, "paragraph");
  assert.equal(parseRichParagraph("a !> b").kind, "paragraph");
});

test("a note is written back as it was stored, reads as plain words, and a text that looks like one is escaped", () => {
  const stored = "Πρώτη.\n\n!> Φέρτε **τις** εξετάσεις\nκαι τη λίστα\n\nΤέλος.";
  assert.equal(serializeRichText(parseRichText(stored)), stored);
  assert.equal(richPlainText("!> **Φέρτε** τις εξετάσεις"), "Φέρτε τις εξετάσεις");
  assert.equal(plainParagraphText(parseRichParagraph("!> x")), null);
  assert.equal(serializeRichText([{ kind: "paragraph", inlines: [{ kind: "text", text: "!> x" }] }]), "\\!> x");
});

test("a note is drawn with the accent edge and a prefix only screen readers hear, in the page's language", () => {
  const draw = (locale: "el" | "en") => {
    const messages = JSON.parse(readFileSync(join(process.cwd(), "src/messages", `${locale}.json`), "utf8"));
    const intl = { locale, messages, timeZone: "Europe/Athens" } as unknown as ComponentProps<typeof NextIntlClientProvider>;
    const note = createElement(RichText, { paragraphs: ["!> Φέρτε τις εξετάσεις σας"], subheadingAs: "h3" });
    return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, note));
  };
  const box = '<div class="rounded-e-lg border-s-4 border-gold bg-surface px-4 py-3 text-foreground"><p><span class="sr-only">';
  assert.equal(draw("el"), `${box}Πληροφορία: </span>Φέρτε τις εξετάσεις σας</p></div>`);
  assert.equal(draw("en"), `${box}Information: </span>Φέρτε τις εξετάσεις σας</p></div>`);
});

test("the note's text keeps 4.5:1 on its box in the doctor example, light and dark", () => {
  const { tokens } = JSON.parse(readFileSync(join(process.cwd(), "content/examples/doctor.content.json"), "utf8")).theme;
  for (const mode of ["light", "dark"] as const) {
    assert.ok(contrastRatio(tokens["--foreground"][mode], tokens["--surface"][mode]) >= 4.5, mode);
  }
});

test("the toolbar's last button is «Πληροφορία», pressed inside a note (RS-UI-C02)", () => {
  const source = readFileSync(join(process.cwd(), "src/app/admin/rich-text-field.tsx"), "utf8").replace(/\r/g, "");
  assert.ok(source.includes('{ command: "subheading", label: "Υπότιτλος" },\n  { command: "note", label: "Πληροφορία" },\n];'));
  assert.ok(source.includes('note: aroundCaret(editable, "blockquote") !== null'));
  assert.ok(source.includes('document.execCommand("formatBlock", false, formats.note ? "p" : "blockquote")'));
});

test("sub-headings get stable ids only when asked, and nothing else changes (RS-UI-C15)", () => {
  const draw = (props: { subheadingId?: (ordinal: number) => string }) =>
    renderToStaticMarkup(createElement(RichText, { paragraphs: ["### Α", "x", "### Β"], subheadingAs: "h2", ...props }));
  const plain = draw({});
  const anchored = draw({ subheadingId: serviceTextHeadingId });
  assert.ok(!plain.includes(" id="));
  assert.match(anchored, /<h2 id="service-text-1" [^>]*>Α<[/]h2><p>x<[/]p><h2 id="service-text-2" [^>]*>Β<[/]h2>/);
  assert.equal(anchored.replace(/ id="service-text-[0-9]"/g, ""), plain);
});

// --- the editor's markup ------------------------------------------------------------------------------------------

/** A tiny element for `blocksFromDom` (it reads only these fields). */
function element(name: string, attributes: Record<string, string>, ...children: (RichDomNode | string)[]): RichDomNode {
  return {
    nodeType: 1,
    nodeName: name.toUpperCase(),
    nodeValue: null,
    childNodes: children.map((child) => (typeof child === "string" ? textNode(child) : child)),
    getAttribute: (key) => attributes[key] ?? null,
  };
}

function textNode(value: string): RichDomNode {
  return { nodeType: 3, nodeName: "#text", nodeValue: value, childNodes: [] };
}

test("blocksFromDom: the field's own markup reads back as the blocks it was drawn from", () => {
  const blocks = parseRichText("### Τίτλος\n\nΚείμενο **έντονο** *πλάγιο* [σύνδεσμος](/a)\nδεύτερη γραμμή\n\n• ένα\n• δύο\n\n2. β\n3. γ");
  const root = element(
    "div",
    {},
    element("h3", {}, "Τίτλος"),
    element("p", {}, "Κείμενο ", element("strong", {}, "έντονο"), " ", element("em", {}, "πλάγιο"), " ", element("a", { href: "/a" }, "σύνδεσμος"), element("br", {}), "δεύτερη γραμμή"),
    element("ul", {}, element("li", {}, "ένα"), element("li", {}, "δύο")),
    element("ol", { start: "2" }, element("li", {}, "β"), element("li", {}, "γ")),
  );
  assert.deepEqual(blocksFromDom(root), blocks);
});

test("richHtml and blocksFromDom: a note is a <blockquote> both ways (RS-UI-C02)", () => {
  const inlines = [text("Φέρτε <τις> "), link("/contact", text("εδώ"))];
  assert.equal(richHtml([{ kind: "note", inlines }]), '<blockquote>Φέρτε &lt;τις&gt; <a href="/contact">εδώ</a></blockquote>');
  const root = element("div", {}, element("blockquote", {}, "Φέρτε ", element("a", { href: "/contact" }, "εδώ")));
  assert.deepEqual(blocksFromDom(root), [{ kind: "note", inlines: [text("Φέρτε "), link("/contact", text("εδώ"))] }]);
  const pasted = element("div", {}, element("blockquote", {}, "Πριν", element("ul", {}, element("li", {}, "ένα"))));
  const [note, ...rest] = blocksFromDom(pasted);
  assert.equal(note.kind, "note");
  assert.equal(rest.length, 0);
  assert.equal(richPlainText(serializeRichText([note])), "Πριν ένα");
});

test("blocksFromDom: a pasted page keeps only the subset — styles, unsafe links, scripts and nested lists", () => {
  // Google Docs wraps a paste in <b style="font-weight:normal"> and marks bold with a span's style.
  const pasted = element(
    "body",
    {},
    element("style", {}, "p { color: red }"),
    element(
      "b",
      { style: "font-weight:normal", id: "docs-internal-guid-1" },
      element("p", { style: "margin:0" }, element("span", { style: "font-weight:700" }, "Έντονο"), element("span", { style: "font-style:italic" }, " πλάγιο")),
      "\n  ",
      element("p", {}, element("a", { href: "javascript:alert(1)" }, "κακός"), " ", element("a", { href: "https://ok.gr" }, "καλός")),
      element("h1", {}, element("strong", {}, "Μεγάλος τίτλος")),
      element("ul", {}, element("li", {}, element("p", {}, "ένα"), element("ul", {}, element("li", {}, "μέσα"))), element("li", {}, "δύο")),
      element("script", {}, "alert(1)"),
      element("img", { src: "x.png" }),
    ),
  );
  assert.deepEqual(blocksFromDom(pasted), [
    paragraph(bold(text("Έντονο")), italic(text(" πλάγιο"))),
    paragraph(text("κακός "), link("https://ok.gr", text("καλός"))),
    { kind: "subheading", inlines: [bold(text("Μεγάλος τίτλος"))] },
    { kind: "bullets", items: [[text("ένα")], [text("μέσα")], [text("δύο")]] },
  ]);
});

test("blocksFromDom: a Word paste keeps its bold and italic beside mso-bidi-*:normal (AUD-03-c-005)", () => {
  const pasted = element(
    "body",
    {},
    element("p", {}, element("b", { style: "mso-bidi-font-weight:normal" }, "Έντονο"), element("i", { style: "mso-bidi-font-style:normal" }, " πλάγιο")),
    element("p", {}, element("b", { style: "font-weight:normal" }, "απλό")),
    element("p", {}, element("span", { style: "color:red; font-weight:700" }, "έντονο")),
  );
  assert.deepEqual(blocksFromDom(pasted), [
    paragraph(bold(text("Έντονο")), italic(text(" πλάγιο"))),
    paragraph(text("απλό")),
    paragraph(bold(text("έντονο"))),
  ]);
});

test("blocksFromDom: an empty field, stray line breaks and browser no-break spaces", () => {
  assert.deepEqual(blocksFromDom(element("div", {}, element("p", {}, element("br", {})))), []);
  assert.deepEqual(blocksFromDom(element("div", {}, "χωρίς\u00a0 παράγραφο", element("div", {}, "δεύτερη"), element("p", {}, "τρίτη", element("br", {})))), [
    paragraph(text("χωρίς παράγραφο")),
    paragraph(text("δεύτερη")),
    paragraph(text("τρίτη")),
  ]);
});

test("richHtml: every text and address is escaped; an empty text is one empty paragraph", () => {
  assert.equal(richHtml([]), "<p><br></p>");
  assert.equal(
    richHtml([paragraph(text('<script>"x" & \'y\'</script>\nνέα'), link('/a"b', text("x")), link("javascript:alert(1)", text("κακός")))]),
    "<p>&lt;script&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/script&gt;<br>νέα<a href=\"/a&quot;b\">x</a>κακός</p>",
  );
  assert.equal(
    richHtml(parseRichText("### Τ\n\n• **α**\n\n5. *β*")),
    '<h3>Τ</h3><ul><li><strong>α</strong></li></ul><ol start="5"><li><em>β</em></li></ol>',
  );
});

// --- the site's RichText --------------------------------------------------------------------------------------------

function render(node: ReactNode): string {
  // NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

function renderRich(paragraphs: string[], paragraphClassName?: string): string {
  return render(createElement(RichText, { paragraphs, paragraphClassName, subheadingAs: "h3" }));
}

test("RichText: React elements for every block and mark; external links open safely in a new tab", () => {
  const html = renderRich(
    ["### Οφέλη", "Δείτε **εδώ**, *εκεί*, [επικοινωνία](/contact) και [άλλο site](https://example.gr).", "• ένα\n• δύο", "1. α\n2. β", "[κακό](javascript:alert)"],
    "body",
  );
  assert.equal(
    html,
    '<h3 class="font-display text-xl text-foreground md:text-2xl">Οφέλη</h3>' +
      '<p class="body">Δείτε <strong class="font-semibold">εδώ</strong>, <em>εκεί</em>, ' +
      '<a class="text-gold underline underline-offset-4 transition-colors hover:text-foreground" href="/el/contact">επικοινωνία</a> και ' +
      '<a href="https://example.gr" target="_blank" rel="noopener noreferrer" class="text-gold underline underline-offset-4 transition-colors hover:text-foreground">άλλο site<span class="sr-only"> (ανοίγει σε νέα καρτέλα)</span></a>.</p>' +
      '<ul class="list-disc space-y-2 ps-6 marker:text-gold"><li>ένα</li><li>δύο</li></ul>' +
      '<ol class="list-decimal space-y-2 ps-6 marker:text-gold"><li>α</li><li>β</li></ol>' +
      '<p class="body">κακό</p>',
  );
});

test("RichText: a numbered list that starts later says so; a list and a sub-heading take the place's classes", () => {
  const html = render(
    createElement(RichText, { paragraphs: ["4. δ", "### Τ"], listClassName: "mt-6", subheadingClassName: "pt-2", subheadingAs: "h4" }),
  );
  assert.equal(
    html,
    '<ol start="4" class="list-decimal space-y-2 ps-6 marker:text-gold mt-6"><li>δ</li></ol><h4 class="font-display text-xl text-foreground md:text-2xl pt-2">Τ</h4>',
  );
});

// --- which fields get the rich text field --------------------------------------------------------------------------

test("the rich text field is offered exactly where the site draws the text with RichText", () => {
  const rich = Object.entries(FIELD_SPECS).flatMap(([type, spec]) =>
    walkFields(spec.fields).flatMap(({ field, path }) => (field.kind === "text" && field.localized && field.rich ? [`${type}.${path}`] : [])),
  );
  assert.deepEqual(rich.sort(), ["about-doctor.body", "audiobook.body", "faq.items.a", "intro-video.intro", "legal.sections.p", "prose.body"]);
  const serviceRich = [...SERVICE_SECTIONS_FIELD.fields, ...SERVICE_FAQ_FIELD.fields].filter((field) => field.kind === "text" && field.localized && field.rich);
  assert.deepEqual(serviceRich.map((field) => field.name), ["text", "a"]);
  for (const [file, pattern] of [
    ["src/app/admin/practice-forms.tsx", /path="practice\.services\.body\.el"[^>]*?\brich\b/],
    ["src/app/admin/animations-behaviors.tsx", /path="elements\.props\.text"[^>]*?\brich\b/],
  ] as const) {
    assert.match(readFileSync(join(process.cwd(), file), "utf8"), pattern, file);
  }
});

// --- old texts render byte for byte ----------------------------------------------------------------------------------

const ROOT = process.cwd();
const DOCUMENTS = [
  join(ROOT, "content", "examples", "doctor.content.json"),
  join(ROOT, "src", "lib", "test-fixtures", "golden", "coverage.content.json"),
];

/** Every string of the example and the golden documents that holds a line break or reads as prose. */
function longTexts(): string[] {
  const found: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") {
      if (value.includes(" ")) found.push(value);
      return;
    }
    if (value && typeof value === "object") for (const child of Object.values(value)) walk(child);
  };
  for (const path of DOCUMENTS) walk(JSON.parse(readFileSync(path, "utf8")));
  return found;
}

/** What each place drew before plan 42: a `<p>` per paragraph, or plan 41's bullet list on a service page. */
function legacyMarkup(paragraphs: readonly string[]): string {
  const blocks = paragraphs.map((paragraphText, index) => {
    const lines = paragraphText.split("\n").filter((line) => line.trim() !== "");
    const isBullets = lines.length > 0 && lines.every((line) => /^\s*[•-]\s+/.test(line));
    if (!isBullets) return createElement("p", { key: index, className: "body" }, paragraphText);
    const items = lines.map((line, itemIndex) => createElement("li", { key: itemIndex }, line.replace(/^\s*[•-]\s+/, "").trim()));
    return createElement("ul", { key: index, className: "list-disc space-y-2 ps-6 marker:text-gold" }, items);
  });
  return render(blocks);
}

test("every long text of the example and the golden documents renders byte for byte as before", () => {
  const texts = longTexts();
  assert.ok(texts.length > 200, `only ${texts.length} texts found`);
  for (const value of texts) {
    const paragraphs = splitParagraphs(value);
    assert.equal(renderRich(paragraphs, "body"), legacyMarkup(paragraphs), value.slice(0, 60));
    assert.deepEqual(paragraphsKeepingPlain(value), [value], `a whole text stays one paragraph: ${value.slice(0, 60)}`);
  }
});
