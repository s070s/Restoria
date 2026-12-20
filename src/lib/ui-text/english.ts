import { EN as ADMIN } from "./en/admin";
import { EN as ANIMATION } from "./en/animation";
import { EN as COMMON } from "./en/common";
import { EN as CONTROL_PLANE } from "./en/control-plane";
import { EN as DRK1112_HERO } from "./en/drk1112-hero";
import { EN as DRK1112_LOOK } from "./en/drk1112-look";
import { EN as DRK1112_MEDIA } from "./en/drk1112-media";
import { EN as DRK1112_MOTION } from "./en/drk1112-motion";
import { EN as FIELD_SPECS } from "./en/field-specs";
import { EN as LABELS } from "./en/labels";
import { EN as PUBLISH } from "./en/publish";
import { EN as QUICKSTART_FORMATS } from "./en/quickstart-formats";
import { EN as QUICKSTART_OFFICE } from "./en/quickstart-office";
import { EN as QUICKSTART_SCREENS } from "./en/quickstart-screens";
import { EN as QUICKSTART_SITE } from "./en/quickstart-site";
import { EN as SITE_LOOK } from "./en/site-look";
import { EN as WF_BREVO } from "./en/wf-brevo";
import { EN as WF_BUSINESS } from "./en/wf-business";
import { EN as WF_CLIENT } from "./en/wf-client";
import { EN as WF_CLOUDFLARE } from "./en/wf-cloudflare";
import { EN as WF_DOMAIN } from "./en/wf-domain";
import { EN as WF_GITHUB } from "./en/wf-github";
import { EN as WF_GOOGLE } from "./en/wf-google";
import { EN as WORKFLOWS } from "./en/workflows";

/**
 * Every English entry of the editor's interface (`ui-text/index.ts`), merged from one file per area so the sweep
 * helpers never edit the same file. Loaded on demand (`setUiLanguage("en")`), and read by
 * `npm run lint:editor-labels`.
 */

/** Area name → its entries (Greek text → English text). */
export const ENGLISH_AREAS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  common: COMMON,
  admin: ADMIN,
  "control-plane": CONTROL_PLANE,
  publish: PUBLISH,
  "field-specs": FIELD_SPECS,
  labels: LABELS,
  "quickstart-formats": QUICKSTART_FORMATS,
  "quickstart-office": QUICKSTART_OFFICE,
  "quickstart-site": QUICKSTART_SITE,
  "quickstart-screens": QUICKSTART_SCREENS,
  "drk1112-hero": DRK1112_HERO,
  "drk1112-media": DRK1112_MEDIA,
  "drk1112-look": DRK1112_LOOK,
  "drk1112-motion": DRK1112_MOTION,
  "site-look": SITE_LOOK,
  animation: ANIMATION,
  workflows: WORKFLOWS,
  "wf-business": WF_BUSINESS,
  "wf-brevo": WF_BREVO,
  "wf-client": WF_CLIENT,
  "wf-cloudflare": WF_CLOUDFLARE,
  "wf-domain": WF_DOMAIN,
  "wf-github": WF_GITHUB,
  "wf-google": WF_GOOGLE,
};

/** A Greek text two areas translate differently: one of them is wrong, or the text belongs in `en/common.ts`. */
interface EnglishConflict {
  greek: string;
  areas: string[];
}

/** All areas in one map, plus each Greek text that two areas give different English for (the first one wins). */
export function mergeEnglishAreas(areas: Readonly<Record<string, Readonly<Record<string, string>>>>): {
  merged: Record<string, string>;
  conflicts: EnglishConflict[];
} {
  const merged: Record<string, string> = {};
  const firstArea = new Map<string, string>();
  const conflicts = new Map<string, EnglishConflict>();
  for (const [area, entries] of Object.entries(areas)) {
    for (const [greek, english] of Object.entries(entries)) {
      const earlier = firstArea.get(greek);
      if (earlier === undefined) {
        merged[greek] = english;
        firstArea.set(greek, area);
        continue;
      }
      if (merged[greek] === english) continue;
      const conflict = conflicts.get(greek) ?? { greek, areas: [earlier] };
      conflict.areas.push(area);
      conflicts.set(greek, conflict);
    }
  }
  return { merged, conflicts: [...conflicts.values()] };
}

const merge = mergeEnglishAreas(ENGLISH_AREAS);

/** Greek text → English text, for the whole interface. */
export const ENGLISH: Readonly<Record<string, string>> = merge.merged;

/** Must stay empty (`ui-text.test.ts`). */
export const ENGLISH_CONFLICTS: readonly EnglishConflict[] = merge.conflicts;
