import { convertResponse } from "../../../lib/quickstart-download";
import { convertUpload, parseConvertRequest, quickstartHandle, readQuickstartBody } from "../../../lib/quickstart-server";
import { guard } from "../../../lib/route-guards";

/**
 * «Μετατροπή»: a quick-start file in another format and/or labels language, as a download. Writes nothing on disk; it is still a
 * POST with a body, so it passes the write guard like every other POST (`control-plane-gate.test.ts`).
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return quickstartHandle(async () => {
    const read = await readQuickstartBody(request);
    if (!read.ok) return read.response;
    const { file, problems } = await convertUpload(parseConvertRequest(read.body));
    return convertResponse(file, problems);
  });
}
