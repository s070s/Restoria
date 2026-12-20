import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test, type TestContext } from "node:test";
import { setUiLanguage } from "@/lib/ui-text";
import { GET as fileRoute } from "../api/clients/[id]/files/[name]/route";
import { DELETE as deleteRoute } from "../api/clients/[id]/route";
import type { BrowserSession } from "./headless-browser";
import { createClient, logClientEmail, readClient } from "./clients";
import { SAMPLE_ORIGIN } from "./dashboard-copy";
import { makeProspectSample, parseSampleSeed, prospectSlug, sampleFetcher, type SampleDeps } from "./prospect-sample";
import { SiteError } from "./site-error";
import { createSite, listSites, listTrash, readSite } from "./sites";

/**
 * «Δείγμα ιστότοπου» (plan 39 task 6) in temp folders: the draft site from the doctor example with the prospect's
 * details and a kept variation number, its files from a fake browser, and making it again.
 */

// A route applies the editor's stored interface language (English until chosen): these tests read the Greek texts.
afterEach(async () => {
  await setUiLanguage("el");
});

const ORIGIN = "http://127.0.0.1:3200";
const ENV_KEYS = ["RESTORIA_SITES_DIR", "RESTORIA_DATA_DIR", "RESTORIA_REPOS_DIR", "RESTORIA_SECRETS_FILE"] as const;

function tempWorkspace(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-sample-"));
  const previous = ENV_KEYS.map((key) => [key, process.env[key]] as const);
  process.env.RESTORIA_SITES_DIR = join(dir, "sites");
  process.env.RESTORIA_DATA_DIR = join(dir, "data");
  process.env.RESTORIA_REPOS_DIR = join(dir, "repos");
  process.env.RESTORIA_SECRETS_FILE = join(dir, "secrets.json");
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

/** A browser that "photographs" with a few bytes and answers a small page; `calls` records what it was asked. */
function fakeBrowser(dir: string, calls: string[], drawn = true): SampleDeps["browser"] {
  const dom = '<html><head><script>x()</script></head><body><img src="/restoria/sites/s/media/a.jpg"></body></html>';
  const session: BrowserSession = {
    async show(url, viewport) {
      calls.push(`show ${viewport.width} ${url}`);
      return drawn;
    },
    async screenshot() {
      calls.push("screenshot");
      return new TextEncoder().encode("PNG");
    },
    async html() {
      calls.push("html");
      return dom;
    },
    async evaluate() {
      return null;
    },
    async allowOnly() {},
    async close() {
      calls.push("close");
    },
  };
  return { executable: "chrome.exe", profileDir: join(dir, "profile"), launch: async () => session };
}

const ELENI = {
  name: "Δρ. Ελένη Ιωαννίδου",
  status: "prospect" as const,
  specialtyId: "Urologic",
  city: "Πάτρα",
  email: "eleni@example.gr",
  phone: "2610 123456",
  notes: "",
  siteSlug: "",
};

test("«Ίδια παραλλαγή εμφάνισης»: the body keeps a look number, none means a new one, another number is refused", () => {
  assert.equal(parseSampleSeed({}), undefined);
  assert.equal(parseSampleSeed({ seed: 1234 }), 1234);
  assert.throws(() => parseSampleSeed({ seed: 0 }), SiteError);
  assert.throws(() => parseSampleSeed({ seed: "12" }), SiteError);
});

test("the folder name comes from the name, without the title", () => {
  assert.equal(prospectSlug("Δρ. Ελένη Ιωαννίδου", 3), "prospect-eleni-ioannidou");
  assert.equal(prospectSlug("Dr John Smith", 3), "prospect-john-smith");
  assert.equal(prospectSlug("123", 7), "prospect-7");
});

test("a sample: the doctor example with his details, a kept look, two screenshots and one offline file", async (t) => {
  const dir = tempWorkspace(t);
  const calls: string[] = [];
  const client = createClient(ELENI).client;
  const fetchResource = async () => ({ contentType: "image/jpeg", bytes: new TextEncoder().encode("JPG") });
  const result = await makeProspectSample(client.id, ORIGIN, { browser: fakeBrowser(dir, calls), fetchResource, seed: 1234 });

  assert.equal(result.slug, "prospect-eleni-ioannidou");
  assert.equal(result.problem, null);
  assert.deepEqual([result.client.sampleSlug, result.client.sampleSeed], [result.slug, 1234]);
  assert.deepEqual(
    result.files.map((file) => file.name),
    ["desktop.png", "phone.png", "sample.html"],
  );
  const site = readSite(result.slug);
  assert.equal(site.meta.variationSeed, 1234);
  assert.deepEqual(site.meta.source, { kind: "preset", ref: SAMPLE_ORIGIN }, "UXF2-B8-B (B8-02): the card says «Δείγμα ιστότοπου»");
  assert.equal(site.meta.displayName, "Δείγμα — Δρ. Ελένη Ιωαννίδου");
  assert.ok(JSON.stringify(site.content).includes("Ελένη Ιωαννίδου"));
  // One browser reads the plain view of the draft, in this same editor: desktop picture and HTML, then the phone.
  const view = `${ORIGIN}/restoria/sites/${result.slug}/view`;
  assert.deepEqual(calls, [`show 1366 ${view}`, "screenshot", "html", `show 390 ${view}`, "screenshot", "close"]);
  const html = readFileSync(join(dir, "data", "client-samples", String(client.id), "sample.html"), "utf8");
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /<title>Δρ\. Ελένη Ιωαννίδου<\/title>/);
  assert.ok(html.includes(`data:image/jpeg;base64,${Buffer.from("JPG").toString("base64")}`));

  // «Άνοιγμα»: the file by its name only; the HTML may run nothing.
  const params = (name: string) => ({ params: Promise.resolve({ id: String(client.id), name }) });
  const opened = await fileRoute(new Request(`${ORIGIN}/x`, { headers: { Host: "127.0.0.1:3200" } }), params("sample.html"));
  assert.equal(opened.status, 200);
  assert.match(opened.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  const other = await fileRoute(new Request(`${ORIGIN}/x`, { headers: { Host: "127.0.0.1:3200" } }), params("..%2Fcontrol-plane.db"));
  assert.equal(other.status, 404);
  await setUiLanguage("el"); // the routes above applied the stored language (English until chosen); the texts below are Greek

  // The same number gives the same look; making it again sends the old draft to the Κάδος (never deleted).
  const before = JSON.stringify(readSite(result.slug).content.theme);
  const again = await makeProspectSample(client.id, ORIGIN, { browser: fakeBrowser(dir, calls), fetchResource, seed: 1234 });
  assert.equal(again.slug, result.slug);
  assert.equal(JSON.stringify(readSite(again.slug).content.theme), before);
  assert.equal(listTrash().filter((entry) => entry.slug === result.slug).length, 1);

  // A remake whose page is never drawn: the old pictures and HTML are gone (never attached again), and it says so.
  const failed = await makeProspectSample(client.id, ORIGIN, { browser: fakeBrowser(dir, [], false), fetchResource, seed: 1234 });
  assert.deepEqual(failed.files, []);
  assert.match(failed.problem ?? "", /Υπολογιστής, Κινητό, HTML\.$/);
});

test("a sample carries none of the example's contact, and another specialty gets neutral texts", async (t) => {
  tempWorkspace(t);
  const exampleFakes = ["+302101234567", "+44 7700 900123", "example-papadopoulos", "example_clinic", "example-clinic", "maps.google.com/?cid"];
  // A cardiologist with no phone: no urology text, no phone at all, his specialty in the neutral texts.
  const maria = createClient({ ...ELENI, name: "Δρ. Μαρία Κωνσταντίνου", specialtyId: "Cardiovascular", phone: "", email: "" }).client;
  const cardiology = await makeProspectSample(maria.id, ORIGIN, { browser: null, fetchResource: async () => null, seed: 3 });
  const content = readSite(cardiology.slug).content;
  // A picture's file name is never shown: the neutral drawing «cystoscopy-hero.svg» may stay.
  const text = JSON.stringify(content).replace(/content\/media\/[^"]+/g, "");
  assert.doesNotMatch(text, /ουρολογ|urolog|κυστεοσκ|cystoscop|Ανδρολογ|Andrology/i);
  for (const fake of exampleFakes) assert.ok(!text.includes(fake), fake);
  assert.equal(content.contact.phone, "");
  assert.equal(content.contact.email, null);
  assert.equal(content.contact.mobile, null);
  assert.ok(Object.values(content.contact.socials).every((link) => link === null));
  assert.equal(content.site.header.cta?.href, "/contact");
  assert.deepEqual(
    content.practice?.services.map((service) => service.slug),
    ["examination", "consultation"],
  );
  assert.match(text, /ως καρδιολόγος/);
  assert.match(text, /Η Δρ\. Κωνσταντίνου είναι καρδιολόγος/);

  // The example's own specialty keeps its texts; his phone is his own, and the example's links are still gone.
  const eleni = createClient(ELENI).client;
  const urology = await makeProspectSample(eleni.id, ORIGIN, { browser: null, fetchResource: async () => null, seed: 4 });
  const urologyText = JSON.stringify(readSite(urology.slug).content);
  assert.match(urologyText, /Κυστεοσκόπηση/);
  assert.match(urologyText, /2610 ?123456/);
  for (const fake of exampleFakes) assert.ok(!urologyText.includes(fake), fake);
});

test("«Διαγραφή» of a client: his row, tasks, email log and sample files go; his sites stay", async (t) => {
  const dir = tempWorkspace(t);
  createSite({ slug: "dr-eleni", displayName: "Δρ. Ελένη", source: { kind: "example", name: "doctor" } });
  const client = createClient({ ...ELENI, siteSlug: "dr-eleni" }).client;
  const fetchResource = async () => ({ contentType: "image/jpeg", bytes: new TextEncoder().encode("JPG") });
  const sample = await makeProspectSample(client.id, ORIGIN, { browser: fakeBrowser(dir, []), fetchResource, seed: 9 });
  logClientEmail(client.id, { way: "draft", recipient: client.email, subject: "Δείγμα", ok: true });
  const samples = join(dir, "data", "client-samples", String(client.id));
  assert.ok(existsSync(join(samples, "desktop.png")));

  const request = (origin: string) =>
    new Request(`${ORIGIN}/restoria/api/clients/${client.id}`, { method: "DELETE", headers: { Host: "127.0.0.1:3200", Origin: origin } });
  const params = { params: Promise.resolve({ id: String(client.id) }) };
  assert.equal((await deleteRoute(request("http://evil.test"), params)).status, 403);
  const removed = await deleteRoute(request(ORIGIN), params);
  assert.equal(removed.status, 200);
  assert.throws(() => readClient(client.id), (err: unknown) => err instanceof SiteError && err.status === 404);
  assert.ok(!existsSync(samples));
  const slugs = listSites().map((site) => site.slug);
  assert.ok(slugs.includes("dr-eleni") && slugs.includes(sample.slug));
  assert.equal((await deleteRoute(request(ORIGIN), { params: Promise.resolve({ id: String(client.id) }) })).status, 404);
});

test("without a browser the draft site is still made, and the panel says why there are no files", async (t) => {
  tempWorkspace(t);
  const client = createClient({ ...ELENI, name: "Νίκος Παππάς" }).client;
  const result = await makeProspectSample(client.id, ORIGIN, { browser: null, fetchResource: async () => null, seed: 7 });
  assert.equal(result.slug, "prospect-nikos-pappas");
  assert.deepEqual(result.files, []);
  assert.match(result.problem ?? "", /Chrome ή Microsoft Edge/);
  // UXF2-B8-B (B8-09): it says how to go on.
  assert.match(result.problem ?? "", /Εγκαταστήστε τον Google Chrome ή τον Microsoft Edge και πατήστε ξανά «Δείγμα ιστότοπου»\./);
});

test("a sample needs the specialty, and never replaces a site that is not a sample", async (t) => {
  tempWorkspace(t);
  const noSpecialty = createClient({ ...ELENI, name: "Άννα Λάμπρου", specialtyId: "" }).client;
  await assert.rejects(makeProspectSample(noSpecialty.id, ORIGIN, { browser: null, fetchResource: async () => null }), (err: unknown) => {
    assert.ok(err instanceof SiteError);
    assert.equal(err.details.field, "specialtyId");
    return true;
  });
  // Someone's own site already has the folder name: the sample takes another one, and that site stays.
  createSite({ slug: "prospect-eleni-ioannidou", displayName: "Άλλος ιστότοπος", source: { kind: "example", name: "doctor" } });
  const client = createClient(ELENI).client;
  const result = await makeProspectSample(client.id, ORIGIN, { browser: null, fetchResource: async () => null, seed: 1 });
  assert.equal(result.slug, `prospect-eleni-ioannidou-${client.id}`);
  assert.equal(readSite("prospect-eleni-ioannidou").meta.displayName, "Άλλος ιστότοπος");
});

test("the offline file's reader: this editor and Google Fonts only", async () => {
  const asked: string[] = [];
  const fetchImpl = (async (url: string) => {
    asked.push(url);
    return new Response("x", { headers: { "Content-Type": "text/css; charset=utf-8" } });
  }) as unknown as typeof fetch;
  const read = sampleFetcher(ORIGIN, fetchImpl);
  assert.equal((await read(`${ORIGIN}/a.css`))?.contentType, "text/css");
  assert.ok(await read("https://fonts.gstatic.com/a.woff2"));
  assert.equal(await read("https://tracker.example/a.png"), null);
  assert.deepEqual(asked, [`${ORIGIN}/a.css`, "https://fonts.gstatic.com/a.woff2"]);
});
