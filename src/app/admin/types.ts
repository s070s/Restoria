import type { Content } from "@/lib/schema";

/**
 * What `GET <draft>` answers (`hostUrls(host).draft`, `./host.ts`): a local site's
 * `/restoria/sites/<slug>/api/draft` Route Handler (plan 34). `AdminApp` fetches it
 * client-side on mount and renders nothing but a failure screen when it does not
 * arrive — never the build-time content.
 */
export interface DraftResponse {
  /** The saved site. */
  base: Content;
  /** The saved revision, sent back in `If-Match: <siteId>:<revision>` on the next save. */
  revision: number;
  /** The site's incarnation id (a re-created slug never matches an old tab). */
  siteId: string;
}
