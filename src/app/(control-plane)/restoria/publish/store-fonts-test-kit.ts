/**
 * A fake Google Fonts for the tests of the font store (`store-fonts.test.ts`, `upgrade.test.ts`): the CSS API
 * answers each weight asked with one file on the font host (a variable family's way), and the font host serves a
 * small woff2 file that names the OFL (`fakeWoff2`). No network.
 */
import { fakeWoff2 } from "./font-license-test-kit";
import type { HttpFetch } from "./http";

/** The fake font host's address; each family's file adds its name. */
export const FAKE_FONT_FILE_URL = "https://fonts.gstatic.com/l/font?kit=fake";

export interface FakeGoogleFonts {
  readonly fetch: HttpFetch;
  /** Every address asked, in order. */
  readonly calls: string[];
  /** The request headers of every call, in order. */
  readonly headers: Headers[];
  /** `false`: every request fails, as on a PC with no connection. */
  online: boolean;
}

/** The CSS API's answer for `family` (`Manrope:wght@300;400;700`, `EB Garamond:wght@400..800` or a plain name). */
function cssAnswer(family: string): string {
  const [name, axis] = family.split(":wght@");
  const weights = axis === undefined ? ["400"] : axis.split(";").map((weight) => weight.replace("..", " "));
  const file = `${FAKE_FONT_FILE_URL}&family=${encodeURIComponent(name)}`;
  return weights
    .map((weight) => `@font-face {\n  font-family: '${name}';\n  font-style: normal;\n  font-weight: ${weight};\n  src: url(${file}) format('woff2');\n}\n`)
    .join("");
}

export function fakeGoogleFonts(fileBody: string | Uint8Array = fakeWoff2()): FakeGoogleFonts {
  const fake: FakeGoogleFonts = {
    calls: [],
    headers: [],
    online: true,
    fetch: async (url, init) => {
      fake.calls.push(url);
      fake.headers.push(new Headers(init.headers));
      if (!fake.online) throw new TypeError("fetch failed");
      if (url.startsWith(FAKE_FONT_FILE_URL)) return new Response(typeof fileBody === "string" ? fileBody : new Uint8Array(fileBody));
      const family = new URL(url).searchParams.get("family") ?? "";
      return new Response(cssAnswer(family), { headers: { "content-type": "text/css; charset=utf-8" } });
    },
  };
  return fake;
}
