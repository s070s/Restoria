import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

// AUD-12-f-002: the view page is drawn in the site's own colours and font, not the control plane body's inline ones.
test("site-view.tsx wraps PreviewApp in the site's own page colour, ink and font classes", () => {
  const source = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "sites", "[slug]", "view", "site-view.tsx"), "utf8");
  const wrapper = /<div className="([^"]*)">\s*<PreviewApp \/>\s*<\/div>/.exec(source);
  assert.ok(wrapper, "PreviewApp sits inside a div with a className");
  const classes = wrapper[1].split(/\s+/);
  for (const required of ["bg-background", "text-foreground", "font-sans"]) assert.ok(classes.includes(required), `${required} is on the wrapper`);
});
