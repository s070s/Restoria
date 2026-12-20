import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseCssRules } from "../../scripts/css-rules.mjs";

/*
 * RS-UPG-GUARD: `scripts/css-rules.mjs`, a built stylesheet as an ordered list of rules (at-rule context, selector, declarations).
 */

const style = (context: string[], selector: string, declarations: string[]) => ({ context, selector, declarations, kind: "style" });

test("a layer's rule lists its layer as context and its declarations in order", () => {
  assert.deepEqual(parseCssRules("@layer theme{:root,:host{--a:1;--b:2}}"), [style(["@layer theme"], ":root,:host", ["--a:1", "--b:2"])]);
});

test("media and supports groups nest their context, outermost first", () => {
  const rules = parseCssRules("@media (min-width:40rem){@supports (display:grid){.g{display:grid}}.h{margin:0}}");
  assert.deepEqual(rules, [style(["@media (min-width:40rem)", "@supports (display:grid)"], ".g", ["display:grid"]), style(["@media (min-width:40rem)"], ".h", ["margin:0"])]);
});

test("a nested block is a rule of its own with the style rule in its context", () => {
  assert.deepEqual(parseCssRules(".a{color:red;&:hover{@media (hover:hover){color:blue}}}"), [
    style([], ".a", ["color:red"]),
    style([".a", "&:hover"], "@media (hover:hover)", ["color:blue"]),
  ]);
});

test("declarations before and after a nested block all belong to the outer rule, which comes first", () => {
  assert.deepEqual(parseCssRules(".a{color:red;&:hover{margin:0}padding:0}"), [style([], ".a", ["color:red", "padding:0"]), style([".a"], "&:hover", ["margin:0"])]);
});

test("a style rule without a direct declaration is not listed", () => {
  assert.deepEqual(parseCssRules(".a{}.b{;}"), []);
});

test("a statement at-rule is one rule without declarations", () => {
  assert.deepEqual(parseCssRules("@layer base,components;"), [{ context: [], selector: "@layer base,components", declarations: [], kind: "at-statement" }]);
  assert.deepEqual(parseCssRules('@charset "utf-8";@import url("a.css");'), [
    { context: [], selector: '@charset "utf-8"', declarations: [], kind: "at-statement" },
    { context: [], selector: '@import url("a.css")', declarations: [], kind: "at-statement" },
  ]);
});

test("keyframes, property, font-face are one opaque rule with their inner text", () => {
  assert.deepEqual(parseCssRules("@keyframes spin{to{transform:rotate(1turn)}}"), [
    { context: [], selector: "@keyframes spin", declarations: ["to{transform:rotate(1turn)}"], kind: "at-opaque" },
  ]);
  assert.deepEqual(parseCssRules('@property --x{syntax:"<length>";inherits:false;initial-value:0}@font-face{font-family:A;src:url(a.woff2)}'), [
    { context: [], selector: "@property --x", declarations: ['syntax:"<length>";inherits:false;initial-value:0'], kind: "at-opaque" },
    { context: [], selector: "@font-face", declarations: ["font-family:A;src:url(a.woff2)"], kind: "at-opaque" },
  ]);
  assert.deepEqual(parseCssRules("@layer x{@-webkit-keyframes a{from{top:0}}}"), [
    { context: ["@layer x"], selector: "@-webkit-keyframes a", declarations: ["from{top:0}"], kind: "at-opaque" },
  ]);
});

test("braces, semicolons and colons inside a string or a url are not structure", () => {
  assert.deepEqual(parseCssRules('.b{content:"}{;"}'), [style([], ".b", ['content:"}{;"'])]);
  assert.deepEqual(parseCssRules(".c{background:url(data:image/svg+xml;utf8,<svg/>) no-repeat;color:red}"), [style([], ".c", ["background:url(data:image/svg+xml;utf8,<svg/>) no-repeat", "color:red"])]);
  assert.deepEqual(parseCssRules(".d{font-family:'a;b';width:calc((1px + 2px)*3)}"), [style([], ".d", ["font-family:'a;b'", "width:calc((1px + 2px)*3)"])]);
});

test("a backslash escape keeps its next character out of the structure", () => {
  assert.deepEqual(parseCssRules(".sm\\:flex\\{x{color:red}"), [style([], ".sm\\:flex\\{x", ["color:red"])]);
});

test("a custom property's value may hold braces", () => {
  assert.deepEqual(parseCssRules(".e{--x:{a:b};color:red}"), [style([], ".e", ["--x:{a:b}", "color:red"])]);
});

test("comments are dropped, except inside a string or a url", () => {
  assert.deepEqual(parseCssRules("/* x{} */.c{margin:0}"), [style([], ".c", ["margin:0"])]);
  assert.deepEqual(parseCssRules('.c{margin:0/* a;b */;content:"/* kept */";background:url(/*k*/)}'), [style([], ".c", ["margin:0", 'content:"/* kept */"', "background:url(/*k*/)"])]);
});

test("whitespace runs in a prelude become one space; a declaration keeps its inner text", () => {
  assert.deepEqual(parseCssRules("@media   (min-width: 40rem)\n{\n  .a   >  .b ,\n.c {\n  color : red ;\n  margin:0 auto\n}\n}"), [
    style(["@media (min-width: 40rem)"], ".a > .b , .c", ["color : red", "margin:0 auto"]),
  ]);
});

test("a missing closing brace never throws: the rest is read as if the blocks closed at the end", () => {
  assert.deepEqual(parseCssRules("@media (min-width:40rem){.a{color:red;&:hover{margin:0"), [
    style(["@media (min-width:40rem)"], ".a", ["color:red"]),
    style(["@media (min-width:40rem)", ".a"], "&:hover", ["margin:0"]),
  ]);
  assert.deepEqual(parseCssRules('.a{content:"open'), [style([], ".a", ['content:"open'])]);
  assert.deepEqual(parseCssRules("@keyframes k{to{top:0"), [{ context: [], selector: "@keyframes k", declarations: ["to{top:0"], kind: "at-opaque" }]);
});

test("a stray closing brace is skipped and empty input gives no rules", () => {
  assert.deepEqual(parseCssRules("}.a{color:red}"), [style([], ".a", ["color:red"])]);
  assert.deepEqual(parseCssRules(""), []);
  assert.deepEqual(parseCssRules("  \n"), []);
});

test("globals.css: the body breaks a word longer than its line inside its box (AUD-03-b-002)", () => {
  const source = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const bodyRules = parseCssRules(source).filter((rule) => rule.selector === "body" && rule.context.includes("@layer base"));
  assert.ok(bodyRules.some((rule) => rule.declarations.some((declaration) => declaration.replace(/\s+/g, "") === "overflow-wrap:break-word")));
});

test("the module imports nothing but node built-ins", () => {
  const source = readFileSync(new URL("../../scripts/css-rules.mjs", import.meta.url), "utf8");
  const imports = [...source.matchAll(/^import\b.*$/gm)].map((match) => match[0]);
  assert.deepEqual(imports.filter((line) => !/from "node:/.test(line)), []);
});
