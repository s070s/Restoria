"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { asLocalized, asPath, localizedOrNull } from "@/lib/editor-values";
import { PAGE_GROUP_LEGENDS } from "@/lib/field-specs/page";
import { pageLabel, pageLabelGreek } from "@/lib/page-labels";
import type { LookHint } from "@/lib/section-look-hints";
import { DEFAULT_PAGE_KIND, isPageKind, PAGE_KINDS, type PageKind } from "@/lib/page-kinds";
import { LEGAL_SLUGS } from "@/lib/legal-slugs";
import { menuTitleProblem, nextNavOrder, pageTitleProblem, setPageEnabled, validateNewPageSlug } from "@/lib/page-ops";
import type { Content } from "@/lib/schema";
import { replacePage, type Page } from "@/lib/section-ops";
import { greeklishSlug } from "@/lib/slug";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { AUTOFOCUS, Dialog } from "./dialogs";
import { RequiredLegend, RequiredMark } from "./required-mark";
import { useEditor, type PageNav } from "./editor-context";
import { FieldListStyles } from "./field-kit-lists";
import { MoreHint } from "./more-hint";
import { PageDialogActions, PageDialogKindField, PageSettingsEnabled, PageSettingsNav, PageSettingsSeo } from "./page-settings-parts";

/**
 * A page's own settings and the dialogs that make a page (plan 34, DESIGN §3.9/§4.1).
 *
 * - `PageSettings` is what the Σελίδες tab shows while no section is selected: the page's switch, its place in
 *   the menu, what search engines and share cards show for it, and its behaviours. The switch, the menu label and
 *   area, and the SEO fields are `PAGE_FIELD_SPECS` drawn by `FieldsEditor` — the same widgets, labels and target
 *   sizes as a section's fields; the menu order and menu group have their own widgets (see `field-specs/page.ts`).
 * - `PageDialog` is «Νέα σελίδα» and «Διπλότυπο σελίδας»: it asks only for the Greek title and shows, live,
 *   the address it becomes (`greeklishSlug`), editable under «Αλλαγή»; problems appear inline as full sentences,
 *   and the dialog says that the address cannot change later.
 *
 * The writes are `page-ops.ts` / `section-ops.ts`; the helpers below turn a page into the bags the field loop
 * edits and back (pure, tested).
 */

type Nav = PageNav;

/** A page's address as the owner reads it: `/el` for the home page, else `/el/<slug>`. */
export function pageAddress(slug: string): string {
  return slug === "home" ? "/el" : `/el/${slug}`;
}

/**
 * What the page list calls each page, in order: its label (`pageLabel`), plus its address where another page
 * has the same label — so no two rows, and no two «Ενέργειες σελίδας» buttons, share a name.
 */
export function pageListNames(pages: readonly Pick<Page, "slug" | "nav">[]): string[] {
  const labels = pages.map((page) => pageLabel(page));
  return labels.map((label, index) => (labels.indexOf(label) !== labels.lastIndexOf(label) ? `${label} (${pageAddress(pages[index].slug)})` : label));
}

/** The title a copy of a page named `label` starts with; `number` 2, 3… for a second, third copy. */
export function copyTitle(label: string, number = 1): string {
  const name = label.replace(/^\//, "");
  // ui-text-keep: the copy's title is the page's Greek title (site content) and gives its address, so it stays Greek.
  return number === 1 ? `${name} (διπλότυπο)` : `${name} (διπλότυπο ${number})`;
}

/**
 * The title the copy dialog starts with: the first one whose address no page has yet, so copying the same page again
 * proposes «… (διπλότυπο 2)» and /…-diplotypo-2 instead of an address already taken (audit 38 PAGES-05).
 */
export function freeCopyTitle(content: Pick<Content, "pages">, label: string): string {
  const taken = new Set(content.pages.map((page) => page.slug));
  // At most one more try than there are pages: some number is then free.
  for (let number = 1; number <= content.pages.length + 1; number += 1) {
    const title = copyTitle(label, number);
    if (!taken.has(greeklishSlug(title))) return title;
  }
  return copyTitle(label);
}

/**
 * What the delete confirmation says: what goes with the page, and that «Αναίρεση» brings it back. With
 * `lasting` — a page at an address «Νέα σελίδα» never takes (`isSystemSlug`, `page-ops.ts`) — also that nothing
 * else in the editor brings it back, and the switch that takes it off the site without deleting it.
 */
export function deletePageMessage(name: string, sections: number, lasting = false): string {
  const what =
    sections === 0
      ? ui("Η σελίδα «{name}» θα διαγραφεί.", { name })
      : sections === 1
        ? ui("Η σελίδα «{name}» θα διαγραφεί μαζί με την ενότητά της.", { name })
        : ui("Η σελίδα «{name}» θα διαγραφεί μαζί με τις {sections} ενότητές της.", { name, sections });
  const undo = ui("{what} Όσο ο επεξεργαστής μένει ανοιχτός, μπορείτε να την επαναφέρετε με «Αναίρεση».", { what });
  if (!lasting) return undo;
  return ui(
    "{undo} Μετά δεν επαναφέρεται: η σελίδα αυτή έχει σταθερή διάταξη και δεν δημιουργείται ξανά με το «Νέα σελίδα». Αν θέλετε μόνο να μην εμφανίζεται στον ιστότοπο, απενεργοποιήστε το «Ενεργή σελίδα» στις ρυθμίσεις της.",
    { undo },
  );
}

/** The sentence announced (and shown in the notice line with «Αναίρεση») after a page command. */
export function pageAnnouncement(change: "added" | "duplicated" | "renamed" | "deleted", name: string, other = ""): string {
  switch (change) {
    case "added":
      return ui("Η σελίδα «{name}» δημιουργήθηκε.", { name });
    case "duplicated":
      return ui("Δημιουργήθηκε διπλότυπο της σελίδας «{name}»: «{other}».", { name, other });
    case "renamed":
      return ui("Η σελίδα «{name}» μετονομάστηκε σε «{other}».", { name, other });
    case "deleted":
      return ui("Η σελίδα «{name}» διαγράφηκε.", { name });
  }
}

/** The sentence announced after a page moved in the menu (UXF2-B4-B): left/right in the bar, up/down in a group. */
export function pageMoveAnnouncement(name: string, area: "top" | "group", move: "earlier" | "later"): string {
  if (area === "group") {
    return move === "earlier"
      ? ui("Η σελίδα «{name}» μετακινήθηκε πάνω στην ομάδα.", { name })
      : ui("Η σελίδα «{name}» μετακινήθηκε κάτω στην ομάδα.", { name });
  }
  return move === "earlier"
    ? ui("Η σελίδα «{name}» μετακινήθηκε αριστερά στο μενού.", { name })
    : ui("Η σελίδα «{name}» μετακινήθηκε δεξιά στο μενού.", { name });
}

/** `pages[].seo` from the bag the SEO fields edit: `null` once every field is empty, so an untouched page stores nothing. */
export function seoFromBag(bag: Record<string, unknown>): Page["seo"] {
  const seo = { title: asLocalized(bag.title), description: asLocalized(bag.description), ogImage: asPath(bag.ogImage) };
  return localizedOrNull(seo.title) === null && localizedOrNull(seo.description) === null && seo.ogImage === null ? null : seo;
}

/**
 * Which SEO fields a page's settings draw. The site has ONE share image — `resolveShareImage()`
 * (`src/lib/share-image.ts`) reads the home page's `seo.ogImage` and no page sets an `openGraph` of its own
 * (`src/lib/seo.ts`) — so «Εικόνα κοινοποίησης» is drawn in the home page's settings only, as the site's. On any
 * other page the field would show a chosen photo that no share card ever uses. A value such a page already
 * stores stays in its bag (a hidden field's value is never dropped).
 */
export function seoFieldShown(slug: string, field: string): boolean {
  return field !== "ogImage" || slug === "home";
}

/** Under «Google και κοινοποίηση»: what an empty field falls back to — the image's chain is `resolveOgImage()`'s. */
export const SEO_HINT_HOME: LookHint = {
  short: "Ο τίτλος και η περιγραφή που μένουν κενά συμπληρώνονται αυτόματα από τα προεπιλεγμένα κείμενα. Η εικόνα κοινοποίησης ισχύει για όλες τις σελίδες του ιστότοπου.",
  // The .svg clause is a technical detail: behind «Περισσότερα» (V3-9).
  more: "Αν η εικόνα μείνει κενή, χρησιμοποιείται το λογότυπο και, όταν αυτό λείπει ή είναι αρχείο .svg, ο σύνδεσμος εμφανίζεται χωρίς εικόνα.",
};
export const SEO_HINT_PAGE =
  "Ο τίτλος και η περιγραφή που μένουν κενά συμπληρώνονται αυτόματα από τα προεπιλεγμένα κείμενα. Η εικόνα κοινοποίησης είναι μία για όλο τον ιστότοπο: την ορίζετε στις ρυθμίσεις της αρχικής σελίδας.";

/** The menu entry a page joins the menu with: named as the page list names it, last in the header menu (the home page first). */
export function defaultNav(content: Content, page: Pick<Page, "slug" | "nav" | "navLeft">): Nav {
  // A legal page belongs in the footer's legal row, where the site puts it.
  const area = LEGAL_SLUGS.has(page.slug) ? "legal" : "header";
  return {
    label: { el: pageLabelGreek(page).replace(/^\//, ""), en: "" },
    order: page.slug === "home" ? 0 : nextNavOrder(content, area),
    area,
    group: null,
  };
}

/**
 * A menu entry after an edit of `bag` (the entry's own keys). Only a header page other than the home page can
 * sit in a menu group, and only in one the site has (the schema refuses anything else), so a page that moves to
 * the footer's legal row leaves its group.
 */
export function navFromBag(slug: string, current: Nav, bag: Record<string, unknown>, groupKeys: readonly string[]): Nav {
  const area = bag.area === "legal" ? "legal" : "header";
  const group = typeof bag.group === "string" && area === "header" && slug !== "home" && groupKeys.includes(bag.group) ? bag.group : null;
  const order = typeof bag.order === "number" && Number.isInteger(bag.order) ? bag.order : current.order;
  // `inFooter` is written only while true (and only for a header page: a legal page is in the footer already).
  const nav: Nav = { label: asLocalized(bag.label), order, area, group };
  if (bag.inFooter === true && area === "header" && slug !== "home") nav.inFooter = true;
  return nav;
}

/**
 * The menu entry a page joins the menu with when «Εμφάνιση στο μενού» is switched on again: the one it had when
 * it was switched off (`remembered` — its name, its order, its place), kept to what the site still allows (a
 * menu group that is gone meanwhile is left, `navFromBag`); with nothing remembered, `defaultNav`.
 */
export function rejoinedNav(content: Content, page: Pick<Page, "slug" | "nav" | "navLeft">, remembered: Nav | null): Nav {
  if (!remembered) return defaultNav(content, page);
  return navFromBag(
    page.slug,
    remembered,
    remembered,
    content.site.header.groups.map((group) => group.key),
  );
}

/**
 * `page` after «Εμφάνιση στο μενού» is switched `on` or off: out of the menu (`nav: null`, the entry it had
 * kept on the page as `navLeft`), or back in it with that entry — `rejoinedNav` — and `navLeft` removed. A page
 * already in the menu keeps its entry.
 */
export function pageInMenu(content: Content, page: Page, on: boolean): Page {
  const next: Page = { ...page };
  delete next.navLeft;
  if (!on) {
    const remembered = page.nav ?? page.navLeft;
    next.nav = null;
    if (remembered) next.navLeft = remembered;
    return next;
  }
  if (page.nav) return page;
  next.nav = rejoinedNav(content, page, page.navLeft ?? null);
  return next;
}

/** The line under «Τύπος σελίδας» (audit B4-30): what each type starts with, the visible sections `PAGE_KINDS` seeds. */
export const PAGE_KIND_HINT = "Κείμενο: ένας τίτλος και ελεύθερο κείμενο. Πολυμέσα: βίντεο από το YouTube και επεισόδια podcast.";

/** What a page dialog was opened for. */
export type PageDialogRequest = { kind: "add" } | { kind: "duplicate"; slug: string; label: string };

/** The input of the address that «Αλλαγή» opens takes the dialog's ref, to focus it. */
type SlugInputRef = ComponentProps<"input">["ref"];

/** «Τίτλος σελίδας»: the title input and, while the title is refused, why. */
function PageDialogTitleField({
  titleId,
  titleHintId,
  title,
  problem,
  onTitle,
}: {
  titleId: string;
  titleHintId: string;
  title: string;
  problem: string | null;
  onTitle: (next: string) => void;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={titleId} className="admin-dialog-label">
        {ui("Τίτλος σελίδας")}
        <RequiredMark />
      </label>
      <input
        id={titleId}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("title", "text")}`}
        value={title}
        autoComplete="off"
        onChange={(event) => onTitle(event.target.value)}
        {...{ [AUTOFOCUS]: "" }}
      />
      {problem !== null ? (
        <p id={titleHintId} className="admin-dialog-hint">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

/** The address the title becomes: shown with «Αλλαγή», or an input once the owner edits it; its problem and the «cannot change later» line. */
function PageDialogAddressField({
  slugId,
  slugRef,
  slug,
  editing,
  addressText,
  slugProblem,
  attempted,
  onEdit,
  onSlug,
}: {
  slugId: string;
  slugRef: SlugInputRef;
  slug: string;
  editing: boolean;
  addressText: string;
  slugProblem: string | null;
  attempted: boolean;
  onEdit: () => void;
  onSlug: (next: string) => void;
}) {
  const errorId = `${slugId}-error`;
  const hintId = `${slugId}-hint`;
  return (
    <div className="admin-dialog-field">
      {editing ? (
        <>
          <label htmlFor={slugId} className="admin-dialog-label">
            {ui("Διεύθυνση σελίδας")}
            <RequiredMark />
          </label>
          <div className="page-address-edit">
            <span aria-hidden="true">/el/</span>
            <input
              ref={slugRef}
              id={slugId}
              aria-required="true"
              className={`admin-dialog-input ${fieldSizeClass("slug", "text")}`}
              value={slug}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={slugProblem ? true : undefined}
              aria-describedby={slugProblem ? `${errorId} ${hintId}` : hintId}
              onChange={(event) => onSlug(event.target.value)}
            />
          </div>
        </>
      ) : (
        <p className="page-address">
          <span>
            {ui("Διεύθυνση σελίδας:")} <code>{addressText}</code>
          </span>
          <button type="button" className="button-ghost" aria-label={ui("Αλλαγή διεύθυνσης σελίδας")} onClick={onEdit}>
            {ui("Αλλαγή")}
          </button>
        </p>
      )}
      {slugProblem ? (
        <p id={errorId} className="admin-dialog-error" role={attempted ? "alert" : undefined}>
          {ui(slugProblem)}
        </p>
      ) : null}
      <p id={hintId} className="admin-dialog-hint">
        {ui("Η διεύθυνση δεν μπορεί να αλλάξει αργότερα.")}
      </p>
    </div>
  );
}

/**
 * «Νέα σελίδα» / «Διπλότυπο σελίδας»: the title, the address derived from it, and «Δημιουργία». `onSubmit`
 * gets an address `validateNewPageSlug` accepts and a non-empty title.
 */
export function PageDialog({
  content,
  request,
  onSubmit,
  onClose,
}: {
  content: Content;
  request: PageDialogRequest;
  onSubmit: (slug: string, title: string, kind: PageKind) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(request.kind === "duplicate" ? freeCopyTitle(content, request.label) : "");
  // `null` while the address follows the title; a string once «Αλλαγή» made it the owner's own.
  const [ownSlug, setOwnSlug] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [kind, setKind] = useState<PageKind>(DEFAULT_PAGE_KIND);
  const kindId = useId();
  const kindHintId = useId();
  const titleId = useId();
  const titleHintId = useId();
  const slugId = useId();
  const slugRef = useRef<HTMLInputElement>(null);
  const slug = ownSlug ?? greeklishSlug(title);
  const editing = ownSlug !== null;
  const titleProblem = pageTitleProblem(title);
  const titleEmpty = titleProblem !== null;
  // Shown once there is something to judge: a title, or an address the owner typed.
  const slugProblem = titleEmpty && !editing ? null : validateNewPageSlug(content, slug);

  useEffect(() => {
    if (editing) slugRef.current?.focus();
  }, [editing]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (titleEmpty) return;
    const problem = validateNewPageSlug(content, slug);
    if (problem) {
      // The address keeps following the title: it only becomes the owner's own through «Αλλαγή» or typing (audit 38 PAGES-04).
      setAttempted(true);
      if (editing) slugRef.current?.focus();
      return;
    }
    onSubmit(slug, title.trim(), kind);
  };

  // Picking a type proposes its usual title while the title is empty or still the previous type's proposal.
  const pickKind = (next: string) => {
    if (!isPageKind(next)) return;
    const proposal = PAGE_KINDS[kind].suggestedTitle;
    if (title.trim() === "" || title === proposal) setTitle(PAGE_KINDS[next].suggestedTitle);
    setKind(next);
    setAttempted(false);
  };

  return (
    <Dialog
      open
      lightDismiss={false}
      title={request.kind === "add" ? "Νέα σελίδα" : "Διπλότυπο σελίδας"}
      description={
        request.kind === "add"
          ? "Η νέα σελίδα ξεκινά με τις ενότητες του τύπου της και μπαίνει στο τέλος του μενού."
          : ui("Το διπλότυπο παίρνει τις ενότητες της σελίδας «{name}» και μπαίνει στο μενού με τον δικό του τίτλο.", { name: request.label })
      }
      onClose={onClose}
    >
      <style href="admin-page-settings" precedence="default">
        {PAGE_STYLES}
      </style>
      <form onSubmit={submit} noValidate>
        <RequiredLegend />
        {request.kind === "add" ? <PageDialogKindField kindId={kindId} kindHintId={kindHintId} kind={kind} hint={PAGE_KIND_HINT} onPick={pickKind} /> : null}
        <PageDialogTitleField
          titleId={titleId}
          titleHintId={titleHintId}
          title={title}
          problem={titleProblem}
          onTitle={(next) => {
            setTitle(next);
            setAttempted(false);
          }}
        />
        <PageDialogAddressField
          slugId={slugId}
          slugRef={slugRef}
          slug={slug}
          editing={editing}
          addressText={slug ? pageAddress(slug) : "/el/…"}
          slugProblem={slugProblem}
          attempted={attempted}
          onEdit={() => setOwnSlug(slug)}
          onSlug={(next) => {
            setOwnSlug(next);
            setAttempted(false);
          }}
        />
        <PageDialogActions titleEmpty={titleEmpty} titleHintId={titleHintId} onClose={onClose} />
      </form>
    </Dialog>
  );
}

/** «Ρυθμίσεις σελίδας» for `page` (see the file comment). Drawn inside the tab's `<fieldset>`, which a read-only site disables. */
export function PageSettings({ page, content }: { page: Page; content: Content }) {
  const { setContent } = useEditor();
  const slug = page.slug;
  const home = slug === "home";
  const nav = page.nav;
  const groups = content.site.header.groups;
  const menuToggleId = useId();
  const footerToggleId = useId();
  // The Greek menu title is the link's text; an empty one silently takes the page out of the menu.
  const menuLabelProblem = nav ? menuTitleProblem(nav.label.el) : null;

  /** Writes a change of this page into the latest document (found by its address, which never changes). */
  const update = (change: (current: Page, doc: Content) => Page) =>
    setContent((doc) => {
      const current = doc.pages.find((candidate) => candidate.slug === slug);
      return current ? replacePage(doc, change(current, doc)) : doc;
    });
  const writeNav = (bag: Record<string, unknown>) =>
    update((current, doc) => ({
      ...current,
      nav: navFromBag(
        slug,
        current.nav ?? defaultNav(doc, current),
        { ...current.nav, ...bag },
        doc.site.header.groups.map((group) => group.key),
      ),
    }));

  return (
    <div className="field-group">
      <FieldListStyles />
      <p className="field-desc">
        {ui("Σελίδα «{name}», στη διεύθυνση {address}.", { name: pageLabel(page), address: pageAddress(slug) })}
      </p>
      <PageSettingsEnabled slug={slug} home={home} enabled={page.enabled} onEnabled={(next) => setContent((doc) => setPageEnabled(doc, slug, next.enabled === true))} />

      <PageSettingsNav
        home={home}
        nav={nav}
        groups={groups}
        menuToggleId={menuToggleId}
        footerToggleId={footerToggleId}
        menuLabelProblem={menuLabelProblem}
        // The entry the page leaves the menu with stays on the page (`navLeft`): switched on again, even after a reload, it gets its own name back.
        onInMenu={(on) => update((current, doc) => pageInMenu(doc, current, on))}
        onNavChange={writeNav}
      />

      <PageSettingsSeo
        page={page}
        home={home}
        content={content}
        hint={home ? <MoreHint hint={SEO_HINT_HOME} about={ui(PAGE_GROUP_LEGENDS.seo)} /> : ui(SEO_HINT_PAGE)}
        isShown={(name) => seoFieldShown(slug, name)}
        onSeo={(next) => update((current) => ({ ...current, seo: seoFromBag(next) }))}
      />
    </div>
  );
}

const PAGE_STYLES = `
.page-address { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.75rem; margin: 0; overflow-wrap: anywhere; }
.page-address code, .page-address-edit > span { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9rem; }
.page-address-edit { display: flex; align-items: center; gap: 0.3rem; }
.page-address-edit > span { color: ${P.muted}; }
.page-address-edit .admin-dialog-input { flex: 1; min-width: 0; }
`;
