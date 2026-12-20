import { guard, handlePublishing, json } from "../../lib/route-guards";
import { backupLibrary, libraryBackupStatus } from "../../publish/library-backup";

/**
 * The GitHub backup of the component library (D10 a): `GET` answers `{backup}` (its repository, when it last reached
 * GitHub, the last failure in Greek); `POST` backs it up now and answers `{outcome, backup}`.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handlePublishing(() => json({ ok: true, backup: libraryBackupStatus() }));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handlePublishing(async () => {
    const result = await backupLibrary();
    return json({ ok: true, outcome: result.outcome, backup: libraryBackupStatus() });
  });
}
