import { useEffect } from "react";

/** The site's GitHub backup route (plan 35 WP9, `api/sites/[slug]/backup`). */
function backupPath(slug: string): string {
  return `/restoria/api/sites/${encodeURIComponent(slug)}/backup`;
}

/**
 * When the editor's page goes away (its tab closes, «Κλείσιμο», another site opens), ask the local server to back
 * the site up to GitHub now instead of waiting for its timer (DESIGN §7: "debounced and on close"). `keepalive`
 * lets the request outlive the page; nothing waits for its answer. A linked site is never backed up from here.
 */
export function useBackupOnLeave(slug: string, readOnly: boolean): void {
  useEffect(() => {
    if (readOnly) return;
    const send = () => {
      fetch(backupPath(slug), { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {
        // The editor is closing: the queue on the server still backs the site up on its timer.
      });
    };
    window.addEventListener("pagehide", send);
    return () => window.removeEventListener("pagehide", send);
  }, [slug, readOnly]);
}
