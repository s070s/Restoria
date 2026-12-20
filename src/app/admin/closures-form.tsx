"use client";

import { dateInputValue } from "@/lib/editor-values";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { LocalizedField, TextField } from "./field-kit";
import { SubgroupTitle, type SubgroupLevelChoice } from "./ui-kit/subgroup-title";

type Closure = Content["contact"]["closures"][number];

/**
 * «Κλειστό για διακοπές» (UXF2-B6-B): the days the office is closed whatever the weekly hours say. The contact section's
 * «open now» line then reads «Κλειστό έως και 25 Αυγ · διακοπές». Each closure is a small group (a fieldset named «Διακοπή 1»),
 * so a screen reader hears which row the two «Πρώτη μέρα» / «Τελευταία μέρα» boxes belong to.
 */
export function ClosuresForm({
  value,
  onChange,
  heading,
}: {
  value: readonly Closure[];
  onChange: (next: Closure[]) => void;
  /** One level below the heading the contact form sits under, as the hours' heading is; the surroundings' group level when not given. */
  heading?: SubgroupLevelChoice;
}) {
  const update = (index: number, patch: Partial<Closure>) => onChange(value.map((closure, position) => (position === index ? { ...closure, ...patch } : closure)));
  const remove = (index: number) => onChange(value.filter((_, position) => position !== index));
  // A new closure starts with both days empty, not today: a press by mistake must not close the office on the site.
  // Its date boxes show the red «Διαλέξτε ημερομηνία.» and the save keeps the closures as saved until both are picked.
  const add = () => onChange([...value, { from: "", to: "" }]);

  return (
    // The label path lets the command search lead here (`siteFieldTarget` finds the block even with no closure yet; AUD-09-e-002).
    <div className="field-group" data-label-path="contact.closures">
      <SubgroupTitle level={heading}>{ui("Κλειστό για διακοπές")}</SubgroupTitle>
      <p className="field-desc">{ui("Ημέρες που το ιατρείο είναι κλειστό, π.χ. διακοπές ή άδεια. Η σελίδα γράφει «Κλειστό έως και …» αντί για «Ανοιχτό τώρα».")}</p>
      {value.map((closure, index) => {
        const number = String(index + 1);
        const endsBeforeStart = closure.to !== "" && closure.from !== "" && closure.to < closure.from;
        return (
          <fieldset key={index} className="field-group">
            <legend className="field-label">{ui("Διακοπή {number}", { number })}</legend>
            <TextField path="contact.closures.from" type="date" value={dateInputValue(closure.from)} onChange={(from) => update(index, { from })} />
            <TextField path="contact.closures.to" type="date" value={dateInputValue(closure.to)} onChange={(to) => update(index, { to })} />
            {endsBeforeStart ? (
              <p role="status" className="save-status save-status-warn">
                {ui("Η τελευταία μέρα είναι πριν από την πρώτη.")}
              </p>
            ) : null}
            <LocalizedField path="contact.closures.label.el" value={closure.label ?? { el: "", en: "" }} onChange={(label) => update(index, { label })} />
            <button type="button" className="button-ghost" onClick={() => remove(index)} aria-label={ui("Αφαίρεση διακοπής {number}", { number })}>
              {ui("Αφαίρεση")}
            </button>
          </fieldset>
        );
      })}
      <button type="button" className="button-ghost" onClick={add}>
        {ui("+ Προσθήκη διακοπής")}
      </button>
    </div>
  );
}
