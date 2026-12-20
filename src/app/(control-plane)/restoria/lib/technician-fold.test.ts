import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TechnicianFold } from "../components/technician-fold";
import { requestJson } from "../components/site-api";
import { GH_LOGIN, technicianCommandOf } from "./technician-commands";

/** UXF-18 review M1: «Για τον τεχνικό σας» — the shared fold that holds the command a message leaves out for the Owner. */

const text = (markup: string) => markup.replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("the fold is a closed details element named «Για τον τεχνικό σας», with the lead-in and the command in a code line", () => {
  const markup = renderToStaticMarkup(createElement(TechnicianFold, { command: GH_LOGIN }));
  const details = /<details([^>]*)>/.exec(markup);
  assert.ok(details, "a details element");
  assert.ok(!/\bopen\b/.test(details[1]), "closed by default");
  assert.match(details[1], /cp-technician-fold/);
  assert.match(markup, /<summary>Για τον τεχνικό σας<\/summary>/);
  assert.ok(text(markup).includes("Ζητήστε από τον τεχνικό σας να τρέξει:"));
  assert.match(markup, /<code>gh auth login<\/code>/);
  assert.ok(text(markup).includes("Αντιγραφή"), "the copy button");
});

test("no command: nothing is rendered", () => {
  assert.equal(renderToStaticMarkup(createElement(TechnicianFold, { command: null })), "");
});

test("a failure answer's technician reaches the caller (site-api), and only a non-empty string counts", async (t) => {
  assert.equal(technicianCommandOf({ technician: "npm ci" }), "npm ci");
  assert.equal(technicianCommandOf({ technician: "" }), null);
  assert.equal(technicianCommandOf({ technician: 5 }), null);
  assert.equal(technicianCommandOf(null), null);
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: "provider_auth", message: "Ζητήστε από τον τεχνικό σας.", technician: GH_LOGIN }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    })) as typeof fetch;
  const refused = await requestJson("/restoria/api/x", { method: "POST", body: {} }, () => 1);
  assert.ok(!refused.ok);
  assert.equal(refused.technician, GH_LOGIN);
});

test("UXF-18 re-review F4: the copy button has a polite status next to it, empty until it copies, and the class is defined with the fold", () => {
  const markup = renderToStaticMarkup(createElement(TechnicianFold, { command: GH_LOGIN }));
  assert.match(markup, /<\/button><span class="cp-visually-hidden" role="status"><\/span>/);
  assert.match(markup, /\.cp-technician-fold \.cp-visually-hidden \{/);
});

test("V3-11 review: the «Για τον τεχνικό σας» line keeps its ▸ marker (a flex summary loses it) and stays 44 px to tap", () => {
  const markup = renderToStaticMarkup(createElement(TechnicianFold, { command: GH_LOGIN }));
  const rule = markup.match(/\.cp-technician-fold summary \{([^}]*)\}/)?.[1] ?? "";
  assert.match(rule, /min-height: 44px/);
  assert.doesNotMatch(rule, /display:/, "a flex summary draws no disclosure marker");
});
