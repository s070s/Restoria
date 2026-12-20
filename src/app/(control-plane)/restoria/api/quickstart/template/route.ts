import { downloadResponse } from "../../../lib/quickstart-download";
import { parseExportQuery, quickstartHandle, templateFile } from "../../../lib/quickstart-server";
import { guard } from "../../../lib/route-guards";

/** «Κενό αρχείο γρήγορης έναρξης»: the blank template in a format and a labels language (`?format=&labels=`). Reads and writes nothing on disk. */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return quickstartHandle(async () => downloadResponse(await templateFile(parseExportQuery(request.url))));
}
