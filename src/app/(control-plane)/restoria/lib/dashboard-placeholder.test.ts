import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardPlaceholder } from "../components/dashboard-placeholder";

test("RS-UI-E12-b: while the workspace is read the dashboard shows three placeholder rows in the site list, and says «Φόρτωση…»", () => {
  const markup = renderToStaticMarkup(createElement(DashboardPlaceholder)).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
  assert.ok(markup.startsWith('<div class="cp-dashboard"><main><p role="status" class="kit-visually-hidden">Φόρτωση…</p><ul class="cp-site-list">'), markup);
  assert.equal(markup.split('<li class="kit-placeholder" data-shape="row" aria-hidden="true">').length - 1, 3);
});

test("RS-UI-E12-b: the page's gate comes first, outside the Suspense boundary that shows the placeholder", () => {
  const page = readFileSync(resolve("src/app/(control-plane)/restoria/page.tsx"), "utf8");
  assert.match(page, /await requireControlPlane\(\);\s*return \(\s*<>\s*<TabTitle screen="dashboard" \/>\s*<Suspense fallback=\{<DashboardPlaceholder \/>\}>/);
});
