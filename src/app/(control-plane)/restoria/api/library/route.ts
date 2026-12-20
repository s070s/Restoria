import { listLibrary, listStyleLooks, publishComponent, saveStyleLook } from "../../lib/component-library";
import { bodyRecord, ifMatchField, optionalTextField, textField } from "../../lib/library-requests";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../lib/route-guards";
import { scheduleBackup } from "../../publish/backup-queue";
import { scheduleLibraryBackup } from "../../publish/library-backup";

/**
 * The Owner's component library («Βιβλιοθήκη», plan 42 phase 4): `GET` answers `{components}` (each with its
 * versions and notes); `POST {slug, blockId, note, id?, newComponent?, ifMatch}` («Στη βιβλιοθήκη») stores site
 * component `blockId` as the next library version, links the site's block to it and answers
 * `{id, version, revision}`. The library and the site are then backed up as after any change.
 *
 * The Owner's saved looks (`kind: "style-combo"`, «Έτοιμες εμφανίσεις» of the Στυλ tab, UXF-06): `GET ?kind=style-combo`
 * answers `{looks}`; `POST {kind: "style-combo", name, theme}` keeps one (the same name is replaced) and answers `{look}`.
 */
export const dynamic = "force-dynamic";

const STYLE_COMBO_KIND = "style-combo";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const wantsLooks = new URL(request.url).searchParams.get("kind") === STYLE_COMBO_KIND;
  return handle(() => json(wantsLooks ? { ok: true, looks: listStyleLooks() } : { ok: true, components: listLibrary() }));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const body = bodyRecord(read.body);
    if (body.kind === STYLE_COMBO_KIND) {
      const look = saveStyleLook({ name: body.name, theme: body.theme });
      scheduleLibraryBackup();
      return json({ ok: true, look });
    }
    const slug = textField(body, "slug");
    const published = publishComponent({
      slug,
      blockId: textField(body, "blockId"),
      note: body.note,
      id: optionalTextField(body, "id"),
      newComponent: body.newComponent === true,
      ifMatch: ifMatchField(body, true),
    });
    scheduleBackup(slug);
    scheduleLibraryBackup();
    return json({ ok: true, ...published });
  });
}
