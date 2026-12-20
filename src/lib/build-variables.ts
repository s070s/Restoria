/**
 * Build variables a published site's Workers Builds trigger sets (plan 35, DESIGN §7), named once for the engine
 * (`env.ts` reads them during `next build`) and the control plane (`publish/builds.ts` writes them).
 */

/**
 * The address a site's build uses for its canonical URLs when the site has no `identity.domain` yet (a blank or
 * starter site on its workers.dev address). `identity.domain` and `NEXT_PUBLIC_SERVER_URL` both win over it, so
 * adding a domain later needs no change on Cloudflare.
 */
export const FALLBACK_SERVER_URL_VARIABLE = "RESTORIA_FALLBACK_SERVER_URL";

/**
 * The address the editor tells a published site's build to use for its canonical URLs, og:url, JSON-LD and sitemap,
 * over `identity.domain` (test handover finding 18): the workers.dev address until the planned domain is actually
 * connected, then that domain. A planned domain in the content is not an address yet, and sending Google there
 * would point it at nothing. A build without it (any site built outside the editor) behaves as before.
 */
export const PUBLIC_ORIGIN_VARIABLE = "RESTORIA_PUBLIC_ORIGIN";

/** Where the canonical URL may come from, most important first. */
interface ServerUrlSources {
  readonly explicit: string | undefined;
  /** `RESTORIA_PUBLIC_ORIGIN`, when the editor's build trigger sets it. */
  readonly publicOrigin?: string | undefined;
  readonly domain: string | null | undefined;
  readonly fallback: string | undefined;
}

/**
 * The canonical URL the sources give, before the production checks; `null` when none gives one. The one rule for a
 * build (`env.ts`) and for whoever checks a build's canonicals (the control plane's post-deploy report).
 */
export function pickServerUrl(sources: ServerUrlSources): string | null {
  if (sources.explicit) return sources.explicit;
  if (sources.publicOrigin) return sources.publicOrigin;
  if (sources.domain) return `https://${sources.domain}`;
  return sources.fallback ?? null;
}

/**
 * The production checks of the canonical URL (`env.ts` throws what this returns): the sentence that says why a
 * production build must refuse `resolved`, or `null` when it may use it. `explicit` says the URL came from the
 * `NEXT_PUBLIC_SERVER_URL` environment variable (the sentence then names the variable to remove), not from
 * `identity.domain`.
 */
export function productionServerUrlRefusal(resolved: string | null, explicit: boolean): string | null {
  if (!resolved) {
    return (
      `No NEXT_PUBLIC_SERVER_URL env var, no identity.domain set in content.json and no ${FALLBACK_SERVER_URL_VARIABLE}. ` +
      "Refusing to boot a production build with a silently-degraded localhost URL."
    );
  }

  // Checking the RESOLVED url, not just its absence. An explicit override wins
  // above, so a leftover NEXT_PUBLIC_SERVER_URL=http://localhost:3000 in a
  // developer's .env used to sail past the guard and bake localhost into every
  // canonical, hreflang, og:url, sitemap entry and JSON-LD url — 132 files of a
  // 446-file export, on a build that reports success. Cloudflare's builder has
  // no .env so the deployed site was fine, but the documented manual path
  // (`npm run build && npx wrangler deploy`, README) ships from a machine that
  // does.
  const url = new URL(resolved);
  const isLoopback =
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.hostname === "[::1]" ||
    url.hostname.endsWith(".local");
  if (!isLoopback && url.protocol === "https:") return null;
  return (
    `Refusing to build for production with the canonical URL "${resolved}". ` +
    (explicit
      ? "It comes from the NEXT_PUBLIC_SERVER_URL environment variable, which takes " +
        "precedence over identity.domain — remove it from your .env (it is a " +
        "development-only override) and the domain in content.json will be used."
      : "It comes from identity.domain in content.json — set it to the real host.")
  );
}
