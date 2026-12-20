import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Expertise } from "@/components/sections/expertise";
import { Insurance } from "@/components/sections/insurance";
import { CHIP_LIST_VARIANTS } from "@/components/shared/chip-list";
import { Reveal } from "@/components/shared/reveal";
import messages from "@/messages/el.json";
import { ChipListOracle as ChipList } from "@/lib/test-fixtures/preset-oracles/chip-list";

/**
 * `ChipList` (plan 34, DESIGN §5.1): the list block shared by the expertise and insurance sections. Its
 * default `chips` must be byte for byte the block both sections render today, so switching them to it (D2)
 * changes no public HTML; `checklist` is the new variant. Server-rendered with react-dom/server under the
 * real message catalogue, like `mobile-overflow.test.ts`. Since plan 42 phase 3 the sections draw the list from
 * their presets and `ChipList` lives on as the frozen test oracle (`parts-equivalence.test.ts` sweeps both).
 */

// NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));

const ITEMS = ["Ουρολιθίαση", "Προστάτης", "Ανδρολογία & γονιμότητα", "Παιδοουρολογία"];

// `Reveal` requires `children`; they go in as createElement's third argument (react/no-children-prop), so its props are cast.
const RevealBlock = Reveal as unknown as ComponentType<{ className: string }>;

/** The chip block as the two sections wrote it before `ChipList` existed (the literal oracle). */
const TODAY_CHIPS = (items: readonly string[]) =>
  render(
    createElement(
      RevealBlock,
      { className: "mt-8 flex flex-wrap justify-center gap-3" },
      items.map((name) =>
        createElement(
          "span",
          { key: name, className: "rounded-full border border-border px-4 py-1.5 text-xs font-medium tracking-wide text-foreground/85 case-labels" },
          name,
        ),
      ),
    ),
  );

/** What a section renders under its heading: from the chip block's opening tag to the section's end. */
function chipBlock(sectionHtml: string): string {
  const start = sectionHtml.indexOf('<div class="mt-8 flex flex-wrap justify-center gap-3"');
  const end = sectionHtml.lastIndexOf("</section>");
  assert.ok(start > 0 && end > start, "the section renders its chip block after the heading");
  return sectionHtml.slice(start, end);
}

test("chips: byte for byte today's expertise and insurance chip block", () => {
  const chips = render(createElement(ChipList, { items: ITEMS }));
  assert.equal(chips, TODAY_CHIPS(ITEMS), "the default variant is today's markup");
  assert.equal(render(createElement(ChipList, { items: ITEMS, variant: "chips" })), chips, "`chips` is the default");
  assert.equal(chips, chipBlock(render(createElement(Expertise, { expertise: ITEMS }))), "expertise");
  assert.equal(chips, chipBlock(render(createElement(Insurance, { insurance: ITEMS }))), "insurance");
  for (const name of ITEMS) assert.ok(chips.includes(`>${name.replace("&", "&amp;")}</span>`), name);
});

test("checklist: a phone-safe list with a check mark per name and no Reveal", () => {
  const out = render(createElement(ChipList, { items: ITEMS, variant: "checklist" }));
  assert.ok(
    out.startsWith('<ul class="mx-auto mt-8 grid max-w-2xl grid-cols-1 gap-x-8 gap-y-3 text-left sm:grid-cols-2">'),
    "a grid with a base column (grid-cols-1), two columns from sm",
  );
  assert.equal((out.match(/<li /g) ?? []).length, ITEMS.length, "one item per name");
  assert.equal((out.match(/<svg [^>]*aria-hidden="true"/g) ?? []).length, ITEMS.length, "one decorative check mark per name");
  for (const name of ITEMS) assert.ok(out.includes(`>${name.replace("&", "&amp;")}</span>`), name);
  assert.ok(out.includes('class="min-w-0 break-words"'), "a long name breaks instead of widening the page");
  assert.ok(!out.includes("opacity:0"), "no Reveal: the list is visible in the server HTML");
});

test("an empty list renders nothing in either variant; the variants are the two keywords", () => {
  for (const variant of CHIP_LIST_VARIANTS) assert.equal(render(createElement(ChipList, { items: [], variant })), "", variant);
  assert.deepEqual([...CHIP_LIST_VARIANTS], ["chips", "checklist"], "chips first: the default renders today's markup");
});
