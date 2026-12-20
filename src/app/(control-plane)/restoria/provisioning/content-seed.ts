/**
 * Overlays intake-derived facts onto a valid template document to produce a
 * new client's seeded `content.json` (plan 06 §3.3 step 1: "Commit the
 * chosen preset's seeded content.json (identity, practice, presence links,
 * theme tokens) + media from the intake import").
 *
 * Mirrors `docs/developer/DEVELOPER-GUIDE/` "Set up a site by hand" step 2 (replace
 * the facts in content/content.json with the client's): the chosen plan-26
 * template preset supplies the page/section composition, `practice` and
 * theme *shape*; intake supplies identity, contact and
 * presence *facts* plus an optional color-token override. This function
 * never hand-builds a document from scratch — `ContentSchema`
 * (`src/lib/schema.ts`) is 1300+ lines, and duplicating even a subset of it
 * here would drift the moment the schema changes. Every field this overlay
 * touches lives in `coreShape`, shared by every branch of `ContentSchema`'s
 * discriminated union, so it works unmodified for any vertical.
 */
import { findDroppedKeys } from "@/lib/dropped-keys";
import { parseContent, type Content } from "@/lib/schema";

type Identity = Content["identity"];
type Contact = Content["contact"];
type Presence = Content["presence"];
type ThemeTokens = Content["theme"]["tokens"];

export interface SeedIntake {
  readonly identity: {
    readonly name: Identity["name"];
    readonly brandLine?: Identity["brandLine"];
    readonly domain?: Identity["domain"];
  };
  readonly contact: {
    readonly phone: Contact["phone"];
    readonly email?: Contact["email"];
    readonly address: Contact["address"];
    readonly coords?: Contact["coords"];
    readonly hours?: Contact["hours"];
    readonly socials?: Contact["socials"];
  };
  readonly presence?: Partial<Presence>;
  /** Named color-token overrides on the chosen template's theme (plan 26's
   *  style-kit color half only — fonts/text styles stay the template's). */
  readonly themeTokens?: ThemeTokens;
  /** Every new site starts unlisted
   *  (`docs/owner/CLIENT-DELIVERY-PLAYBOOK/` §7) — defaults `true`. Flipping it
   *  is launch-day territory (plan 06 §3.3 step 3), not this todo. */
  readonly noindex?: boolean;
}

export interface SeedResult {
  readonly content: Content;
  /** Always empty on return — `buildSeededContent` throws otherwise. Kept
   *  on the result (rather than only asserted internally) so a caller or
   *  test can show its work; see `findDroppedKeys`'s own doc. */
  readonly droppedKeys: readonly string[];
}

/**
 * Overlays `intake` onto `base` (an already-`parseContent`-valid document —
 * e.g. this engine's own `content/content.json`, or
 * `content/examples/doctor.content.json` for a doctor client) and
 * re-validates the result.
 *
 * Throws, rather than returning an error, on the first problem — a caller
 * has nothing useful to do with a half-seeded document:
 * - the merged candidate fails `parseContent` (zod's own message), or
 * - `parseContent` silently dropped a key `findDroppedKeys` can see, which
 *   would mean this function merged something `ContentSchema` doesn't
 *   declare — a bug here, never a bad intake (intake fields are typed
 *   against the schema's own inferred types, see `SeedIntake` above).
 */
export function buildSeededContent(base: Content, intake: SeedIntake): SeedResult {
  const candidate = {
    ...base,
    identity: {
      ...base.identity,
      ...intake.identity,
      noindex: intake.noindex ?? true,
    },
    contact: {
      ...base.contact,
      ...intake.contact,
    },
    presence: {
      ...base.presence,
      ...intake.presence,
    },
    theme: {
      ...base.theme,
      tokens: {
        ...base.theme.tokens,
        ...intake.themeTokens,
      },
    },
  };

  const content = parseContent(candidate);
  const droppedKeys = findDroppedKeys(candidate, content);
  if (droppedKeys.length > 0) {
    throw new Error(
      `buildSeededContent: parsing the seeded document silently dropped ${droppedKeys.length} ` +
        `key(s) that were present in the merged candidate: ${droppedKeys.join(", ")} — this overlay ` +
        `merged something ContentSchema does not declare; fix the overlay, not the schema`,
    );
  }
  return { content, droppedKeys };
}

/** The seeded document, pretty-printed exactly as this repo's own
 *  `content/content.json` is committed (trailing newline, 2-space indent) —
 *  what `lib/sites.ts` saves as a site's `content.json`. */
export function serializeSeededContent(content: Content): string {
  return `${JSON.stringify(content, null, 2)}\n`;
}
