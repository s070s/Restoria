import assert from "node:assert/strict";
import { test } from "node:test";
import { serializeJsonLd } from "@/lib/json-ld-serialize";
import { buildServiceJsonLd, serviceProcedureId, type ServiceJsonLdInput } from "@/lib/service-structured-data";

/** Plan 36 WP3 (audit I25): a service page's BreadcrumbList and MedicalProcedure, with name and URL only. */

const INPUT: ServiceJsonLdInput = {
  serverUrl: "https://dr-example.gr",
  locale: "el",
  homeLabel: "Αρχική",
  indexLabel: "Υπηρεσίες",
  indexHref: null,
  name: "Κυστεοσκόπηση",
  path: "/services/cystoscopy",
};

type Graph = { "@context": string; "@graph": Record<string, unknown>[] };
const graphOf = (input: ServiceJsonLdInput) => buildServiceJsonLd(input) as unknown as Graph;

test("without a hub page: home › the service, every crumb an absolute URL with the locale", () => {
  const data = graphOf(INPUT);
  assert.equal(data["@context"], "https://schema.org");
  const [breadcrumb] = data["@graph"];
  assert.equal(breadcrumb["@type"], "BreadcrumbList");
  assert.deepEqual(breadcrumb.itemListElement, [
    { "@type": "ListItem", position: 1, name: "Αρχική", item: "https://dr-example.gr/el" },
    { "@type": "ListItem", position: 2, name: "Κυστεοσκόπηση", item: "https://dr-example.gr/el/services/cystoscopy" },
  ]);
});

test("with a hub page the group is the middle crumb; a trailing slash on the origin is not doubled", () => {
  const data = graphOf({ ...INPUT, serverUrl: "https://dr-example.gr/", locale: "en", indexHref: "/services", indexLabel: "Services" });
  const items = data["@graph"][0].itemListElement as { position: number; name: string; item: string }[];
  assert.deepEqual(items.map((item) => [item.position, item.name, item.item]), [
    [1, "Αρχική", "https://dr-example.gr/en"],
    [2, "Services", "https://dr-example.gr/en/services"],
    [3, "Κυστεοσκόπηση", "https://dr-example.gr/en/services/cystoscopy"],
  ]);
});

test("the MedicalProcedure states its name and URL and nothing medical", () => {
  const procedure = graphOf(INPUT)["@graph"][1];
  assert.deepEqual(procedure, {
    "@type": "MedicalProcedure",
    "@id": "https://dr-example.gr/el/services/cystoscopy#procedure",
    name: "Κυστεοσκόπηση",
    url: "https://dr-example.gr/el/services/cystoscopy",
  });
});

test("the MedicalProcedure carries the service's visible lead text as its description, when it has one (SEO-14)", () => {
  const procedure = graphOf({ ...INPUT, description: "Εξέταση της κύστης με λεπτό όργανο." })["@graph"][1];
  assert.equal(procedure.description, "Εξέταση της κύστης με λεπτό όργανο.");
  for (const description of [undefined, "", "   "]) {
    assert.ok(!("description" in graphOf({ ...INPUT, description })["@graph"][1]), `${JSON.stringify(description)}: none published`);
  }
});

test("serviceProcedureId is the @id the service page's MedicalProcedure carries, so the practice can point at it", () => {
  const id = serviceProcedureId("https://dr-example.gr/", "en", "/services/cystoscopy");
  assert.equal(id, "https://dr-example.gr/en/services/cystoscopy#procedure");
  assert.equal(graphOf({ ...INPUT, serverUrl: "https://dr-example.gr/", locale: "en" })["@graph"][1]["@id"], id);
});

test("it serialises to valid JSON that cannot close its script tag", () => {
  const hostile = buildServiceJsonLd({ ...INPUT, name: "</script><script>alert(1)</script>" });
  const text = serializeJsonLd(hostile);
  assert.ok(!text.includes("</script"));
  assert.deepEqual(JSON.parse(text), hostile);
});
