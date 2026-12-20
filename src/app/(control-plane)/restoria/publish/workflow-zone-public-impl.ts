/**
 * The work of «Ρυθμίσεις του τομέα για το κοινό» (RS-AUTO-12-a, definition `lib/workflow-zone-public.ts`).
 * - «Οι ρυθμίσεις του τομέα τώρα» only reads and says what the zone has.
 * - «Αλλαγή των ρυθμίσεων που διαφέρουν» is planned as «exists» when nothing differs from `WANTED_PUBLIC_SETTINGS`;
 *   otherwise `applyPublicSettings` writes the differing ones only. A bot setting Cloudflare refuses is not a failure:
 *   the step's line carries the service's sentence.
 * - Crawler Hints has no API (API-FACTS CF-Z1b): the check always tells the Owner to look at the zone's overview page.
 */
import { deepLink } from "../lib/deep-links";
import { WANTED_PUBLIC_SETTINGS, applyPublicSettings, readPublicSettings, type PublicSettings, type SettingFlag, type WantedSettings } from "./zone-public-settings";
import { zoneName } from "./email-routing";
import { ZONE_PUBLIC } from "../lib/workflow-zone-public";
import { ui } from "@/lib/ui-text";
import { siteZone } from "./workflow-site";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const SETTING_NAMES: Readonly<Record<keyof WantedSettings, string>> = {
  alwaysUseHttps: "Always Use HTTPS",
  botFightMode: "Bot Fight Mode",
  managedRobotsTxt: "Managed robots.txt",
};

function flagWord(flag: SettingFlag): string {
  if (flag === "unknown") return ui("άγνωστο");
  return flag ? ui("ενεργό") : ui("κλειστό");
}

/** The wanted settings the zone does not have. */
function differing(current: PublicSettings): (keyof WantedSettings)[] {
  return (Object.keys(WANTED_PUBLIC_SETTINGS) as (keyof WantedSettings)[]).filter((setting) => current[setting] !== WANTED_PUBLIC_SETTINGS[setting]);
}

async function readStep(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const { cf, zoneId } = await siteZone(ctx);
  const current = await readPublicSettings(cf, zoneId);
  const parts = (Object.keys(SETTING_NAMES) as (keyof WantedSettings)[]).map((setting) => `${SETTING_NAMES[setting]}: ${flagWord(current[setting])}`);
  const aiBots = ui("Προστασία από AI bots: {value}", { value: current.aiBotsProtection });
  return { ok: true, detail: `${parts.join(" · ")} · ${aiBots}` };
}

async function applyStep(ctx: WorkflowStepContext): Promise<{ detail: string }> {
  const { cf, zoneId } = await siteZone(ctx);
  const changes = await applyPublicSettings(cf, zoneId);
  if (changes.length === 0) return { detail: ui("Οι ρυθμίσεις ήταν ήδη σωστές.") };
  const lines = changes.map((change) =>
    change.applied
      ? ui("{name}: έγινε {value}.", { name: SETTING_NAMES[change.setting], value: flagWord(change.to) })
      : ui("{name}: δεν άλλαξε. {reason}", { name: SETTING_NAMES[change.setting], reason: change.reason ?? "" }),
  );
  return { detail: lines.join(" ") };
}

async function crawlerHints(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const { cf, zoneId, accountId } = await siteZone(ctx);
  const link = deepLink("cf-zone-overview", { accountId, zone: await zoneName(cf, zoneId) });
  return { ok: true, detail: ui("Το Crawler Hints δεν αλλάζει από τον επεξεργαστή. Ανοίξτε την επισκόπηση του τομέα στο Cloudflare, στην ενότητα Caching → Configuration, και δείτε αν είναι ενεργό: {link}", { link }) };
}

export const ZONE_PUBLIC_IMPL: WorkflowImplementation = {
  definition: ZONE_PUBLIC,
  handlers: {
    read: {
      async plan() {
        return { state: "will_create" };
      },
      check: readStep,
    },
    apply: {
      async plan(ctx) {
        const { cf, zoneId } = await siteZone(ctx);
        const different = differing(await readPublicSettings(cf, zoneId));
        if (different.length === 0) return { state: "exists" };
        return { state: "will_create", detail: ui("Θα αλλάξουν: {names}.", { names: different.map((setting) => SETTING_NAMES[setting]).join(", ") }) };
      },
      run: applyStep,
    },
    "crawler-hints": {
      async plan() {
        return { state: "will_create" };
      },
      check: crawlerHints,
    },
  },
};
