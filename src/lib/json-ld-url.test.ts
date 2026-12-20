import assert from "node:assert/strict";
import { test } from "node:test";
import { JsonLd } from "@/components/shared/json-ld";
import { routing } from "@/i18n/routing";
import { env } from "@/lib/env";

/** The business's JSON-LD names the default language's home as its URL, never the bare domain (plan 39 A14). */

test("the business and doctor nodes use /<default locale> as url and @id base; the WebSite its own language's home", async () => {
  const element = await JsonLd({ locale: "en" });
  const html = (element as { props: { dangerouslySetInnerHTML: { __html: string } } }).props.dangerouslySetInnerHTML.__html;
  const graph = JSON.parse(html)["@graph"] as { "@type": unknown; "@id": string; url: string }[];
  const home = `${env.serverUrl}/${routing.defaultLocale}`;
  assert.ok(graph.length >= 2);
  for (const node of graph) {
    // SITE-011: the English page's WebSite is the English one, its @id at /en. SEO-21: its url is the site's root.
    const nodeHome = node["@type"] === "WebSite" ? `${env.serverUrl}/en` : home;
    assert.equal(node.url, node["@type"] === "WebSite" ? `${env.serverUrl}/` : home);
    assert.ok(node["@id"].startsWith(`${nodeHome}#`), node["@id"]);
  }
});
