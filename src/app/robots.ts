import type { MetadataRoute } from "next";
import { getIdentity } from "@/lib/content";
import { env } from "@/lib/env";
import { robotsPolicy } from "@/lib/seo";

// Required for output: 'export' (plan 14 task 5) — this route has no
// dynamic input, so it's always statically renderable.
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  // Never call notFound()/redirect() or a Request-time API in this route: the
  // static export classifies those as dynamic usage and returns before it
  // writes the file, so out/robots.txt would go silently missing on a green
  // build. "Nothing to emit" is expressed as data instead — see robotsPolicy.
  const identity = getIdentity();
  return robotsPolicy({
    baseUrl: env.serverUrl,
    noindex: identity.noindex,
    robotsExtra: identity.robotsExtra,
  });
}
