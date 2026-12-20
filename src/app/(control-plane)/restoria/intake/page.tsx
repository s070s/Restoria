/**
 * `/restoria/intake` — the old «Εισαγωγή φόρμας» page (todos/p06-05, EDUX-013), removed by UXF-11: the legacy intake JSON
 * is now one more kind of file «Από αρχείο…» reads (`../lib/client-file-kind.ts`), so there is one file door. The
 * address stays so old links and bookmarks still arrive: it redirects to «Πελάτες» with a notice. The gate runs first,
 * like every control-plane page (plan 34, DESIGN §2.1). Records the page stored (`pipeline_entries`) stay in the
 * database and still fill the address and specialty of a new client (`./client-record.ts`).
 */
import { redirect } from "next/navigation";
import { requireControlPlane } from "../lib/access-gate";
import { INTAKE_MOVED_PATH } from "../lib/clients-copy";

export default async function IntakeImportPage() {
  await requireControlPlane();
  redirect(INTAKE_MOVED_PATH);
}
