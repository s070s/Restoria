import { PreviewApp } from "@/app/admin/preview/PreviewApp";
import { requireControlPlane } from "../../restoria/lib/access-gate";

export const metadata = {
  robots: { index: false, follow: false },
};

/**
 * `/admin/preview` — the same-origin route the editor's iframe points at (`src/app/admin/live-preview.tsx`; real-site
 * rendering since the live-preview fidelity design, 2026-09-12). Carries no content of its own; `PreviewApp` receives
 * the live draft over `postMessage`. It lives in the `(control-plane)` route group (plan 62 Phase 2), so a client
 * site's build never contains it: client sites ship no editor. Like every control-plane page it answers loopback
 * requests only (`requireControlPlane`). Its document (`globals.css`, the site's fonts, `<html lang>`) comes from its
 * own root layout (`./layout.tsx`).
 */
export default async function AdminPreviewPage() {
  await requireControlPlane();
  return <PreviewApp />;
}
