/**
 * Renders the per-locale share cards (og:image / twitter:image): one 1200x630
 * PNG per locale, `og-<locale>.png`, next to the content's other media.
 *
 *   npm run og:generate                                             the active document
 *   npm run og:generate -- content/examples/doctor.content.json     an example
 *
 * Developer-run, results committed. Nothing here runs in the build and nothing
 * is fetched at build or request time: the PNGs are ordinary media files that
 * `pages[].seo.ogImage` points at. Run it again after the logo, the name, the
 * brand line, the fonts or the palette change, and LOOK at the result.
 *
 * What it reads, from the document only: the name and brand line per locale
 * (`identity.name`, `identity.brandLine`), the mark (`identity.logo`; an SVG or a
 * raster; none = a text-only card), the locality (`contact.address`), the
 * colours (`theme.tokens`, light values) and the two typefaces
 * (`theme.fonts.heading` / `.body`). Where the document is silent the card is
 * plain: white paper, near-black ink, and an accent taken from the mark itself.
 *
 * Where it writes: `<document's media folder>/og-<locale>.png`, i.e.
 * `content/media/` for `content/content.json` and
 * `content/examples/<name>/media/` for `content/examples/<name>.content.json`.
 * It then prints the value for the home page's `seo.ogImage`: the DEFAULT
 * locale's card. `ogImage` is one string, so the layout serves every other
 * locale the twin whose `-<default locale>` suffix is swapped
 * (`ogImageForLocale()` in `src/lib/schema.ts`): `og-el.png` -> `og-en.png`.
 *
 * How: `ImageResponse` from `next/og` (satori + resvg, bundled with Next, so no
 * dependency) lays out plain element objects and returns the PNG. The fonts are
 * fetched as TTF from the Google Fonts CSS API (free, no key): satori cannot
 * read WOFF2, and a request WITHOUT a browser User-Agent is answered with
 * `format('truetype')`. `text=` limits the download to the glyphs the cards
 * print. Only `source: "google"` families can be fetched; any other typeface —
 * a font the engine carries itself (Unageo, `src/lib/bundled-fonts.ts`: Google
 * does not have it) included — is replaced by Manrope, with a note.
 *
 * Composition: centre-weighted (mark and name in the middle 630 px), so the
 * square crop some apps take still keeps them.
 *
 * Run through tsx (like the other scripts) for the locale set, which is code:
 * `src/i18n/routing.ts`.
 */
import { existsSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as nextOg from "next/og.js";
import { routing } from "../src/i18n/routing.ts";
import { localizedAddress } from "../src/lib/address.ts";
import { bundledFont } from "../src/lib/bundled-fonts.ts";

// `next/og.js` is CommonJS (a re-export of dist/server/og/image-response): the named export
// is found by Node's CJS lexer on most versions, `default` covers the rest.
const ImageResponse = nextOg.ImageResponse ?? nextOg.default?.ImageResponse;
if (!ImageResponse) throw new Error("next/og does not export ImageResponse");

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WIDTH = 1200;
const HEIGHT = 630;
const MEDIA_PREFIX = "content/media/";

const documentPath = resolve(ROOT, process.argv[2] ?? "content/content.json");
if (!existsSync(documentPath)) throw new Error(`no such content document: ${documentPath}`);
const content = JSON.parse(readFileSync(documentPath, "utf8"));
const { identity, contact, theme } = content;

/** `content/examples/<name>.content.json` keeps its media in `content/examples/<name>/media/`; any other document beside `media/`. */
function mediaDirOf(file) {
  const name = basename(file);
  return name.endsWith(".content.json") && basename(dirname(file)) === "examples"
    ? join(dirname(file), name.slice(0, -".content.json".length), "media")
    : join(dirname(file), "media");
}
const MEDIA_DIR = mediaDirOf(documentPath);

// --- colours -------------------------------------------------------------------

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const token = (name) => {
  const value = theme?.tokens?.[name]?.light;
  return typeof value === "string" && HEX.test(value.trim()) ? value.trim() : null;
};
const rgb = (hex) => {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
};
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// --- the mark ------------------------------------------------------------------

/** The logo as `{ src, width, height, fills }`, or null when the document has none / it cannot be read. */
function loadMark() {
  if (!identity.logo || !identity.logo.startsWith(MEDIA_PREFIX)) return null;
  const file = join(MEDIA_DIR, identity.logo.slice(MEDIA_PREFIX.length));
  if (!existsSync(file)) {
    console.warn(`identity.logo ${identity.logo}: no file at ${relative(ROOT, file)}: a text-only card`);
    return null;
  }
  const extension = file.split(".").pop().toLowerCase();
  const height = 232;
  if (extension === "svg") {
    const svg = readFileSync(file, "utf8");
    const box = /viewBox="\s*[\d.+-]+[\s,]+[\d.+-]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
    if (!box) {
      console.warn(`${identity.logo}: no viewBox: a text-only card`);
      return null;
    }
    const fills = [...svg.matchAll(/fill\s*[=:]\s*"?\s*(#[0-9a-f]{3,8}|black|white|currentColor)\b/gi)].map((m) => m[1].toLowerCase());
    return { svg, extension, height, width: Math.round((height * Number(box[1])) / Number(box[2])), fills };
  }
  if (["png", "jpg", "jpeg", "webp"].includes(extension)) {
    // A raster mark needs its size: read it from the PNG header; anything else is drawn square.
    const bytes = readFileSync(file);
    const isPng = bytes.subarray(1, 4).toString("latin1") === "PNG";
    const ratio = isPng ? bytes.readUInt32BE(16) / bytes.readUInt32BE(20) : 1;
    const mime = extension === "jpg" ? "jpeg" : extension;
    return { extension, height, width: Math.round(height * ratio), src: `data:image/${mime};base64,${bytes.toString("base64")}`, fills: [] };
  }
  console.warn(`${identity.logo}: not an SVG or a raster: a text-only card`);
  return null;
}
const mark = loadMark();

const BLACK = new Set(["#000", "#000000", "black", "currentcolor"]);
/** The accent: the theme's --primary, else the mark's own first colour that is neither black nor white, else a calm teal. */
const ACCENT =
  token("--primary") ?? mark?.fills.find((fill) => HEX.test(fill) && !BLACK.has(fill) && !["#fff", "#ffffff", "white"].includes(fill)) ?? "#0f766e";

// A light theme lends its own paper and ink; a dark one would make a dark card, so the card keeps a
// light one whatever the site does.
const themeBackground = token("--background");
const lightTheme = themeBackground && luminance(themeBackground) > 0.75;
const PAPER = lightTheme ? themeBackground : "#ffffff";
const INK = lightTheme && token("--foreground") && contrast(token("--foreground"), PAPER) >= 7 ? token("--foreground") : "#1a1b1d";
const MUTED = lightTheme && token("--muted-foreground") && contrast(token("--muted-foreground"), PAPER) >= 4.5 ? token("--muted-foreground") : "#5f6368";

/** The mark as a data URI. A plain black mark takes the accent; a coloured one keeps its own colours. */
function markSource() {
  if (!mark) return null;
  if (mark.extension !== "svg") return mark.src;
  const onlyBlack = mark.fills.length > 0 && mark.fills.every((fill) => BLACK.has(fill));
  const svg = mark.svg
    .replace(/<\?xml[^>]*\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<sodipodi:namedview[\s\S]*?<\/sodipodi:namedview>/g, "");
  const painted = onlyBlack ? svg.replace(/fill(\s*[=:]\s*"?\s*)(?:#000000|#000|black|currentColor)/gi, `fill$1${ACCENT}`) : svg;
  return `data:image/svg+xml;base64,${Buffer.from(painted).toString("base64")}`;
}

// --- texts ---------------------------------------------------------------------

const pick = (pair, locale) => (pair && (pair[locale] || pair.el)) || "";
/**
 * "area, city" as written, in the card's language (the address's English parts on the English card, plan 42);
 * Greek text is only printed on the Greek card, an English card needs a Latin one.
 */
function locality(locale) {
  const address = contact?.address ? localizedAddress(contact.address, locale) : null;
  if (!address?.area) return "";
  const written = [address.area, address.city].filter(Boolean).join(", ");
  return locale === "el" || !/[^ -ɏ]/.test(written) ? written : "";
}
const texts = Object.fromEntries(
  routing.locales.map((locale) => [
    locale,
    { name: pick(identity.name, locale), line: pick(identity.brandLine, locale), place: locality(locale) },
  ]),
);

// --- fonts ---------------------------------------------------------------------

/** One typeface of the document as `{ family, weight }`: the weight nearest to `wanted` among the ones it declares. */
function typeface(role, wanted) {
  const font = theme?.fonts?.[role];
  if (font?.source === "google" && font.family && !bundledFont(font.family.trim())) {
    const weights = font.weights?.length ? font.weights : [wanted];
    return { family: font.family, weight: weights.reduce((best, w) => (Math.abs(w - wanted) < Math.abs(best - wanted) ? w : best)) };
  }
  if (font?.family) console.warn(`theme.fonts.${role} (${font.family}) is not a Google font: the card uses Manrope`);
  return { family: "Manrope", weight: wanted };
}
const HEADING = typeface("heading", 700);
const BODY = typeface("body", 400);

/** A TTF of `family` at `weight`, subset to `glyphs`, as a satori font entry named `label`. */
async function loadFont(label, { family, weight }, glyphs) {
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}:wght@${weight}&text=${encodeURIComponent(glyphs)}`;
  // No browser User-Agent on purpose: a browser one is answered with WOFF2, which satori cannot read.
  const css = await fetch(url, { headers: { "User-Agent": "og-generator" } }).then((res) => {
    if (!res.ok) throw new Error(`Google Fonts CSS for ${family} ${weight}: HTTP ${res.status}`);
    return res.text();
  });
  const face = /src:\s*url\(([^)]+)\)\s*format\('truetype'\)/.exec(css);
  if (!face) throw new Error(`${family} ${weight}: no truetype face in the Google Fonts answer`);
  const res = await fetch(face[1]);
  if (!res.ok) throw new Error(`${family} ${weight}: HTTP ${res.status}`);
  return { name: label, data: await res.arrayBuffer(), weight, style: "normal" };
}

// --- the card ------------------------------------------------------------------

/** A satori node: a plain `{ type, props }` object (no JSX in a .mjs script). */
const node = (type, props, children) => ({ type, props: { ...props, ...(children === undefined ? {} : { children }) } });

function card({ name, line, place }, markSrc) {
  const centred = { display: "flex", justifyContent: "center", textAlign: "center" };
  return node(
    "div",
    { style: { width: WIDTH, height: HEIGHT, display: "flex", flexDirection: "column", background: PAPER, fontFamily: "Body" } },
    [
      node("div", { style: { width: WIDTH, height: 14, background: ACCENT } }),
      node(
        "div",
        { style: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", paddingBottom: 6 } },
        [
          markSrc ? node("img", { src: markSrc, width: mark.width, height: mark.height, style: { marginBottom: 30 } }) : null,
          node("div", { style: { ...centred, fontFamily: "Heading", fontSize: 64, fontWeight: HEADING.weight, lineHeight: 1.1, letterSpacing: -0.5, color: INK } }, name),
          node("div", { style: { width: 76, height: 5, marginTop: 26, borderRadius: 3, background: ACCENT } }),
          line ? node("div", { style: { ...centred, marginTop: 24, fontSize: 34, fontWeight: BODY.weight, lineHeight: 1.2, letterSpacing: 0.4, color: MUTED } }, line) : null,
          place ? node("div", { style: { ...centred, marginTop: 10, fontSize: 26, fontWeight: BODY.weight, lineHeight: 1.2, letterSpacing: 0.4, color: MUTED } }, place) : null,
        ].filter(Boolean),
      ),
    ],
  );
}

const glyphsOf = (select) => [...new Set(Object.values(texts).flatMap((t) => [...`${select(t)} `]))].join("");
const fonts = await Promise.all([
  loadFont("Heading", HEADING, glyphsOf((t) => t.name)),
  loadFont("Body", BODY, glyphsOf((t) => `${t.line}${t.place}`)),
]);

const markSrc = markSource();
for (const locale of routing.locales) {
  if (!texts[locale].name) throw new Error(`identity.name has no text for "${locale}"`);
  const response = new ImageResponse(card(texts[locale], markSrc), { width: WIDTH, height: HEIGHT, fonts });
  const png = Buffer.from(await response.arrayBuffer());
  const file = join(MEDIA_DIR, `og-${locale}.png`);
  await writeFile(file, png);
  console.log(`${relative(ROOT, file)}  ${WIDTH}x${HEIGHT}  ${(png.length / 1024).toFixed(1)} KB  ${JSON.stringify(texts[locale].name)}`);
}
console.log(`\nAccent ${ACCENT}, paper ${PAPER}, ink ${INK}.`);
console.log(`Set the home page's seo.ogImage to "${MEDIA_PREFIX}og-${routing.defaultLocale}.png": the other locales read their own twin.`);
