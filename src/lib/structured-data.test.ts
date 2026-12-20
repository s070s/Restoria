import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildBusinessJsonLd,
  buildSameAs,
  ID_SUFFIX_BY_VERTICAL,
  PRESENCE_ROLES,
  SCHEMA_TYPE_BY_VERTICAL,
} from "@/lib/structured-data";
import type { BusinessFacts } from "@/lib/structured-data";
import { serializeJsonLd } from "@/lib/json-ld-serialize";
import { MEDICAL_SPECIALTIES } from "@/lib/medical-specialty";
import { PRESENCE_PLATFORMS } from "@/lib/presence-platforms";
import type { Presence } from "@/lib/schema";
import { SOCIAL_PLATFORMS } from "@/lib/socials";

const BASE: BusinessFacts = {
  vertical: "doctor",
  url: "https://example.gr",
  locale: "el",
  name: "Test Business",
  telephone: "+30 210 1234567",
  address: {
    street: "Odos 1",
    zip: "16345",
    area: "Ilioupoli",
    city: "Athens",
    full: "Odos 1, Ilioupoli",
  },
  coords: { lat: 37.9, lng: 23.7 },
  hours: [],
  image: "https://example.gr/logo.png",
  sameAs: [],
};

/** The business node of the graph (`Physician`): what most of these tests are about. */
const business = (facts: BusinessFacts) => buildBusinessJsonLd(facts)["@graph"][0];
/** The `WebSite` node of the graph. */
const website = (facts: BusinessFacts) => buildBusinessJsonLd(facts)["@graph"][1];

test("the schema.org @type follows the vertical, not the template", () => {
  // A clinic built from this repo must announce itself to Google as a Physician.
  assert.deepEqual(business(BASE)["@type"], ["Physician", "LocalBusiness", "Organization"]);
});

test("every vertical in the content union has a declared schema.org type", () => {
  // `SCHEMA_TYPE_BY_VERTICAL` is typed as a total Record over the union, so
  // adding a branch without a type here is a compile error; this asserts the
  // values are non-empty too, since "" would type-check.
  for (const [vertical, type] of Object.entries(SCHEMA_TYPE_BY_VERTICAL)) {
    assert.ok(type.length > 0, `${vertical} has no schema.org type`);
  }
});

test("@id is keyed off vertical, and stable across every page (same facts.url)", () => {
  assert.equal(business(BASE)["@id"], "https://example.gr#practice");
});

test("every vertical in the content union has a declared @id suffix", () => {
  for (const [vertical, suffix] of Object.entries(ID_SUFFIX_BY_VERTICAL)) {
    assert.ok(suffix.length > 0, `${vertical} has no @id suffix`);
  }
});

test("image is published when the site has a share image; none means no image key, never a stand-in", () => {
  assert.equal(business(BASE).image, "https://example.gr/logo.png");
  assert.ok(!("image" in business({ ...BASE, image: null })));
});

test("unset medicalSpecialty is omitted, not guessed", () => {
  const data = business({ ...BASE, vertical: "doctor" });
  assert.ok(!("medicalSpecialty" in data));
});

test("set medicalSpecialty is published as the schema.org enumeration member's URL, on a doctor site's @type", () => {
  const data = business({
    ...BASE,
    vertical: "doctor",
    medicalSpecialty: "Urologic",
  });
  assert.deepEqual(data["@type"], ["Physician", "LocalBusiness", "Organization"]);
  assert.equal(data.medicalSpecialty, "https://schema.org/Urologic");
});

test("every MedicalSpecialty the editor offers is published as a schema.org URL", () => {
  for (const member of MEDICAL_SPECIALTIES) {
    assert.equal(business({ ...BASE, vertical: "doctor", medicalSpecialty: member }).medicalSpecialty, `https://schema.org/${member}`);
  }
});

/* ---- plan 36 WP1: the doctor as a Person, and no self-served rating for a doctor ---- */

const DOCTOR: BusinessFacts = { ...BASE, vertical: "doctor", doctor: { name: "Dr. Test Doctor", jobTitle: "Urologist" } };

test("a doctor is published as a Person who works for the practice, and the practice names them as its employee", () => {
  const graph = buildBusinessJsonLd(DOCTOR)["@graph"];
  assert.deepEqual(graph.map((node) => node["@type"]), [["Physician", "LocalBusiness", "Organization"], "WebSite", "Person"]);
  assert.deepEqual(graph[2], {
    "@type": "Person",
    "@id": "https://example.gr#doctor",
    name: "Dr. Test Doctor",
    jobTitle: "Urologist",
    url: "https://example.gr",
    worksFor: { "@id": "https://example.gr#practice" },
  });
  assert.deepEqual(graph[0].employee, { "@id": "https://example.gr#doctor" });
});

test("no doctor, no Person node and no employee; a doctor with no job title publishes none", () => {
  for (const doctor of [undefined, null]) {
    const graph = buildBusinessJsonLd({ ...DOCTOR, doctor })["@graph"];
    assert.equal(graph.length, 2);
    assert.ok(!("employee" in graph[0]));
  }
  const person = buildBusinessJsonLd({ ...DOCTOR, doctor: { name: "Dr. Test Doctor" } })["@graph"][2];
  assert.ok(!("jobTitle" in person));
});

/* ---- SEO-12: the Person says who the doctor is, from facts the content already holds ---- */

const FULL_PERSON = {
  name: "Dr. Test Doctor",
  jobTitle: "Urologist",
  image: "https://example.gr/media/portrait.jpg",
  sameAs: ["https://www.linkedin.com/in/test"],
  alumniOf: ["Aristotle University of Thessaloniki", "University of West Attica"],
  knowsLanguage: ["el", "en"],
  memberOf: ["European Association of Urology (EAU)"],
};

test("the Person publishes image, sameAs, alumniOf, knowsLanguage and memberOf from the facts it is given", () => {
  const person = buildBusinessJsonLd({ ...DOCTOR, doctor: FULL_PERSON })["@graph"][2];
  assert.equal(person.image, "https://example.gr/media/portrait.jpg");
  assert.deepEqual(person.sameAs, ["https://www.linkedin.com/in/test"]);
  assert.deepEqual(person.alumniOf, [
    { "@type": "CollegeOrUniversity", name: "Aristotle University of Thessaloniki" },
    { "@type": "CollegeOrUniversity", name: "University of West Attica" },
  ]);
  assert.deepEqual(person.knowsLanguage, ["el", "en"]);
  assert.deepEqual(person.memberOf, [{ "@type": "Organization", name: "European Association of Urology (EAU)" }]);
  assert.ok(!("hospitalAffiliation" in person), "collaborations mix hospitals and clinics: no hospitalAffiliation");
});

test("a Person without those facts, or with empty ones, publishes none of the keys", () => {
  const empty = { name: "Dr. Test Doctor", image: "", sameAs: [], alumniOf: [], knowsLanguage: [], memberOf: [] };
  for (const doctor of [{ name: "Dr. Test Doctor" }, empty]) {
    const person = buildBusinessJsonLd({ ...DOCTOR, doctor })["@graph"][2];
    for (const key of ["image", "sameAs", "alumniOf", "knowsLanguage", "memberOf"]) assert.ok(!(key in person), `${key} must be absent`);
  }
});

test("a repeated university or membership is published once", () => {
  const person = buildBusinessJsonLd({
    ...DOCTOR,
    doctor: { name: "Dr. Test Doctor", alumniOf: ["University A", "University A"], memberOf: ["EAU", "EAU"] },
  })["@graph"][2];
  assert.equal((person.alumniOf as unknown[]).length, 1);
  assert.equal((person.memberOf as unknown[]).length, 1);
});

/* ---- SEO-13 / SEO-20: the practice node's corrections ---- */

test("addressRegion is the region the site states; without one it is omitted", () => {
  const region = (facts: BusinessFacts) => (business(facts).address as { addressRegion?: string }).addressRegion;
  assert.equal(region({ ...BASE, addressRegion: "Αττική" }), "Αττική");
  assert.equal(region({ ...BASE, addressRegion: "  " }), undefined, "a blank region is none");
  assert.equal(region(BASE), undefined, "unset: no addressRegion is declared");
});

test("the other language's name is published as alternateName on the practice and the doctor, only when it differs", () => {
  const facts: BusinessFacts = { ...DOCTOR, otherLanguageName: "Test Business EN", doctor: { name: "Dr. Test Doctor", alternateName: "Dr. Test Doctor EN" } };
  const graph = buildBusinessJsonLd(facts)["@graph"];
  assert.equal(graph[0].alternateName, "Test Business EN");
  assert.equal(graph[2].alternateName, "Dr. Test Doctor EN");
  const same = buildBusinessJsonLd({ ...facts, otherLanguageName: "Test Business", doctor: { name: "Dr. Test Doctor", alternateName: "Dr. Test Doctor" } })["@graph"];
  assert.ok(!("alternateName" in same[0]) && !("alternateName" in same[2]), "the same name in both languages is not an alternate");
  assert.ok(!("alternateName" in business(DOCTOR)), "none given, none published");
});

test("the practice lists its procedures by @id as availableService, only when it has any (SEO-14)", () => {
  const ids = ["https://example.gr/el/services/cystoscopy#procedure", "https://example.gr/el/services/rezum#procedure"];
  assert.deepEqual(business({ ...BASE, procedures: ids }).availableService, ids.map((id) => ({ "@id": id })));
  assert.ok(!("availableService" in business(BASE)));
  assert.ok(!("availableService" in business({ ...BASE, procedures: [] })));
});

test("hasMap is the place's Maps URL when the site has one", () => {
  assert.equal(business({ ...BASE, hasMap: "https://www.google.com/maps/place/x" }).hasMap, "https://www.google.com/maps/place/x");
  assert.ok(!("hasMap" in business(BASE)));
  assert.ok(!("hasMap" in business({ ...BASE, hasMap: null })));
});

test("image lists the real photo first and the share card second; one of them alone stays a plain string", () => {
  const photo = "https://example.gr/media/gallery/office.jpg";
  assert.deepEqual(business({ ...BASE, photo }).image, [photo, "https://example.gr/logo.png"]);
  assert.equal(business({ ...BASE, photo, image: null }).image, photo);
  assert.equal(business({ ...BASE, photo: null }).image, "https://example.gr/logo.png", "no photo: the share card as before");
  assert.equal(business({ ...BASE, photo: "https://example.gr/logo.png" }).image, "https://example.gr/logo.png", "the same picture twice is listed once");
  assert.ok(!("image" in business({ ...BASE, image: null, photo: null })));
});

test("sameAs lists the long Google place URL once: the short maps.app.goo.gl link of the same place is dropped", () => {
  const presence: Presence = { ...NO_PRESENCE, google: "https://www.google.com/maps/place/x/data=!4m6", googleMaps: "https://maps.app.goo.gl/abc123" };
  assert.deepEqual(buildSameAs(NO_SOCIALS, presence), ["https://www.google.com/maps/place/x/data=!4m6"]);
  assert.deepEqual(buildSameAs(NO_SOCIALS, { ...NO_PRESENCE, googleMaps: "https://maps.app.goo.gl/abc123" }), ["https://maps.app.goo.gl/abc123"], "alone, the short link is the identity");
  assert.deepEqual(
    buildSameAs(NO_SOCIALS, { ...NO_PRESENCE, google: "https://g.page/x", googleMaps: "https://maps.google.com/x" }),
    ["https://g.page/x", "https://maps.google.com/x"],
    "two different long URLs are both kept",
  );
});

test("the /el and /en graphs share every @id and differ only in the language's own texts", () => {
  const withNames = (locale: "el" | "en", name: string, other: string, doctor: string, otherDoctor: string): BusinessFacts => ({
    ...DOCTOR,
    locale,
    homeUrl: `https://example.gr/${locale}`,
    name,
    otherLanguageName: other,
    doctor: { name: doctor, alternateName: otherDoctor },
  });
  const greek = buildBusinessJsonLd(withNames("el", "Ιατρείο", "Practice", "Δρ. Δοκιμή", "Dr. Test"))["@graph"];
  const english = buildBusinessJsonLd(withNames("en", "Practice", "Ιατρείο", "Dr. Test", "Δρ. Δοκιμή"))["@graph"];
  assert.deepEqual(greek.map((node) => node["@id"]).filter((id) => !String(id).endsWith("#website")), english.map((node) => node["@id"]).filter((id) => !String(id).endsWith("#website")));
  const withoutNames = (node: Record<string, unknown>) => {
    const { name, alternateName, inLanguage, "@id": id, url, ...rest } = node;
    return { ...rest, hasName: Boolean(name) && Boolean(alternateName) };
  };
  assert.deepEqual(withoutNames(greek[0]), withoutNames(english[0]));
  assert.deepEqual(withoutNames(greek[2]), withoutNames(english[2]));
  assert.equal(greek[0].name, english[0].alternateName);
  assert.equal(greek[0].alternateName, english[0].name);
});

test("a doctor publishes no rating at all: no aggregateRating, no Review, no reviewer", () => {
  const json = JSON.stringify(buildBusinessJsonLd(DOCTOR));
  assert.ok(!("aggregateRating" in business(DOCTOR)));
  assert.ok(!json.includes("Rating"));
  assert.ok(!/"@type":"Review"|"review"|"author"/.test(json));
});

test("a full doctor graph survives serializeJsonLd as valid JSON with one @context and unique @ids", () => {
  const full = buildBusinessJsonLd({ ...DOCTOR, medicalSpecialty: "Urologic" });
  const round = JSON.parse(serializeJsonLd(full));
  assert.deepEqual(round, JSON.parse(JSON.stringify(full)));
  const ids = round["@graph"].map((node: { "@id": string }) => node["@id"]);
  assert.equal(new Set(ids).size, ids.length);
  // Every @id reference points at a node of the graph.
  const references = JSON.stringify(round).match(/\{"@id":"[^"]+"\}/g) ?? [];
  for (const reference of references) assert.ok(ids.includes(JSON.parse(reference)["@id"]), reference);
});

test("missing coordinates omit `geo` rather than publishing 0/0", () => {
  const data = business({ ...BASE, coords: null });
  assert.ok(!("geo" in data));
  assert.ok("geo" in business(BASE));
});

test("a split shift emits one openingHoursSpecification per range", () => {
  const data = business({
    ...BASE,
    hours: [
      {
        day: "monday",
        open: true,
        ranges: [
          { open: "09:00", close: "13:00" },
          { open: "17:00", close: "20:00" },
        ],
      },
      { day: "tuesday", open: false, ranges: [] },
    ],
  });
  const spec = data.openingHoursSpecification as { dayOfWeek: string; opens: string }[];
  assert.equal(spec.length, 2);
  assert.deepEqual(spec.map((s) => s.dayOfWeek), ["Monday", "Monday"]);
  assert.deepEqual(spec.map((s) => s.opens), ["09:00", "17:00"]);
});

test("a 24:00 close becomes 23:59, which schema.org can express", () => {
  const data = business({
    ...BASE,
    hours: [{ day: "friday", open: true, ranges: [{ open: "18:00", close: "24:00" }] }],
  });
  const spec = data.openingHoursSpecification as { closes: string }[];
  assert.equal(spec[0].closes, "23:59");
});

test("the whole document survives JSON.stringify, which is how it ships", () => {
  // json-ld.tsx serializes this straight into a <script> tag; an undefined
  // that survived would silently vanish, and a cycle would throw at build.
  const round = JSON.parse(JSON.stringify(buildBusinessJsonLd(BASE)));
  assert.equal(round["@context"], "https://schema.org");
  assert.equal(round["@graph"][0].name, "Test Business");
});

/* ---- the @graph: the business and the WebSite ---- */

/** Every image URL in the data: the string, or the `url` of the ImageObject, under any `image` or `logo` key. */
function imageUrls(data: unknown): string[] {
  const urls: string[] = [];
  const asUrls = (value: unknown): string[] =>
    typeof value === "string"
      ? [value]
      : Array.isArray(value)
        ? value.flatMap(asUrls)
        : value && typeof value === "object" && "url" in value
          ? asUrls((value as { url: unknown }).url)
          : [];
  const walk = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (key === "image" || key === "logo") urls.push(...asUrls(child));
        else walk(child);
      }
    }
  };
  walk(data);
  return urls;
}

test("the document is an @graph of the business and the WebSite", () => {
  for (const [vertical, type, id] of [["doctor", "Physician", "https://example.gr#practice"]] as const) {
    const data = buildBusinessJsonLd({ ...BASE, vertical });
    assert.equal(data["@context"], "https://schema.org");
    assert.deepEqual(data["@graph"].map((node) => node["@type"]), [[type, "LocalBusiness", "Organization"], "WebSite"]);
    assert.equal(data["@graph"][0]["@id"], id);
    assert.equal(data["@graph"][1]["@id"], "https://example.gr#website");
    assert.ok(!("@context" in data["@graph"][0]) && !("@context" in data["@graph"][1]), "one @context, at the top");
  }
});

test("the WebSite is in the page's language and is published by the business, by @id; the long site name is its alternateName", () => {
  for (const vertical of ["doctor"] as const) {
    for (const locale of ["el", "en"] as const) {
      const facts = { ...BASE, vertical, locale };
      const site = website(facts);
      assert.equal(site.inLanguage, locale);
      assert.equal(site.url, "https://example.gr");
      assert.equal(site.name, "Test Business");
      assert.deepEqual(site.publisher, { "@id": business(facts)["@id"] });
      assert.ok(!("alternateName" in site), "no alternate name unless one is given");
    }
  }
  assert.equal(website({ ...BASE, alternateName: "Test Business — Athens" }).alternateName, "Test Business — Athens");
  assert.ok(!("alternateName" in website({ ...BASE, alternateName: "Test Business" })), "the same name is not an alternate");
  assert.ok(!("alternateName" in website({ ...BASE, alternateName: null })));
});

test("each language's WebSite is a node of its own: its @id is that language's home (SITE-011); its url is the site's root (SEO-21)", () => {
  const root = "https://example.gr/";
  const greek = website({ ...BASE, url: "https://example.gr/el", homeUrl: "https://example.gr/el", rootUrl: root, locale: "el" });
  const english = website({ ...BASE, url: "https://example.gr/el", homeUrl: "https://example.gr/en", rootUrl: root, locale: "en", name: "Test EN" });
  assert.equal(greek["@id"], "https://example.gr/el#website");
  assert.equal(english["@id"], "https://example.gr/en#website", "the English node never takes the Greek @id");
  // Google's site name reads the WebSite of the domain's root: both languages name it, each by its own name and language.
  assert.equal(greek.url, root);
  assert.equal(english.url, root);
  assert.equal(english.inLanguage, "en");
  assert.equal(english.name, "Test EN");
  assert.deepEqual(english.publisher, greek.publisher, "both are published by the one business");
  assert.equal(website({ ...BASE, url: "https://example.gr/el", homeUrl: "https://example.gr/en", locale: "en" }).url, "https://example.gr/en", "no root given: the language's home, as before");
});

test("logo is published only when the document has a raster one; image and logo are never an SVG", () => {
  assert.ok(!("logo" in business(BASE)), "no logo, no logo key");
  const withLogo = business({ ...BASE, logo: { url: "https://example.gr/media/icons/apple-icon.png", width: 180, height: 180 } });
  assert.deepEqual(withLogo.logo, {
    "@type": "ImageObject",
    url: "https://example.gr/media/icons/apple-icon.png",
    width: 180,
    height: 180,
  });
  // an undecoded file has no size to publish: url only
  assert.deepEqual(business({ ...BASE, logo: { url: "https://example.gr/l.png", width: null, height: null } }).logo, {
    "@type": "ImageObject",
    url: "https://example.gr/l.png",
  });
  for (const facts of [BASE, { ...BASE, logo: { url: "https://example.gr/l.png" } }]) {
    const urls = imageUrls(buildBusinessJsonLd(facts));
    assert.ok(urls.length >= 1);
    for (const url of urls) assert.ok(!/\.svgz?$/i.test(url), `${url} must not be an SVG`);
  }
});

/* ---- sameAs selection (PRESENCE_ROLES) ---- */

const NO_SOCIALS = { instagram: null, facebook: null, tiktok: null };
const NO_PRESENCE: Presence = {
  google: null,
  googleMaps: null,
  doctoranytime: null,
  xrysosOdigos: null,
  vrisko: null,
};

test("every presence platform has a declared JSON-LD role", () => {
  // The guard for the whole bug class this fixes: json-ld.tsx hand-wrote two
  // of the keys and nothing made that wrong.
  assert.deepEqual(Object.keys(PRESENCE_ROLES), [...PRESENCE_PLATFORMS]);
});

test("sameAs order is the declared platform order, not content.json's", () => {
  const scrambled: Presence = {
    vrisko: "https://www.vrisko.gr/x",
    xrysosOdigos: null,
    doctoranytime: null,
    googleMaps: null,
    google: "https://g.page/x",
  };
  // Pin the fixture itself — if it ever gets rewritten in declared order the
  // assertion below stops testing anything.
  assert.equal(Object.keys(scrambled)[0], "vrisko");
  assert.deepEqual(buildSameAs({}, scrambled), [
    "https://g.page/x",
    "https://www.vrisko.gr/x",
  ]);
  assert.deepEqual(Object.keys(PRESENCE_ROLES), [
    "google",
    "googleMaps",
    "doctoranytime",
    "xrysosOdigos",
    "vrisko",
  ]);
});

test("sameAs carries every set presence platform, socials first", () => {
  // The test whose absence let five keys go missing.
  const all: Presence = {
    google: "https://g.page/x",
    googleMaps: "https://maps.google.com/x",
    doctoranytime: "https://www.doctoranytime.gr/x",
    xrysosOdigos: "https://www.xo.gr/x",
    vrisko: "https://www.vrisko.gr/x",
  };
  assert.deepEqual(
    buildSameAs({ ...NO_SOCIALS, instagram: "https://instagram.com/x" }, all),
    [
      "https://instagram.com/x",
      "https://g.page/x",
      "https://maps.google.com/x",
      "https://www.doctoranytime.gr/x",
      "https://www.xo.gr/x",
      "https://www.vrisko.gr/x",
    ],
  );
});

test("a fourth social key is published, not silently dropped", () => {
  // The dr-deigmatias fork already carries a `linkedin` that this repo's old
  // three-element positional array would have missed — the same drift, on the
  // other half of the input.
  const withLinkedIn = {
    ...NO_SOCIALS,
    instagram: "https://instagram.com/x",
    linkedin: "https://linkedin.com/in/x",
  };
  assert.deepEqual(buildSameAs(withLinkedIn, NO_PRESENCE), [
    "https://instagram.com/x",
    "https://linkedin.com/in/x",
  ]);
});

test("sameAs carries every SOCIAL_PLATFORMS key", () => {
  const url = (key: string) => `https://example.com/${key}`;
  const all = Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => [key, url(key)]));
  assert.deepEqual(
    buildSameAs(all, NO_PRESENCE),
    SOCIAL_PLATFORMS.map(({ key }) => url(key)),
  );
});

test("a directory platform is a sameAs", () => {
  // Covers the three keys that were emitted nowhere at all.
  const directories: Presence = {
    ...NO_PRESENCE,
    doctoranytime: "https://www.doctoranytime.gr/x",
    xrysosOdigos: "https://www.xo.gr/x",
    vrisko: "https://www.vrisko.gr/x",
  };
  assert.deepEqual(buildSameAs(NO_SOCIALS, directories), [
    "https://www.doctoranytime.gr/x",
    "https://www.xo.gr/x",
    "https://www.vrisko.gr/x",
  ]);
});

test("an unset presence produces no sameAs", () => {
  assert.deepEqual(buildSameAs(NO_SOCIALS, NO_PRESENCE), []);
  const data = business({ ...BASE, sameAs: [] });
  assert.ok(!("sameAs" in data));
});

test("sameAs is deduplicated — google and googleMaps often point at one page", () => {
  const one = "https://g.page/x";
  assert.deepEqual(
    buildSameAs({ ...NO_SOCIALS, facebook: one }, {
      ...NO_PRESENCE,
      google: one,
      googleMaps: one,
    }),
    [one],
  );
});
