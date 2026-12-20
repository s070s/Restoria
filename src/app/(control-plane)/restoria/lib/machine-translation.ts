/**
 * «Αυτόματη μετάφραση» of the local editor (todo p27-04; provider decided in todo h06-06, plan 06 §3.2): the Greek
 * texts the editor sends are translated to English by a LibreTranslate server the Owner runs on this computer —
 * open source, no account, no key, no cost. Its address is `LIBRETRANSLATE_URL` in `.env` (for example
 * `http://127.0.0.1:5000`). Not set or not answering, the route says so and the editor tells the person to type
 * the English by hand: the manual path is the required fallback, not an error.
 *
 * The route writes nothing; the editor applies the answer as one undoable step and marks every filled field for
 * review (`src/lib/translation-review.ts`).
 */
import type { ControlPlaneEnv } from "./access-gate";
import { isRecord } from "./is-record";
import { json, readJson } from "./route-guards";

/** Most texts one request may carry, and the longest text: a whole site's texts fit, a runaway request does not. */
const MAX_TEXTS = 1000;
export const MAX_TEXT_LENGTH = 10_000;
/** Largest request body: the texts above, as JSON. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;
/** Texts sent to LibreTranslate per call: a slow computer answers each batch well inside the timeout. */
export const BATCH_SIZE = 50;
/** How long one batch may take before the translation is given up. */
export const BATCH_TIMEOUT_MS = 60_000;

interface MachineTranslationDeps {
  fetch: typeof fetch;
  env: ControlPlaneEnv;
}

/** The `…/translate` endpoint from `LIBRETRANSLATE_URL`, or `null` when it is unset or not an http(s) address. */
export function libreTranslateEndpoint(env: ControlPlaneEnv): string | null {
  const configured = env.LIBRETRANSLATE_URL?.trim() ?? "";
  if (configured === "") return null;
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const base = url.toString().replace(/\/+$/, "");
  return `${base}/translate`;
}

/** The request body `{ texts }`: 1 to `MAX_TEXTS` non-empty strings, none longer than `MAX_TEXT_LENGTH`. */
export function parseTranslateRequest(body: unknown): string[] | null {
  if (!isRecord(body) || !Array.isArray(body.texts)) return null;
  const texts: unknown[] = body.texts;
  if (texts.length === 0 || texts.length > MAX_TEXTS) return null;
  const valid = texts.every((text) => typeof text === "string" && text.trim() !== "" && text.length <= MAX_TEXT_LENGTH);
  return valid ? (texts as string[]) : null;
}

/** One batch through LibreTranslate (`q` as a list answers `translatedText` as a list); `null` on any failure. */
async function translateBatch(texts: string[], endpoint: string, fetchImpl: typeof fetch): Promise<string[] | null> {
  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: texts, source: "el", target: "en", format: "text" }),
      signal: AbortSignal.timeout(BATCH_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body) || !Array.isArray(body.translatedText)) return null;
  const translated: unknown[] = body.translatedText;
  const usable = translated.length === texts.length && translated.every((text) => typeof text === "string");
  return usable ? (translated as string[]) : null;
}

/** Every text translated, in order, batch by batch; `null` as soon as one batch fails. */
async function translateTexts(texts: string[], endpoint: string, fetchImpl: typeof fetch): Promise<string[] | null> {
  const translations: string[] = [];
  for (let start = 0; start < texts.length; start += BATCH_SIZE) {
    const batch = await translateBatch(texts.slice(start, start + BATCH_SIZE), endpoint, fetchImpl);
    if (!batch) return null;
    translations.push(...batch);
  }
  return translations;
}

/**
 * The answer of `POST <base>/api/translate`, once the route's write guard passed: `{ ok: true, translations }`
 * (one English text per Greek text sent, same order); 400 `invalid_request` for a bad body; 503
 * `translation_not_configured` without `LIBRETRANSLATE_URL`; 502 `translation_unreachable` when the server fails.
 */
export async function translateResponse(request: Request, deps: MachineTranslationDeps): Promise<Response> {
  const read = await readJson(request, MAX_BODY_BYTES);
  if (!read.ok) return read.response;
  const texts = parseTranslateRequest(read.body);
  if (!texts) return json({ error: "invalid_request" }, 400);
  const endpoint = libreTranslateEndpoint(deps.env);
  if (!endpoint) return json({ error: "translation_not_configured" }, 503);
  const translations = await translateTexts(texts, endpoint, deps.fetch);
  if (!translations) return json({ error: "translation_unreachable" }, 502);
  return json({ ok: true, translations });
}
