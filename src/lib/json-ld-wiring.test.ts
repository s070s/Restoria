import assert from "node:assert/strict";
import { test } from "node:test";
import { JsonLd } from "@/components/shared/json-ld";
import { builtReaders, getPresence } from "@/lib/content";
import { env } from "@/lib/env";
import { serviceProcedureId } from "@/lib/service-structured-data";
import type { Locale } from "@/lib/types";

/** What the page's JSON-LD script says for `locale`, read from the built content (the engine's own document). */
async function graphOf(locale: Locale): Promise<Record<string, unknown>[]> {
  const element = await JsonLd({ locale });
  const html = (element as { props: { dangerouslySetInnerHTML: { __html: string } } }).props.dangerouslySetInnerHTML.__html;
  return JSON.parse(html)["@graph"];
}

const nodeOfType = (graph: Record<string, unknown>[], type: string) =>
  graph.find((node) => (Array.isArray(node["@type"]) ? node["@type"].includes(type) : node["@type"] === type));

test("the business and the doctor keep one @id in both languages and name the other language's name as alternateName (SEO-13)", async () => {
  const greek = await graphOf("el");
  const english = await graphOf("en");
  for (const type of ["Physician", "Person"]) {
    const inGreek = nodeOfType(greek, type)!;
    const inEnglish = nodeOfType(english, type)!;
    assert.equal(inGreek["@id"], inEnglish["@id"], `${type}: one @id for both languages`);
    assert.notEqual(inGreek.name, inEnglish.name);
    assert.equal(inGreek.alternateName, inEnglish.name, `${type}: the Greek node names the English name`);
    assert.equal(inEnglish.alternateName, inGreek.name, `${type}: the English node names the Greek name`);
  }
});

test("the business lists every service's procedure by the @id that service page publishes (SEO-14)", async () => {
  for (const locale of ["el", "en"] as const) {
    const practice = nodeOfType(await graphOf(locale), "Physician")!;
    const listed = (practice.availableService as { "@id": string }[]).map((reference) => reference["@id"]);
    const expected = builtReaders.getServicePages(locale).map((service) => serviceProcedureId(env.serverUrl, locale, service.path));
    assert.ok(expected.length > 0);
    assert.deepEqual(listed, expected, locale);
  }
});

test("the address is the one the page shows: English street and area on /en, Greek on /el, the rest equal (AUD-14-a-003)", async () => {
  const addressOf = async (locale: Locale) => {
    const practice = nodeOfType(await graphOf(locale), "Physician")!;
    return { id: practice["@id"], address: practice.address as Record<string, string> };
  };
  const greek = await addressOf("el");
  const english = await addressOf("en");
  assert.equal(english.address.streetAddress, "100 Syngrou Avenue");
  assert.equal(english.address.addressLocality, "Neos Kosmos");
  assert.equal(greek.address.streetAddress, "Λεωφόρος Συγγρού 100");
  assert.equal(greek.address.addressLocality, "Νέος Κόσμος");
  assert.equal(english.address.postalCode, greek.address.postalCode);
  assert.equal(english.address.addressCountry, greek.address.addressCountry);
  assert.equal(english.id, greek.id);
});

test("the business points at its Google Maps page with hasMap, and the address has no region while the site states none", async () => {
  const practice = nodeOfType(await graphOf("el"), "Physician")!;
  assert.equal(practice.hasMap, getPresence().google);
  const address = practice.address as { addressRegion?: string; addressLocality: string };
  assert.equal(address.addressRegion, undefined, "no contact.address.region: none is declared");
});
