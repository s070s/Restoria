import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { BlocksLibraryPanel } from "@/app/admin/blocks-library";
import type { Content } from "@/lib/schema";
import { editorHtml } from "@/lib/test-fixtures/spec-harness";

/** Plan 34 issue 24 (DESIGN §7.2 E1): only a block nothing uses offers «Διαγραφή». */

const BLOCKS = { koino: { type: "prose", props: {}, hidden: false } } as unknown as Content["blocks"];
const DELETE_BUTTON = '<button type="button" class="button-ghost">Διαγραφή</button>';
const UNUSED_NOTE = "Αυτή η κοινή ενότητα δεν εμφανίζεται πουθενά, οπότε μπορείτε να τη διαγράψετε.";
const IN_USE_NOTE = "Για να διαγράψετε αυτή την κοινή ενότητα, αφαιρέστε πρώτα κάθε θέση";
const noop = () => {};

function panel(extra: { onDelete?: (id: string) => void; activeInUse?: boolean }): string {
  return editorHtml(createElement(BlocksLibraryPanel, { blocks: BLOCKS, activeBlockId: "koino", onSelect: noop, onChange: noop, ...extra }));
}

test("an unused block offers «Διαγραφή»; one in use says what to remove first, with no button", () => {
  const unused = panel({ onDelete: noop, activeInUse: false });
  assert.ok(unused.includes(DELETE_BUTTON) && unused.includes(UNUSED_NOTE), unused);
  assert.ok(!unused.includes(IN_USE_NOTE));

  const inUse = panel({ onDelete: noop, activeInUse: true });
  assert.ok(!inUse.includes(DELETE_BUTTON) && inUse.includes(IN_USE_NOTE), inUse);
  // Without the in-use answer the panel assumes the block is used: nothing is deleted on a guess.
  assert.ok(!panel({ onDelete: noop }).includes(DELETE_BUTTON));
});

test("without onDelete the panel draws neither the button nor either note", () => {
  const html = panel({ activeInUse: false });
  assert.ok(!html.includes(DELETE_BUTTON) && !html.includes(UNUSED_NOTE) && !html.includes(IN_USE_NOTE), html);
});
