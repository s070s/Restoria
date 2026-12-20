import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { errorPageButton, smallPillButton } from "@/components/ui/button-classes";
import { buttonVariants } from "@/components/ui/button";
import { HEADER_CTA_BUTTON, HEADER_ROW_CENTERED_CLASS, HEADER_ROW_CLASS, menuButton } from "@/components/layout/navbar-classes";
import { cx } from "@/lib/class-names";
import { mapHeightClass, MAP_HEIGHTS } from "@/lib/media-layouts";
import { cn } from "@/lib/utils";

/**
 * Plan 42 audit item 7: the client code every public page loads draws its classes without `tailwind-merge` (~28 KB of
 * JavaScript), `class-variance-authority` and the `Slot`. These tests say that what it draws instead is what `cn` and
 * `Button` drew, and that no static import brings the merge library back.
 */

test("cx: joins what is set and leaves out what is not", () => {
  assert.equal(cx("a", false, undefined, null, "", "b", 0 > 1 && "c", { d: true, e: false }, ["f"]), "a b d f");
});

test("the header's call-to-action link wears exactly what <Button asChild className=…> gave it", () => {
  const extra = "hidden rounded-full px-5 tracking-widest case-buttons whitespace-nowrap sm:inline-flex";
  assert.deepEqual(HEADER_CTA_BUTTON, {
    "data-slot": "button",
    "data-variant": "default",
    "data-size": "default",
    className: cn(buttonVariants({ variant: "default", size: "default", className: extra })),
  });
});

test("the hamburger wears exactly what <Button variant=ghost size=icon> gave it, in every state of the header", () => {
  const visibilities: Array<string | false> = [false, "lg:hidden", "hidden", "hidden lg:inline-flex"];
  for (const visibility of visibilities) {
    for (const centered of [false, true]) {
      assert.deepEqual(
        menuButton(visibility, centered),
        {
          "data-slot": "button",
          "data-variant": "ghost",
          "data-size": "icon",
          // `max-w-full` is dropped on purpose (AUD-10-d-002): it capped the button at its cluster's width.
          className: cn(buttonVariants({ variant: "ghost", size: "icon", className: cn(visibility, "size-11", !centered && "-mx-1.5") }))
            .split(" ")
            .filter((name) => name !== "max-w-full")
            .join(" "),
        },
        `visibility ${JSON.stringify(visibility)}, centered ${centered}`,
      );
    }
  }
});

test("the small round buttons of the consent card and the cookie banner wear what <Button size=sm className=…> gave them", () => {
  for (const variant of ["default", "outline"] as const) {
    assert.deepEqual(smallPillButton(variant), {
      "data-slot": "button",
      "data-variant": variant,
      "data-size": "sm",
      className: cn(buttonVariants({ variant, size: "sm", className: "rounded-full tracking-widest case-buttons whitespace-nowrap max-w-none" })),
    });
  }
});

test("the error page's round buttons wear what <Button className=…> gave them", () => {
  for (const variant of ["default", "outline"] as const) {
    assert.deepEqual(errorPageButton(variant), {
      "data-slot": "button",
      "data-variant": variant,
      "data-size": "default",
      className: cn(buttonVariants({ variant, size: "default", className: "h-11 rounded-full px-8 tracking-widest case-buttons" })),
    });
  }
});

test("the header's row: the centred grid replaces the flex row's gap and padding, as cn did", () => {
  const centeredExtra = "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 px-2 lg:flex lg:gap-4";
  assert.equal(HEADER_ROW_CLASS, cn(HEADER_ROW_CLASS));
  assert.equal(HEADER_ROW_CENTERED_CLASS, cn(HEADER_ROW_CLASS, centeredExtra));
  for (const top of [false, true]) {
    assert.equal(cx(HEADER_ROW_CENTERED_CLASS, top && "max-lg:hidden"), cn(HEADER_ROW_CLASS, centeredExtra, top && "max-lg:hidden"));
    assert.equal(cx(HEADER_ROW_CLASS, top && "max-lg:hidden"), cn(HEADER_ROW_CLASS, top && "max-lg:hidden"));
  }
});

test("the consent card: the sizes the sections hand it fight none of its own classes, so cx joins them as cn did", () => {
  const card = "flex w-full flex-col items-center justify-center gap-3 bg-muted/30 px-6 text-center";
  const sizes = ["aspect-video", "h-64", ...MAP_HEIGHTS.map((height) => mapHeightClass(height))];
  for (const size of sizes) assert.equal(cx(card, size), cn(card, size), size);
});

/**
 * The modules a client component of a public page reaches through static imports, starting at the route files
 * (`import()` is not followed, `import type` is no import). A server component's own imports do not count: only what a
 * client component pulls in ships to the browser.
 */
function modulesReachedFromClient(): Map<string, string> {
  const root = path.resolve("src");
  const reached = new Map<string, string>();
  const visited = new Set<string>();
  const resolveImport = (from: string, specifier: string): string | null => {
    const base = specifier.startsWith("@/") ? path.join(root, specifier.slice(2)) : specifier.startsWith(".") ? path.resolve(path.dirname(from), specifier) : null;
    if (!base) return null;
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
    return null;
  };
  const visit = (file: string, underClient: boolean) => {
    const source = fs.readFileSync(file, "utf8");
    const isClient = underClient || /^\s*["']use client["']/.test(source);
    const key = `${file}|${isClient}`;
    if (visited.has(key)) return;
    visited.add(key);
    if (isClient) reached.set(file, source);
    for (const match of source.matchAll(/^\s*(?:import|export)\s+(?!type\b)[^"';]*?from\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/gm)) {
      const target = resolveImport(file, match[1] ?? match[2]);
      if (target) visit(target, isClient);
    }
  };
  // The route files, and the error and not-found boundaries every page of the locale loads with them.
  const routes = ["layout.tsx", "page.tsx", "[slug]/page.tsx", "contact/page.tsx", "services/[service]/page.tsx", "error.tsx", "not-found.tsx"];
  for (const route of routes) visit(path.join(root, "app", "[locale]", route), false);
  for (const file of ["global-error.tsx", "global-not-found.tsx"]) visit(path.join(root, "app", file), false);
  return reached;
}

test("no module a client component of a public page imports statically reaches the browser through tailwind-merge or Button", () => {
  const reached = modulesReachedFromClient();
  const names = [...reached.keys()].map((file) => path.basename(file));
  assert.ok(names.includes("navbar.tsx") && names.includes("desktop-nav.tsx"), "the walk reached the header");
  // `cn` and `Button` by their resolved files (an `@/` or a relative import alike), the two libraries by package name.
  const forbiddenFiles = new Set([path.resolve("src/lib/utils.ts"), path.resolve("src/components/ui/button.tsx")]);
  const offenders = [...reached]
    .filter(([file, source]) => forbiddenFiles.has(file) || /from\s+["'](?:tailwind-merge|class-variance-authority)["']/.test(source))
    .map(([file]) => path.relative(path.resolve("src"), file).split(path.sep).join("/"));
  assert.deepEqual(offenders, [], "a client module imports cn or Button: use cx (class-names.ts) or plainButton (button-classes.ts), or load the module with next/dynamic");
});
