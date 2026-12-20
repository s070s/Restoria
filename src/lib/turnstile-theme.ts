/**
 * RS-TURNSTILE-THEME: which Turnstile theme matches the page. Turnstile's own "auto" follows the device's
 * `prefers-color-scheme`, but a site's colours only follow it where its palette defines dark values, so a
 * light page on a dark-mode phone got a dark widget. The widget is given the theme of the page's real background.
 */

type TurnstileTheme = "light" | "dark";

/** Perceived lightness (0..1) below which a background counts as dark. */
const DARK_BELOW_LUMA = 0.5;
/** The same cut-off on the OKLab/OKLCH lightness scale, where mid grey sits higher. */
const DARK_BELOW_OK_LIGHTNESS = 0.6;
/** The same cut-off on the CIE lab/lch lightness scale (0..100): mid grey rgb(128,128,128). */
const DARK_BELOW_LAB_LIGHTNESS = 53.6;

const NUMBER = /-?\d*\.?\d+(?:e-?\d+)?%?/gi;

function numbersIn(args: string): number[] {
  return (args.match(NUMBER) ?? []).map((text) => (text.endsWith("%") ? parseFloat(text) / 100 : parseFloat(text)));
}

function lumaOf(red: number, green: number, blue: number): number {
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Splits `a b c / alpha` or `a, b, c, alpha` into its channels and alpha (1 when absent). */
function channelsAndAlpha(args: string): { channels: number[]; alpha: number } {
  const [channelPart, alphaPart] = args.split("/");
  const channels = numbersIn(channelPart);
  const alpha = alphaPart !== undefined ? numbersIn(alphaPart)[0] : channels[3];
  return { channels, alpha: alpha ?? 1 };
}

/** First number of a channel list as written, so `50%` and `50` both read 50 (CSS lab/lch lightness is 0..100). */
function firstRawNumber(channelPart: string): number {
  const first = channelPart.match(NUMBER)?.[0];
  return first === undefined ? Number.NaN : parseFloat(first);
}

/**
 * Lightness (0..1) of a CSS colour string as Chrome's `getComputedStyle` reports it (`rgb()`, `rgba()`,
 * `color(srgb …)`, `oklab()`, `oklch()`, `lab()`, `lch()`), plus whether it is see-through.
 * `null` when the string is not one of those.
 */
function parseBackground(css: string): { dark: boolean; alpha: number } | null {
  const text = css.trim().toLowerCase();
  const call = /^([a-z]+)\((.*)\)$/.exec(text);
  if (!call) return null;
  const [, name, args] = call;
  if (name === "rgb" || name === "rgba") {
    const { channels, alpha } = channelsAndAlpha(args);
    if (channels.length < 3) return null;
    const [red, green, blue] = channels.map((value, index) => (index < 3 ? value / 255 : value));
    return { dark: lumaOf(red, green, blue) < DARK_BELOW_LUMA, alpha };
  }
  // `color(srgb-linear …)` and other spaces are not sRGB: only the exact `srgb` keyword matches.
  if (name === "color" && /^srgb\s/.test(args.trim())) {
    const { channels, alpha } = channelsAndAlpha(args.trim().replace(/^srgb\s+/, ""));
    if (channels.length < 3) return null;
    return { dark: lumaOf(channels[0], channels[1], channels[2]) < DARK_BELOW_LUMA, alpha };
  }
  if (name === "oklab" || name === "oklch") {
    const { channels, alpha } = channelsAndAlpha(args);
    if (channels.length < 1 || Number.isNaN(channels[0])) return null;
    return { dark: channels[0] < DARK_BELOW_OK_LIGHTNESS, alpha };
  }
  if (name === "lab" || name === "lch") {
    const lightness = firstRawNumber(args.split("/")[0]);
    if (Number.isNaN(lightness)) return null;
    return { dark: lightness < DARK_BELOW_LAB_LIGHTNESS, alpha: channelsAndAlpha(args).alpha };
  }
  return null;
}

/**
 * The theme for a background colour string: "dark" only for a clearly dark, mostly opaque colour;
 * transparent, unparseable or unknown → "light".
 *
 * Test seam: the pure colour rule of `pageTurnstileTheme`, which needs a DOM to walk the ancestors; the tests feed it the
 * colour strings a browser reports.
 */
export function turnstileThemeFor(background: string): TurnstileTheme {
  const parsed = parseBackground(background);
  if (!parsed || parsed.alpha < 0.5) return "light";
  return parsed.dark ? "dark" : "light";
}

/**
 * The theme of the widget's own surroundings: the first background, walking from the container up through its
 * ancestors, that is mostly opaque; none found → "light".
 */
export function pageTurnstileTheme(container: HTMLElement | null): TurnstileTheme {
  for (let element: HTMLElement | null = container; element; element = element.parentElement) {
    const parsed = parseBackground(getComputedStyle(element).backgroundColor);
    if (parsed && parsed.alpha >= 0.5) return parsed.dark ? "dark" : "light";
  }
  return "light";
}
