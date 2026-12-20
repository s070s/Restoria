import assert from "node:assert/strict";
import type { ReactNode } from "react";
import { SECTION_EDITORS } from "@/lib/test-fixtures/section-editor-table";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import { specFor } from "@/lib/field-specs";
import type { Readers } from "@/lib/readers";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, siteHtml, widgetAt } from "@/lib/test-fixtures/spec-harness";
import type { Locale } from "@/lib/types";

/*
 * The editor-to-preview round trip every RS-UI-V look proves (its AC-003): the editor offers the look after the present
 * one, the preview follows the choice, and choosing the present look again gives the same markup byte for byte. The
 * choices come from the section's own spec editor and the preview from the site's registry, never from a copy of either.
 */

export interface LookSwitchCase {
  type: string;
  look: string;
  /** The section's props without the variant key. */
  bag: Record<string, unknown>;
  /** The variant's prop name, when the caller wants it checked. */
  variant?: string;
  readers?: Readers;
  locale?: Locale;
  as?: "h1" | "h2";
}

export interface LookSwitchResult {
  present: string;
  chosen: string;
  back: string;
  written: Record<string, unknown>[];
}

export function assertLookSwitch(input: LookSwitchCase): LookSwitchResult {
  const { type, look, bag, locale = "el", as = "h2" } = input;
  const where = `${type} «${look}»`;
  const variantSpec = specFor(type)?.variant;
  assert.ok(variantSpec, `${where}: the section's spec has no variant`);
  const variant = variantSpec.name;
  if (input.variant !== undefined) assert.equal(variant, input.variant, `${where}: the variant's prop name`);
  const values = variantSpec.options.map((option) => option.value);
  assert.equal(values[0], variantSpec.default, `${where}: the present look is offered first`);
  assert.notEqual(look, variantSpec.default, `${where}: the look is the present one`);
  assert.ok(values.includes(look), `${where}: the spec offers no such look`);
  assert.ok(!(variant in bag), `${where}: the starting bag already stores ${variant}`);

  const written: Record<string, unknown>[] = [];
  /** Draws the editor for `props`, checks its chooser, picks `next` and returns the bag it writes. */
  const choose = (props: Record<string, unknown>, shown: string, next: string): Record<string, unknown> => {
    const tree = SECTION_EDITORS[type]({ props, onChange: (value) => written.push(value) });
    const widget = widgetAt(tree, `sections.${type}.${variant}`);
    assert.ok(widget, `${where}: the editor has no ${variant} chooser`);
    assert.equal(widget.props.value, shown, `${where}: the chooser shows the stored look`);
    const offered = (widget.props.options as readonly { value: string }[]).map((option) => option.value);
    assert.deepEqual(offered, values, `${where}: the editor offers the spec's looks`);
    const before = written.length;
    (widget.props.onChange as (value: string) => void)(next);
    assert.equal(written.length, before + 1, `${where}: choosing a look writes once`);
    return written[before];
  };

  const readers = input.readers ?? fixedReaders(loadContent(DOCTOR_EXAMPLE));
  const preview = (props: Record<string, unknown>): string => {
    const node = registry[type]({ props: resolveLocale(props, locale), locale, as, readers });
    return siteHtml(node as ReactNode, locale);
  };

  const chosenBag = choose(bag, variantSpec.default, look);
  assert.deepEqual(chosenBag, { ...bag, [variant]: look }, `${where}: only the look is written`);
  const present = preview(bag);
  const chosen = preview(chosenBag);
  assert.notEqual(chosen, present, `${where}: the preview does not follow the choice`);

  const backBag = choose(chosenBag, look, variantSpec.default);
  const back = preview(backBag);
  assert.equal(back, present, `${where}: switching back changes the markup`);
  for (const [key, value] of Object.entries(bag)) assert.deepEqual(backBag[key], value, `${where}: switching back changes ${key}`);

  return { present, chosen, back, written };
}
