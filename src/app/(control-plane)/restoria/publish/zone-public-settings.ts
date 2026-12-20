/**
 * The public-facing settings of a Doctor's Cloudflare zone (RS-AUTO 12-a, API-FACTS CF-Z1a..d): Always Use HTTPS
 * (zone setting), Bot Fight Mode and Cloudflare's managed robots.txt (both in the zone's bot-management settings),
 * and what is only reported: the AI-bots protection (the Owner decides that one, so it is never changed here) and
 * Crawler Hints (no API: always `"unknown"`, the workflow opens the dashboard page). `readPublicSettings` reads;
 * `applyPublicSettings` reads again and writes only the fields that differ, so a repeated run writes nothing.
 *
 * A bot-management write may be refused (the plan, or the permission): that is reported as a change with
 * `applied: false` and a reason, not as a failure of the whole run; a key refusal (`provider_auth`) still throws.
 * Plain functions: the workflow steps that call them come later.
 */
import { ui } from "@/lib/ui-text";
import { SiteError } from "../lib/site-error";
import type { CloudflareClient } from "./http";

/** What a setting holds when Cloudflare's answer does not say. */
export type SettingFlag = boolean | "unknown";

export interface PublicSettings {
  readonly alwaysUseHttps: SettingFlag;
  readonly botFightMode: SettingFlag;
  /** Cloudflare's own word (`block`, `disabled`, …), or `"unknown"`. Reported, never changed. */
  readonly aiBotsProtection: string;
  readonly managedRobotsTxt: SettingFlag;
  /** No documented API (CF-Z1b). */
  readonly crawlerHints: "unknown";
}

/** The settings the editor may change; AI-bots protection and Crawler Hints are not among them. */
export interface WantedSettings {
  readonly alwaysUseHttps?: boolean;
  readonly botFightMode?: boolean;
  readonly managedRobotsTxt?: boolean;
}

/** What the Doctor's site should have: HTTPS always, no bot challenge in front of visitors, no managed robots.txt. */
export const WANTED_PUBLIC_SETTINGS: Required<WantedSettings> = { alwaysUseHttps: true, botFightMode: false, managedRobotsTxt: false };

export interface PublicSettingChange {
  readonly setting: keyof WantedSettings;
  readonly from: SettingFlag;
  readonly to: boolean;
  readonly applied: boolean;
  /** Why the write did not happen (`applied: false`), a sentence for the Owner. */
  readonly reason?: string;
}

const BOT_FIELDS = { botFightMode: "fight_mode", managedRobotsTxt: "is_robots_txt_managed" } as const;
const UNKNOWN = "unknown";

const BOT_REFUSED_SENTENCE =
  "Cloudflare δεν δέχτηκε την αλλαγή των ρυθμίσεων bot (ίσως δεν την επιτρέπει το πλάνο του τομέα). Αλλάξτε την στο Cloudflare, στην ενότητα Security → Bots.";

interface BotManagement {
  readonly fight_mode?: unknown;
  readonly is_robots_txt_managed?: unknown;
  readonly ai_bots_protection?: unknown;
}

const segment = encodeURIComponent;
const botPath = (zoneId: string): string => `/zones/${segment(zoneId)}/bot_management`;
const httpsPath = (zoneId: string): string => `/zones/${segment(zoneId)}/settings/always_use_https`;

function flag(value: unknown): SettingFlag {
  return typeof value === "boolean" ? value : UNKNOWN;
}

/** The zone's public settings as they are now. GET only. */
export async function readPublicSettings(cf: CloudflareClient, zoneId: string): Promise<PublicSettings> {
  const https = await cf.get<{ value?: unknown }>(httpsPath(zoneId));
  const bots = await cf.get<BotManagement | null>(botPath(zoneId));
  return {
    alwaysUseHttps: https.value === "on" ? true : https.value === "off" ? false : UNKNOWN,
    botFightMode: flag(bots?.fight_mode),
    aiBotsProtection: typeof bots?.ai_bots_protection === "string" && bots.ai_bots_protection !== "" ? bots.ai_bots_protection : UNKNOWN,
    managedRobotsTxt: flag(bots?.is_robots_txt_managed),
    crawlerHints: UNKNOWN,
  };
}

/** The wanted settings that are not what they should be (an answer Cloudflare did not give counts as different). */
function differences(current: PublicSettings, wanted: WantedSettings): PublicSettingChange[] {
  const keys = Object.keys(wanted) as (keyof WantedSettings)[];
  return keys.flatMap((setting) => {
    const to = wanted[setting];
    return to === undefined || current[setting] === to ? [] : [{ setting, from: current[setting], to, applied: false }];
  });
}

/** A refusal of the write itself (4xx, not about the key): reported on the change instead of stopping the run. */
function isRejectedWrite(err: unknown): boolean {
  return err instanceof SiteError && err.code === "provider_error" && typeof err.details.status === "number" && err.details.status < 500;
}

/**
 * Bring the zone's public settings to `wanted` (default `WANTED_PUBLIC_SETTINGS`), writing only what differs: one
 * PATCH for Always Use HTTPS, one PUT (only the differing fields) for the two bot settings. Returns every
 * difference found, each marked `applied` or not.
 */
export async function applyPublicSettings(cf: CloudflareClient, zoneId: string, wanted: WantedSettings = WANTED_PUBLIC_SETTINGS): Promise<PublicSettingChange[]> {
  const changes = differences(await readPublicSettings(cf, zoneId), wanted);
  const done: PublicSettingChange[] = [];

  const https = changes.find((change) => change.setting === "alwaysUseHttps");
  if (https) {
    await cf.send("PATCH", httpsPath(zoneId), { value: https.to ? "on" : "off" });
    done.push({ ...https, applied: true });
  }

  const bots = changes.filter((change) => change.setting !== "alwaysUseHttps");
  if (bots.length > 0) {
    const body = Object.fromEntries(bots.map((change) => [BOT_FIELDS[change.setting as keyof typeof BOT_FIELDS], change.to]));
    try {
      await cf.send("PUT", botPath(zoneId), body);
      done.push(...bots.map((change) => ({ ...change, applied: true })));
    } catch (err) {
      if (!isRejectedWrite(err)) throw err;
      done.push(...bots.map((change) => ({ ...change, reason: ui(BOT_REFUSED_SENTENCE) })));
    }
  }
  return done;
}
