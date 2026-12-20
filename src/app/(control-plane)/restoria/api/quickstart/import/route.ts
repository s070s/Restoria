import { checkImport, createImport, parseImportRequest, quickstartHandle, readQuickstartBody } from "../../../lib/quickstart-server";
import { guard, json } from "../../../lib/route-guards";
import { scheduleBackup } from "../../../publish/backup-queue";

/**
 * «Εισαγωγή από αρχείο»: `{upload, check: true}` answers what the file would make (nothing written); `{upload, check: false,
 * site}` makes a new hidden draft site from it (never overwrites: 409 `site_exists`) and queues the usual first backup.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return quickstartHandle(async () => {
    const read = await readQuickstartBody(request);
    if (!read.ok) return read.response;
    const body = parseImportRequest(read.body);
    if (body.check) return json(await checkImport(body));
    return json(await createImport(body, { scheduleBackup }), 201);
  });
}
