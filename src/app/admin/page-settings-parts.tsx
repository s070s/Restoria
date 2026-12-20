"use client";

import type { ReactNode } from "react";
import { withDerivedIdentity } from "@/lib/derived-identity";
import { PAGE_FIELD_PREFIX, PAGE_FIELD_SPECS, PAGE_GROUP_LEGENDS } from "@/lib/field-specs/page";
import { navGroupName, UNTITLED_GROUP_NOTE } from "@/lib/field-specs/site";
import type { PageKind } from "@/lib/page-kinds";
import { canDeletePage } from "@/lib/page-ops";
import type { Content } from "@/lib/schema";
import type { Page } from "@/lib/section-ops";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import type { PageNav } from "./editor-context";
import { FieldShell, NumberField, ToggleRow } from "./field-kit";
import { FieldsEditor } from "./spec-editor";
import { TitleSuffixContext } from "./title-suffix-context";

/** The pieces of the page dialog and of a page's settings (`page-settings.tsx` keeps their state and handlers). */

type Nav = PageNav;

/** «Τύπος σελίδας»: the page type chooser with the line under it (only a new page asks for it). */
export function PageDialogKindField({ kindId, kindHintId, kind, hint, onPick }: { kindId: string; kindHintId: string; kind: PageKind; hint: string; onPick: (next: string) => void }) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={kindId} className="admin-dialog-label">
        {ui("Τύπος σελίδας")}
      </label>
      <select
        id={kindId}
        className={`admin-dialog-input ${fieldSizeClass("", "select")}`}
        aria-describedby={kindHintId}
        value={kind}
        onChange={(event) => onPick(event.target.value)}
      >
        <option value="text">{ui("Κείμενο")}</option>
        <option value="media">{ui("Πολυμέσα")}</option>
      </select>
      <p id={kindHintId} className="admin-dialog-hint">
        {ui(hint)}
      </p>
    </div>
  );
}

/** «Άκυρο» and «Δημιουργία» (off while the title is refused). */
export function PageDialogActions({ titleEmpty, titleHintId, onClose }: { titleEmpty: boolean; titleHintId: string; onClose: () => void }) {
  return (
    <div className="admin-dialog-actions">
      <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onClose}>
        {ui("Άκυρο")}
      </button>
      <button type="submit" className="admin-dialog-button admin-dialog-primary" disabled={titleEmpty} aria-describedby={titleEmpty ? titleHintId : undefined}>
        {ui("Δημιουργία")}
      </button>
    </div>
  );
}


/** The page's switch, or the line saying why it cannot be switched off (the home and legal pages). */
export function PageSettingsEnabled({
  slug,
  home,
  enabled,
  onEnabled,
}: {
  slug: string;
  home: boolean;
  enabled: boolean;
  onEnabled: (next: Record<string, unknown>) => unknown;
}) {
  if (!canDeletePage(slug) && enabled) {
    return <p className="field-desc">{home ? ui("Η αρχική σελίδα είναι πάντα ενεργή.") : ui("Οι νομικές σελίδες είναι πάντα ενεργές.")}</p>;
  }
  return FieldsEditor({ fields: PAGE_FIELD_SPECS.page, value: { enabled }, onChange: onEnabled, pathPrefix: PAGE_FIELD_PREFIX.page });
}

/** The choice of the menu group a header entry sits under, and the note while that group has no title. */
function PageSettingsNavGroup({ nav, groups, onNavChange }: { nav: Nav; groups: Content["site"]["header"]["groups"]; onNavChange: (bag: Record<string, unknown>) => unknown }) {
  return (
    <>
      <FieldShell path="pages.nav.group">
        {(ids) => (
          <select
            id={ids.id}
            aria-describedby={ids.describedBy}
            className="field-input field-size-fit"
            value={nav.group ?? ""}
            onChange={(event) => onNavChange({ group: event.target.value })}
          >
            <option value="">{ui("Καμία ομάδα (κύριο στοιχείο του μενού)")}</option>
            {groups.map((group, index) => (
              <option key={group.key} value={group.key}>
                {navGroupName(group, index)}
              </option>
            ))}
          </select>
        )}
      </FieldShell>
      {groups.some((group) => group.key === nav.group && group.label.el.trim() === "") ? (
        <p className="field-desc" data-untitled-group="">
          {ui(UNTITLED_GROUP_NOTE)}
        </p>
      ) : null}
    </>
  );
}

/** The «Μενού» group: the page's place in the menu, its label, area, group, footer link and order. */
export function PageSettingsNav({
  home,
  nav,
  groups,
  menuToggleId,
  footerToggleId,
  menuLabelProblem,
  onInMenu,
  onNavChange,
}: {
  home: boolean;
  nav: Nav | null;
  groups: Content["site"]["header"]["groups"];
  menuToggleId: string;
  footerToggleId: string;
  menuLabelProblem: string | null;
  onInMenu: (on: boolean) => unknown;
  onNavChange: (bag: Record<string, unknown>) => unknown;
}) {
  return (
    <fieldset className="spec-group">
      <legend>{ui(PAGE_GROUP_LEGENDS.nav)}</legend>
      {home ? (
        <p className="field-desc">
          {ui(
            "Το κείμενο του συνδέσμου προς την αρχική σελίδα. Στο μενού του κινητού εμφανίζεται πάντα πρώτος· στο μενού του υπολογιστή μόνο αν το ορίσετε στις «Ρυθμίσεις ιστότοπου».",
          )}
        </p>
      ) : (
        <ToggleRow
          id={menuToggleId}
          checked={nav !== null}
          onChange={onInMenu}
          label={ui("Εμφάνιση στο μενού")}
          description={ui("— αν είναι ανενεργό, κανένας σύνδεσμος του ιστότοπου δεν οδηγεί σε αυτή τη σελίδα.")}
        />
      )}
      {nav || home
        ? FieldsEditor({
            fields: PAGE_FIELD_SPECS.nav,
            value: nav ?? { label: { el: "", en: "" } },
            onChange: onNavChange,
            pathPrefix: PAGE_FIELD_PREFIX.nav,
            // The home page's entry is its label alone: it is always first, and never in the footer's legal row.
            isShown: (field) => !home || field.name === "label",
          })
        : null}
      {menuLabelProblem ? (
        <p role="status" className="save-status save-status-warn">
          {ui(menuLabelProblem)}
        </p>
      ) : null}
      {nav && !home && nav.area === "header" && groups.length > 0 ? <PageSettingsNavGroup nav={nav} groups={groups} onNavChange={onNavChange} /> : null}
      {nav && !home && nav.area === "header" ? (
        <ToggleRow
          id={footerToggleId}
          checked={nav.inFooter === true}
          onChange={(inFooter) => onNavChange({ inFooter })}
          label={ui("Και στο υποσέλιδο")}
          description={ui("— ο σύνδεσμος εμφανίζεται και στο κάτω μέρος κάθε σελίδας.")}
        />
      ) : null}
      {nav && !home ? (
        // The ⋯ menu's «Μετακίνηση…» moves a page; the raw number is for the few who want to type it.
        <details className="admin-details">
          <summary>{ui("Για προχωρημένους")}</summary>
          <NumberField path="pages.nav.order" value={nav.order} min={0} max={999} step={1} onChange={(order) => onNavChange({ order })} />
        </details>
      ) : null}
    </fieldset>
  );
}

/** The «SEO» group: what search engines and share cards show for the page. */
export function PageSettingsSeo({
  page,
  home,
  content,
  hint,
  isShown,
  onSeo,
}: {
  page: Page;
  home: boolean;
  content: Content;
  hint: ReactNode;
  isShown: (name: string) => boolean;
  onSeo: (next: Record<string, unknown>) => unknown;
}) {
  return (
    <fieldset className="spec-group">
      <legend>{ui(PAGE_GROUP_LEGENDS.seo)}</legend>
      <p className="field-desc">
        {hint}
      </p>
      {/* The home page's title stands alone (`absolute`); every other page gets « | <site name>» after it. */}
      <TitleSuffixContext value={home ? null : withDerivedIdentity(content).identity.name}>
        {FieldsEditor({
          fields: PAGE_FIELD_SPECS.seo,
          value: page.seo ?? {},
          onChange: onSeo,
          pathPrefix: PAGE_FIELD_PREFIX.seo,
          isShown: (field) => isShown(field.name),
        })}
      </TitleSuffixContext>
    </fieldset>
  );
}
