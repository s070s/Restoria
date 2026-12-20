import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { test } from "node:test";
import type { EditorHost } from "@/app/admin/host";
import type { DraftResponse } from "@/app/admin/types";
import { parseContent } from "./schema";

/**
 * UXF-30 review, Blocker: the editor frame draws its labels again after a language change by keying parts of it with the
 * language. Sibling parts that share one key make React keep one old part and leave the other as a dead copy in the page
 * (a second task bar). The test renders the frame and records the key of every Fragment the frame creates, so it fails
 * on the old code where three siblings were all keyed `el`/`en`. The scratch hook sits on the JSX runtime and runs before
 * the frame is loaded (hence the dynamic import).
 */

const require = createRequire(import.meta.url);

function recordFragmentKeys(): { keys: string[]; stop: () => void } {
  const React = require("react");
  const runtimes: Array<[Record<string, unknown>, string[]]> = [
    [require("react/jsx-runtime"), ["jsx", "jsxs"]],
    [require("react/jsx-dev-runtime"), ["jsxDEV"]],
    [React, ["createElement"]],
  ];
  const keys: string[] = [];
  const restores: Array<() => void> = [];
  for (const [runtime, names] of runtimes) {
    for (const name of names) {
      const original = runtime[name] as (...args: unknown[]) => { key: string | null };
      if (typeof original !== "function") continue;
      runtime[name] = (type: unknown, ...rest: unknown[]) => {
        const element = original(type, ...rest);
        if (type === React.Fragment && element.key !== null) keys.push(String(element.key));
        return element;
      };
      restores.push(() => (runtime[name] = original));
    }
  }
  return { keys, stop: () => restores.forEach((restore) => restore()) };
}

test("UXF-30 review: the frame's language-keyed parts each have their own key (no dead copy of the task bar)", async () => {
  const recorder = recordFragmentKeys();
  try {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: EditorShell } = await import("@/app/admin/editor-shell");
    const { hostUrls } = await import("@/app/admin/host");
    const host: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Ιατρείο Α" };
    const doctor = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
    const initial: DraftResponse = { base: doctor, revision: 4, siteId: "site-1" };
    const html = renderToStaticMarkup(createElement(EditorShell, { initial, title: "Ιατρείο", media: [], host, urls: hostUrls(host), commands: undefined }));
    assert.equal(html.match(/class="editor-taskbar"/g)?.length, 1, "one task bar is drawn");
  } finally {
    recorder.stop();
  }
  const keyed = recorder.keys.filter((key) => /-(el|en)$/.test(key) || /^(el|en)$/.test(key));
  assert.ok(keyed.length >= 3, `the top, the inspector and the overlays are keyed by the language (saw ${JSON.stringify(recorder.keys)})`);
  assert.equal(new Set(keyed).size, keyed.length, `sibling parts share a key: ${JSON.stringify(keyed)}`);
});
