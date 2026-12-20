import assert from "node:assert/strict";
import { test } from "node:test";
import { QuickstartRefusal } from "./quickstart-types";
import { decodeEntities, escapeXml, parseXmlSafe, textOf } from "./quickstart-xml-safe";

/**
 * The XML door of the quick-start file (plan §4.3): DOCTYPE/ENTITY refused before parsing, depth capped, entities
 * decoded by our own five-entity decoder, malformed text refused, the deadline honoured.
 */

const FAR = Date.now() + 60_000;
const context = { format: "docx" as const, deadline: FAR };

function refusalCode(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal, `expected a QuickstartRefusal, got ${String(error)}`);
    return error.problems[0].code;
  }
  assert.fail("expected a refusal");
}

test("parses elements, attributes, text and CDATA", () => {
  const nodes = parseXmlSafe('<?xml version="1.0"?><a x="1&amp;2"><b> Θεοδώρα &amp; &#x3b1; &#945; </b><![CDATA[<raw>]]><c/></a>', context);
  const root = nodes[0];
  assert.equal(root.kind, "element");
  if (root.kind !== "element") return;
  assert.equal(root.attributes.x, "1&2");
  assert.equal(textOf(root), " Θεοδώρα & α α <raw>");
});

test("refuses a DOCTYPE and an ENTITY before parsing (billion laughs, XXE)", () => {
  const laughs = '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;">]><lolz>&lol2;</lolz>';
  assert.equal(refusalCode(() => parseXmlSafe(laughs, context)), "xml_doctype");
  const xxe = '<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]><foo>&xxe;</foo>';
  assert.equal(refusalCode(() => parseXmlSafe(xxe, context)), "xml_doctype");
  assert.equal(refusalCode(() => parseXmlSafe("<a><!ENTITY x 'y'></a>", context)), "xml_doctype");
  assert.equal(refusalCode(() => parseXmlSafe("<!doctype html><a/>", context)), "xml_doctype");
});

test("the DOCTYPE refusal says what to do next (UXF2-B8-A, B8-35)", () => {
  try {
    parseXmlSafe("<!DOCTYPE a><a/>", context);
    assert.fail("the DOCTYPE was not refused");
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal);
    assert.match(error.problems[0].message, /αποθηκεύστε το ξανά ως \.docx ή \.xlsx και δοκιμάστε ξανά/);
  }
});

test("an unknown entity is never expanded", () => {
  const [root] = parseXmlSafe("<a>&xxe;&lol;</a>", context);
  assert.equal(textOf(root), "&xxe;&lol;");
  assert.equal(decodeEntities("&#0; &#xD800; &#1114112;"), "&#0; &#xD800; &#1114112;");
});

test("refuses a tree deeper than the cap, however deep", () => {
  const depth = (count: number): string => "<a>".repeat(count) + "</a>".repeat(count);
  assert.doesNotThrow(() => parseXmlSafe(depth(64), context));
  assert.equal(refusalCode(() => parseXmlSafe(depth(65), context)), "too_deep");
  assert.equal(refusalCode(() => parseXmlSafe(depth(50_000), context)), "too_deep");
});

test("refuses malformed XML with its line", () => {
  assert.equal(refusalCode(() => parseXmlSafe("<a><b></a>", context)), "bad_syntax");
  assert.equal(refusalCode(() => parseXmlSafe("not xml at all", context)), "bad_syntax");
});

test("refuses once the deadline has passed", () => {
  assert.equal(refusalCode(() => parseXmlSafe("<a/>", { format: "docx", deadline: Date.now() - 1 })), "too_slow");
});

test("escapeXml escapes the five characters and drops characters XML forbids", () => {
  assert.equal(escapeXml(`<a href="x">Tom & 'Jerry'</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; 'Jerry'&lt;/a&gt;");
  assert.equal(escapeXml("a\u0000b\u0008c\u000Bd\ne\tf"), "abcd\ne\tf");
  assert.equal(decodeEntities(escapeXml(`Θεοδώρα <&> "q"`)), `Θεοδώρα <&> "q"`);
});
