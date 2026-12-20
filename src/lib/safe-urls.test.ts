import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import contentJson from "../../content/content.json";
import doctorJson from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { FreeformSection } from "@/components/sections/freeform";
import { MapEmbed } from "@/components/sections/map-embed";
import { ConsentEmbed } from "@/components/shared/consent-embed";
import { buildMapEmbedUrl } from "@/lib/content-resolve";
import { headerCta } from "@/lib/nav";
import { createReaders } from "@/lib/readers";
import { embedSrcFromPaste, hostIsOrUnder, isMediaFilePath, isVideoEmbedUrl, safeAudioEmbedSrc, safeEmbedSrc, safeHref } from "@/lib/safe-urls";
import { parseContent } from "@/lib/schema";
import elMessages from "@/messages/el.json";

/**
 * Content URLs come from the operator's editor, so every one that becomes a link or a frame is
 * checked where it renders (`src/lib/safe-urls.ts`) or where it is typed (`Url` in `schema.ts`).
 * The first half of this file pins the three helpers; the second proves each place that uses
 * them, and that the two example documents still validate and render.
 */

const doctor = createReaders(parseContent(doctorJson), { assertSample: false });

// --- safeHref ---------------------------------------------------------------------------

test("safeHref keeps a site path, an in-page anchor and an http(s), mailto or tel link", () => {
  for (const href of [
    "/",
    "/el/menu",
    "/order?table=4#book",
    "#modal-x",
    "#",
    "https://www.doctoranytime.gr/giatros/example",
    "http://example.gr/x",
    "HTTPS://EXAMPLE.GR/X",
    "mailto:info@example.gr",
    "mailto:info@example.gr?subject=Ραντεβού",
    "tel:+302101234567",
  ]) {
    assert.equal(safeHref(href), href, href);
  }
});

test("safeHref trims the value it returns", () => {
  assert.equal(safeHref("  /el/menu\n"), "/el/menu");
  assert.equal(safeHref(" https://www.doctoranytime.gr/x "), "https://www.doctoranytime.gr/x");
});

test("safeHref refuses javascript:, data: and every other scheme, however it is spelled", () => {
  for (const href of [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "\tjavascript:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "javascript://example.gr/%0Aalert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.gr/x",
    "blob:https://example.gr/1f1f",
    "sms:+302101234567",
    // A chat link is built by the engine from a validated phone number, never typed as a content
    // URL, so it never goes through here — which is why it may be refused.
    "viber://chat?number=%2B302101234567",
    "whatsapp://send?phone=302101234567",
  ]) {
    assert.equal(safeHref(href), undefined, JSON.stringify(href));
  }
});

test("safeHref refuses a protocol-relative link and a relative path with no leading slash", () => {
  for (const href of ["//evil.example", "//evil.example/x", "/\\evil.example", "\\\\evil.example", "/\t/evil.example", "menu", "./menu", "../menu", "?a=1", "evil.example"]) {
    assert.equal(safeHref(href), undefined, JSON.stringify(href));
  }
});

test("safeHref refuses anything that is not a non-empty string", () => {
  for (const value of [undefined, null, "", "   ", 0, 42, true, {}, [], ["/menu"], { href: "/menu" }]) {
    assert.equal(safeHref(value), undefined, JSON.stringify(value));
  }
});

// --- safeEmbedSrc -----------------------------------------------------------------------

/** What a real site embeds: the video players, the Google Maps "Embed a map" code, and the
 * `…/maps?…&output=embed` form the engine and a doctor's stored `embedUrl` use. */
const EMBEDS = [
  "https://www.youtube.com/embed/dQw4w9WgXcQ",
  "https://youtube.com/embed/dQw4w9WgXcQ",
  "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  "https://player.vimeo.com/video/76979871",
  "https://www.google.com/maps/embed?pb=1",
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3144.8!2d23.75",
  "https://www.google.com/maps/embed/v1/place?key=K&q=Athens",
  "https://www.google.com/maps/d/embed?mid=1abc",
  "https://www.google.com/maps/d/u/0/embed?mid=1abc",
  "https://maps.google.com/maps?cid=100000000000000001&output=embed",
  "https://maps.google.com/maps?q=37.9376538,23.7563246&z=16&output=embed",
  "https://www.google.com/maps?q=Athens&output=embed",
];

test("safeEmbedSrc lets through the embeds the sites really use, unchanged", () => {
  for (const url of EMBEDS) assert.equal(safeEmbedSrc(url), url, url);
  assert.equal(safeEmbedSrc("  https://www.youtube.com/embed/x  "), "https://www.youtube.com/embed/x", "trimmed");
});

test("safeEmbedSrc accepts what the engine itself builds", () => {
  const built = [
    buildMapEmbedUrl("https://maps.google.com/?cid=123456789", null),
    buildMapEmbedUrl(null, { lat: 37.9, lng: 23.7 }),
    buildMapEmbedUrl(null, { lat: 37.9, lng: 23.7 }, "Λεωφόρος Συγγρού 100, Αθήνα"),
    buildMapEmbedUrl(doctor.getPresence().googleMaps, doctor.getContact().coords, doctor.getContact().address.full),
    // A privacy-enhanced YouTube player (a freeform video element's embed).
    "https://www.youtube-nocookie.com/embed/aBcDeFgHiJk",
  ];
  for (const url of built) assert.equal(safeEmbedSrc(url), url, String(url));
});

test("safeEmbedSrc refuses a host that is only mentioned, a host that is not listed, and javascript:", () => {
  for (const url of [
    "javascript:alert(1)",
    "https://evil.example/?youtube.com",
    "https://evil.example/youtube.com/embed/x",
    "https://evil.example/https://www.youtube.com/embed/x",
    "https://www.youtube.com.evil.example/embed/x",
    "https://evil-youtube.com/embed/x",
    "https://www.youtube.com@evil.example/embed/x",
    "https://evil.example#www.youtube.com/embed/x",
    "https://cal.com/someone/30min",
    "https://www.doctoranytime.gr/giatros/example",
    "https://www.google.gr/maps/embed?pb=1",
    "data:text/html,<iframe src=https://www.youtube.com/embed/x>",
    "//www.youtube.com/embed/x",
  ]) {
    assert.equal(safeEmbedSrc(url), undefined, url);
  }
});

test("safeEmbedSrc needs https, and no credentials or port", () => {
  assert.equal(safeEmbedSrc("http://www.youtube.com/embed/x"), undefined);
  assert.equal(safeEmbedSrc("http://maps.google.com/maps?cid=1&output=embed"), undefined);
  assert.equal(safeEmbedSrc("https://user:pass@www.youtube.com/embed/x"), undefined);
  assert.equal(safeEmbedSrc("https://www.youtube.com:8443/embed/x"), undefined);
  assert.equal(safeEmbedSrc("https://www.youtube.com:443/embed/x"), "https://www.youtube.com:443/embed/x", "the default port is no port");
});

test("safeEmbedSrc lets a Google host frame only a map: an embed path, or /maps asked for output=embed", () => {
  for (const url of [
    "https://www.google.com/search",
    "https://www.google.com/search?q=x",
    "https://www.google.com/",
    "https://www.google.com/url?q=https://evil.example",
    "https://www.google.com/maps/place/Example+Clinic",
    "https://www.google.com/maps/dir/?api=1&destination=1,2",
    "https://www.google.com/maps/embedded",
    "https://www.google.com/maps/embed/../../search",
    "https://www.google.com/maps/%65mbed?pb=1",
    "https://maps.google.com/maps?q=x",
    "https://maps.google.com/maps?q=x&output=classic",
    "https://maps.google.com/maps/place/x?output=embed",
    "https://maps.google.com/?cid=1&output=embed",
    "https://maps.google.com/maps/d/viewer?mid=1",
  ]) {
    assert.equal(safeEmbedSrc(url), undefined, url);
  }
});

test("safeEmbedSrc refuses anything that is not a non-empty string", () => {
  for (const value of [undefined, null, "", "  ", 7, {}, [], ["https://www.youtube.com/embed/x"]]) {
    assert.equal(safeEmbedSrc(value), undefined, JSON.stringify(value));
  }
});

// --- isVideoEmbedUrl --------------------------------------------------------------------

test("isVideoEmbedUrl is a test of the host, not of the text", () => {
  for (const url of [
    "https://www.youtube.com/embed/x",
    "https://youtu.be/x",
    "https://www.youtube-nocookie.com/embed/x",
    "https://player.vimeo.com/video/1",
    "https://vimeo.com/1",
    // Shaped like a video embed even though `safeEmbedSrc` will not frame it.
    "http://www.youtube.com/embed/x",
  ]) {
    assert.equal(isVideoEmbedUrl(url), true, url);
  }
  for (const url of [
    "https://evil.example/?youtube.com",
    "https://evil.example/youtube.com",
    "https://www.youtube.com.evil.example/x",
    "https://notyoutube.com/embed/x",
    "https://www.google.com/maps/embed?pb=1",
    "javascript://www.youtube.com/%0Aalert(1)",
    "content/media/video/clip.mp4",
    "youtube.com/embed/x",
    "",
    "   ",
  ]) {
    assert.equal(isVideoEmbedUrl(url), false, url);
  }
  assert.equal(isVideoEmbedUrl(undefined), false);
  assert.equal(isVideoEmbedUrl(null), false);
});

// --- the schema: socials and presence are http(s) URLs ----------------------------------

/** The checked-in document as raw JSON with `edit` applied — what an editor would submit. */
function rawWith(edit: (doc: Record<string, any>) => void): unknown {
  const doc = structuredClone(contentJson) as Record<string, any>;
  edit(doc);
  return doc;
}

const URL_FIELDS = [
  "contact.socials.instagram",
  "contact.socials.facebook",
  "contact.socials.tiktok",
  "contact.socials.linkedin",
  "presence.google",
  "presence.googleMaps",
  "presence.doctoranytime",
  "presence.xrysosOdigos",
  "presence.vrisko",
];

/** Sets a dotted path on a raw document. */
function setPath(doc: Record<string, any>, path: string, value: unknown): void {
  const keys = path.split(".");
  const last = keys.pop() as string;
  let node = doc;
  for (const key of keys) node = node[key];
  node[last] = value;
}

test("every social and presence link must be a full http(s) URL — javascript:, data:, ftp: and bare hosts fail the parse", () => {
  for (const path of URL_FIELDS) {
    const leaf = path.split(".").pop() as string;
    for (const bad of [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "ftp://example.gr/x",
      "mailto:info@example.gr",
      "tel:+302101234567",
      "viber://chat?number=%2B302101234567",
      "//example.gr/x",
      "http:example.gr",
      "www.example.gr/x",
      "@handle",
    ]) {
      assert.throws(
        () => parseContent(rawWith((doc) => setPath(doc, path, bad))),
        (err: Error) => err.message.includes(leaf) && err.message.includes("http(s)"),
        `${path} = ${bad}`,
      );
    }
  }
});

test("a social or presence link may still be http:// or https://, or null", () => {
  for (const path of URL_FIELDS) {
    for (const good of ["https://www.example.gr/x?y=1#z", "http://www.example.gr/x", "HTTPS://WWW.EXAMPLE.GR/", null]) {
      assert.doesNotThrow(() => parseContent(rawWith((doc) => setPath(doc, path, good))), `${path} = ${good}`);
    }
  }
});

test("both example documents still validate", () => {
  assert.doesNotThrow(() => parseContent(contentJson));
  assert.doesNotThrow(() => parseContent(doctorJson));
});

// --- rendering: the freeform section and the map section --------------------------------

/** `NextIntlClientProvider` types `children` as required, and `react/no-children-prop` forbids
 * passing it as a prop, so the child goes in as `createElement`'s third argument. */
const IntlProvider = NextIntlClientProvider as unknown as (
  props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode },
) => ReactElement;

/** A component's markup, inside the provider its `useTranslations` calls need. */
function html(node: ReactElement): string {
  return renderToStaticMarkup(createElement(IntlProvider, { locale: "el", messages: elMessages, timeZone: "Europe/Athens" }, node));
}

/**
 * What a component returns for `props`, before anything below it renders — called inside a render so
 * its hooks work. That reaches the iframe inside a click-to-load `ConsentEmbed`, which static markup
 * does not contain.
 */
function treeOf<P extends object>(component: (props: P) => ReactNode, props: P): ReactNode {
  let tree: ReactNode = null;
  function Probe() {
    tree = component(props);
    return null;
  }
  html(createElement(Probe));
  return tree;
}

/** Every element of a tree that `match` accepts. Plain (hook-free) function components are called to
 * see what they draw; `ConsentEmbed` is not, so the iframe it would reveal stays in its `children`. */
function findAll(node: ReactNode, match: (el: ReactElement<Record<string, unknown>>) => boolean): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap((child) => findAll(child, match));
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  const own = match(node) ? [node] : [];
  if (typeof node.type === "function" && node.type !== ConsentEmbed) {
    return [...own, ...findAll((node.type as (props: unknown) => ReactNode)(node.props), match)];
  }
  return [...own, ...findAll(node.props.children as ReactNode, match)];
}

/** The props of a freeform section holding one element. */
function freeformOf(type: string, props: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return { props: { elements: [{ id: "el-1", type, props, ...extra }] }, mediaUrl: doctor.mediaUrl };
}

/** That section, drawn. */
function freeformTree(type: string, props: Record<string, unknown>, extra: Record<string, unknown> = {}): ReactNode {
  return treeOf(FreeformSection, freeformOf(type, props, extra));
}

const hrefsIn = (tree: ReactNode) => findAll(tree, (el) => el.type === "a").map((el) => el.props.href);
const framesIn = (tree: ReactNode) => findAll(tree, (el) => el.type === "iframe").map((el) => el.props.src);
const videosIn = (tree: ReactNode) => findAll(tree, (el) => el.type === "video").map((el) => el.props.src);

test("freeform: a button or link keeps a site path, an anchor and an http(s), mailto or tel href", () => {
  for (const type of ["button", "link"]) {
    for (const href of ["#booking", "https://www.doctoranytime.gr/x", "mailto:info@example.gr", "tel:+302101234567"]) {
      assert.deepEqual(hrefsIn(freeformTree(type, { label: "Κράτηση", href })), [href], `${type} ${href}`);
    }
    // A site path goes through the locale-aware Link (audit 38 BUILD-02), so the drawn anchor carries the language.
    for (const href of ["/menu", "/el/menu"]) {
      const markup = html(createElement(FreeformSection, freeformOf(type, { label: "Κράτηση", href })));
      assert.match(markup, /href="\/el\/menu"/, `${type} ${href}`);
    }
  }
});

test("freeform: a button or link with a javascript:, data: or protocol-relative href draws nothing", () => {
  for (const type of ["button", "link"]) {
    for (const href of ["javascript:alert(1)", " javascript:alert(1)", "data:text/html,x", "vbscript:x", "//evil.example", "/\\evil.example", 42, undefined]) {
      assert.deepEqual(hrefsIn(freeformTree(type, { label: "Κράτηση", href })), [], `${type} ${String(href)}`);
      const markup = html(createElement(FreeformSection, freeformOf(type, { label: "Κράτηση", href })));
      assert.ok(!markup.includes("Κράτηση"), `${type} ${String(href)}: no label without a link`);
    }
  }
});

test("freeform: a modal button links to its block's anchor whatever href it also carries", () => {
  const tree = freeformTree("button", { label: "Κράτηση", href: "javascript:alert(1)" }, { modalBlockId: "booking-modal" });
  assert.deepEqual(hrefsIn(tree), ["#modal-booking-modal"]);
});

test("freeform video: a YouTube or Vimeo embed is framed as authored", () => {
  for (const url of ["https://www.youtube.com/embed/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/x", "https://player.vimeo.com/video/76979871"]) {
    assert.deepEqual(framesIn(freeformTree("video", { url })), [url], url);
  }
});

test("freeform video: a host that is only mentioned in the URL is not framed", () => {
  for (const url of ["https://evil.example/?youtube.com", "https://evil.example/vimeo.com/1", "https://www.youtube.com.evil.example/embed/x"]) {
    const tree = freeformTree("video", { url });
    assert.deepEqual(framesIn(tree), [], url);
    // It is not a video embed, so it falls to the uploaded-file branch: a same-origin /media/ URL, never the operator's host.
    for (const src of videosIn(tree)) assert.match(String(src), /^\/media\//, url);
  }
});

test("freeform video: a video-host URL that is not https, or carries credentials, draws nothing", () => {
  for (const url of ["http://www.youtube.com/embed/x", "https://user:pass@www.youtube.com/embed/x", "https://player.vimeo.com:8443/video/1"]) {
    const tree = freeformTree("video", { url });
    assert.deepEqual(framesIn(tree), [], url);
    assert.deepEqual(videosIn(tree), [], url);
  }
});

test("freeform video: an uploaded file still plays, from the media mirror", () => {
  const tree = freeformTree("video", { url: "content/media/video/tour.mp4" });
  assert.deepEqual(framesIn(tree), []);
  assert.deepEqual(videosIn(tree), ["/media/video/tour.mp4"]);
});

test("freeform map: an allow-listed Google Maps embed is framed as authored", () => {
  for (const embedUrl of [
    "https://www.google.com/maps/embed?pb=!1m18!1m12",
    "https://maps.google.com/maps?cid=100000000000000001&output=embed",
    "https://maps.google.com/maps?q=Athens&z=16&output=embed",
  ]) {
    assert.deepEqual(framesIn(freeformTree("map", { embedUrl })), [embedUrl], embedUrl);
  }
});

test("freeform map: any other URL draws no map", () => {
  for (const embedUrl of [
    "https://www.google.com/search?q=x",
    "https://maps.google.com/maps?q=x",
    "https://evil.example/maps/embed",
    "https://evil.example/?www.google.com/maps/embed",
    "http://www.google.com/maps/embed?pb=1",
    "javascript:alert(1)",
    "<iframe src=\"https://www.google.com/maps/embed?pb=1\"></iframe>",
    "",
    42,
    undefined,
  ]) {
    assert.deepEqual(framesIn(freeformTree("map", { embedUrl })), [], String(embedUrl));
  }
});

test("map-embed: an allow-listed embedUrl wins; an unsafe one is ignored and the map derived from the facts shows", () => {
  const facts = { googleMapsUrl: "https://www.google.com/maps?cid=1234567890123456789", coords: { lat: 37.9, lng: 23.7 }, addressQuery: "Οδός 1, Αθήνα" };
  const derived = "https://maps.google.com/maps?cid=1234567890123456789&output=embed";
  const srcOf = (embedUrl: unknown) => framesIn(treeOf(MapEmbed, { ...facts, embedUrl: embedUrl as string, requireConsent: true }));

  const pasted = "https://www.google.com/maps/embed?pb=!1m18!1m12";
  assert.deepEqual(srcOf(pasted), [pasted]);
  const cid = "https://maps.google.com/maps?cid=100000000000000001&output=embed";
  assert.deepEqual(srcOf(cid), [cid], "the doctor's stored cid embed is kept, not degraded to the derived one");
  for (const unsafe of ["https://evil.example/x", "javascript:alert(1)", "https://www.google.com/search?q=x", "https://maps.google.com/maps?q=x", "http://www.google.com/maps/embed?pb=1", 7]) {
    assert.deepEqual(srcOf(unsafe), [derived], String(unsafe));
  }
  assert.deepEqual(srcOf(""), [derived]);
  assert.deepEqual(srcOf(undefined), [derived]);
});

test("map-embed: an unsafe embedUrl with nothing to derive a map from draws nothing at all", () => {
  for (const embedUrl of ["https://evil.example/x", "javascript:alert(1)"]) {
    assert.equal(html(createElement(MapEmbed, { googleMapsUrl: null, coords: null, addressQuery: "", embedUrl })), "", embedUrl);
  }
});

// --- the other links that come from the editor as any string ----------------------------

test("the header CTA's href goes through safeHref: an unsafe link is no button", () => {
  const cta = (href: string) => headerCta({ label: { el: "Ραντεβού", en: "Book" }, href }, "el");
  assert.equal(cta("javascript:alert(1)"), null);
  assert.equal(cta("data:text/html,x"), null);
  assert.equal(cta("//evil.example"), null);
  assert.equal(cta("order"), null, "a relative path needs its leading slash");
  assert.deepEqual(cta("/order"), { label: "Ραντεβού", href: "/order", external: false });
  assert.deepEqual(cta("#book"), { label: "Ραντεβού", href: "#book", external: false });
  assert.deepEqual(cta("tel:+302101234567"), { label: "Ραντεβού", href: "tel:+302101234567", external: false });
  assert.deepEqual(cta("https://www.doctoranytime.gr/x"), { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true });
});

test("the announcement keeps a safe link and drops an unsafe one, message and all else untouched", () => {
  const announcementWith = (link: string | null) =>
    createReaders(
      parseContent(rawWith((doc) => {
        doc.announcement = { enabled: true, message: { el: "Κλειστά 25/12", en: "Closed 25/12" }, link, showUntil: null };
      })),
      { assertSample: false },
    ).getAnnouncement("en");
  // `tone` and `showFrom` (plan 34) are not stored here, so they read as their defaults.
  const defaults = { tone: "info", showFrom: null };
  for (const link of ["/faq", "https://www.doctoranytime.gr/x", "mailto:info@example.gr", "tel:+302101234567", "#faq"]) {
    assert.deepEqual(announcementWith(link), { message: "Closed 25/12", link, showUntil: null, ...defaults }, link);
  }
  for (const link of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "offers"]) {
    assert.deepEqual(announcementWith(link), { message: "Closed 25/12", link: null, showUntil: null, ...defaults }, link);
  }
  assert.deepEqual(announcementWith(null), { message: "Closed 25/12", link: null, showUntil: null, ...defaults });
});


// --- the two example documents ----------------------------------------------------------

/** Every non-empty string value under a key named `href` or `embedUrl`, anywhere in a raw document ("" is a legal unset link). */
function linkValues(node: unknown, found: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((child) => linkValues(child, found));
  else if (node !== null && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      if ((key === "href" || key === "embedUrl") && typeof value === "string") {
        if (value !== "") found.push(value);
      } else linkValues(value, found);
    }
  }
  return found;
}

test("every link and embed the live and doctor example documents carry passes the gates it renders through", () => {
  for (const [name, raw] of [["live", contentJson], ["doctor", doctorJson]] as const) {
    const readers = createReaders(parseContent(raw), { assertSample: false });
    const { social } = readers.getContactFacts();
    const outbound = [...Object.values(readers.getPresence()), ...Object.values(social)].filter((url): url is string => Boolean(url));
    assert.ok(outbound.length > 0, `${name}: fixture has outbound links`);
    for (const url of outbound) assert.match(url, /^https?:\/\//, `${name}: ${url}`);
    for (const value of linkValues(raw)) assert.equal(safeHref(value), value, `${name}: href ${value}`);
    const announcement = readers.getAnnouncement("el");
    if (announcement?.link) assert.equal(safeHref(announcement.link), announcement.link, `${name}: announcement`);
  }
  // The map it renders: the doctor's derived `cid` embed.
  const doctorMap = buildMapEmbedUrl(doctor.getPresence().googleMaps, doctor.getContact().coords, doctor.getContact().address.full);
  assert.equal(safeEmbedSrc(doctorMap), doctorMap);
});

test("freeform video: only a media-library path plays as a file; any other address draws nothing (audit 38 FREE-7)", () => {
  for (const url of ["https://evil.example/x.mp4", "javascript:alert(1)", "videos/clip.mp4", "//evil.example/x.mp4", "content/media/", "content\\media\\x.mp4"]) {
    const tree = freeformTree("video", { url });
    assert.deepEqual(videosIn(tree), [], url);
    assert.deepEqual(framesIn(tree), [], url);
  }
  assert.deepEqual(videosIn(freeformTree("video", { url: "/images/video/intro.mp4" })), ["/images/video/intro.mp4"]);
});

test("isMediaFilePath: a library path or a site path, no scheme, no other host", () => {
  for (const value of ["content/media/clip.mp4", "/images/video/intro.mp4", " content/media/a.webm "]) assert.equal(isMediaFilePath(value), true, value);
  for (const value of ["", "   ", "clip.mp4", "https://x.gr/a.mp4", "//x.gr/a.mp4", "/\\x.gr/a", "javascript:alert(1)", "content/media/", null, 5]) {
    assert.equal(isMediaFilePath(value), false, String(value));
  }
});

test("embedSrcFromPaste: a pasted iframe snippet keeps only its src; any other text is unchanged", () => {
  const snippet = '<iframe src="https://www.google.com/maps/embed?pb=!1m18&amp;x=1" width="600" height="450" style="border:0;" loading="lazy"></iframe>';
  assert.equal(embedSrcFromPaste(snippet), "https://www.google.com/maps/embed?pb=!1m18&x=1");
  assert.equal(embedSrcFromPaste("<IFRAME width=1 SRC='https://player.vimeo.com/video/1'></IFRAME>"), "https://player.vimeo.com/video/1");
  assert.equal(embedSrcFromPaste('<iframe width="600"></iframe>'), '<iframe width="600"></iframe>');
  for (const text of ["https://www.google.com/maps/embed?pb=x", "javascript:alert(1)", "", "plain text"]) assert.equal(embedSrcFromPaste(text), text);
  assert.equal(safeEmbedSrc(embedSrcFromPaste(snippet)), "https://www.google.com/maps/embed?pb=!1m18&x=1");
});

test("look-alike hosts are refused by every embed gate: video, map and audio", () => {
  const lookAlikes = [
    "https://www.youtube.com.evil.example/embed/abcdefghijk",
    "https://www.youtube.com@evil.example/embed/abcdefghijk",
    "https://www.youtube.com./embed/abcdefghijk",
    "https://www.youtube.com:8443/embed/abcdefghijk",
    "https://xn--youtub-w2a.com/embed/abcdefghijk",
    "https://www.youтube.com/embed/abcdefghijk",
    "https://youtube.com.evil.example/",
    "https://player.vimeo.com.evil.example/video/1",
    "https://evilvimeo.com/video/1",
    "https://www.google.com.evil.example/maps/embed?pb=x",
    "https://evil.example/?https://www.youtube.com/embed/abcdefghijk",
    "https://evil.example/www.youtube.com/embed/abcdefghijk",
  ];
  for (const src of lookAlikes) {
    assert.equal(safeEmbedSrc(src), undefined, src);
    // `isVideoEmbedUrl` is only the shape test (it says nothing of a port: `safeEmbedSrc` refuses that), so a host is all it judges.
    if (!/:\d+\//.test(src)) assert.equal(isVideoEmbedUrl(src), false, src);
  }
  for (const src of [
    "https://open.spotify.com.evil.example/embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://open.spotify.com./embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://xn--open-spotify-9pc.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://embed.podcasts.apple.com.evil.example/gr/podcast/x/id1234567890",
    "https://w.soundcloud.com.evil.example/player/?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fb",
  ]) {
    assert.equal(safeAudioEmbedSrc(src), undefined, src);
  }
  assert.equal(safeEmbedSrc("https://www.youtube.com/embed/abcdefghijk"), "https://www.youtube.com/embed/abcdefghijk", "the real host still passes");
  assert.equal(safeAudioEmbedSrc("https://open.spotify.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk"), "https://open.spotify.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk");
  assert.equal(hostIsOrUnder("www.youtube.com.", "youtube.com"), false);
});
