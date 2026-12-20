import { z } from "zod";
import { FALLBACK_SERVER_URL_VARIABLE, pickServerUrl, productionServerUrlRefusal, PUBLIC_ORIGIN_VARIABLE } from "./build-variables";
import { getIdentity } from "./content";

/**
 * Validates process.env once at import time, then resolves the site's
 * canonical absolute URL (plan 20): an explicit env override wins, then the
 * address the editor's build trigger names (`RESTORIA_PUBLIC_ORIGIN`: the
 * workers.dev address until the planned domain is connected), then
 * `identity.domain` from content.json — a host-agnostic source of truth —
 * then the fallback address a published site's build gets (plan 35: its
 * workers.dev address, for a site without a domain yet), then localhost for
 * local dev. A production build with none of them throws instead of silently
 * shipping localhost URLs in canonicals/sitemap/robots.
 */
const rawEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  NEXT_PUBLIC_SERVER_URL: z.url().optional(),
  [FALLBACK_SERVER_URL_VARIABLE]: z.url().optional(),
  [PUBLIC_ORIGIN_VARIABLE]: z.url().optional(),
});

const parsed = rawEnvSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
}

const raw = parsed.data;
const isProduction = raw.NODE_ENV === "production";

function resolveServerUrl(): string {
  const explicit = raw.NEXT_PUBLIC_SERVER_URL;
  const resolved = pickServerUrl({
    explicit,
    publicOrigin: raw[PUBLIC_ORIGIN_VARIABLE],
    domain: getIdentity().domain,
    fallback: raw[FALLBACK_SERVER_URL_VARIABLE],
  });

  if (!isProduction) return resolved ?? "http://localhost:3000";

  const refusal = productionServerUrlRefusal(resolved, Boolean(explicit));
  if (refusal) throw new Error(refusal);
  // A production build with no URL was refused above.
  return resolved as string;
}

export const env = {
  nodeEnv: raw.NODE_ENV,
  isProduction,
  serverUrl: resolveServerUrl(),
};
