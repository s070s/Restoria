/**
 * What the live preview does with a click on an `<a>` inside its iframe
 * (live-preview fidelity design, Part A Unit 3 "Navigation inside the
 * preview"). Pure: `PreviewApp.tsx` supplies `anchor.href` (already absolute
 * in the DOM) and `window.location.origin`.
 *
 * - `navigate`: a same-origin `/el/…` or `/en/…` path — the parent editor
 *   switches to that page (`PREVIEW_NAVIGATE`); the iframe itself never
 *   leaves `/admin/preview`.
 * - `external`: another http(s) origin.
 * - `passthrough`: everything else — `#modal-…` hash links (a freeform
 *   pop-up, opened by `PopupLinks`), `/media/…` files, `tel:`/`mailto:`.
 *
 * `editorLinkAction` (below) is the rule the preview applies on top of this.
 */
type PreviewLinkAction =
  | { kind: "navigate"; slug: string; hash?: string; service?: string }
  | { kind: "external" }
  | { kind: "passthrough" };

/** `/el`, `/el/`, `/el/menu` — but not `/election`. */
const LOCALE_PREFIX = /^\/(?:el|en)(?=\/|$)/;

/** The first part of a service's own address, `/services/<slug>` (`SERVICES_BASE` without its slash). */
const SERVICES_SEGMENT = "services";

export function classifyPreviewLink(href: string, currentOrigin: string): PreviewLinkAction {
  let url: URL;
  try {
    url = new URL(href, currentOrigin);
  } catch {
    return { kind: "passthrough" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { kind: "passthrough" };
  if (url.origin !== currentOrigin) return { kind: "external" };
  if (!LOCALE_PREFIX.test(url.pathname)) return { kind: "passthrough" };
  const rest = url.pathname.replace(LOCALE_PREFIX, "").replace(/^\/+|\/+$/g, "");
  const [first, second] = rest.split("/");
  const slug = first || "home";
  // `/services/<slug>`: a service's own page (D2), which the preview shows with the draft's data.
  const service = slug === SERVICES_SEGMENT && second ? { service: second } : {};
  return { kind: "navigate", slug, ...(url.hash ? { hash: url.hash } : {}), ...service };
}

/**
 * What the editor's preview (plan 34, DESIGN §3.5 "editor surface") does with a link:
 * - `navigate`: an internal `/el|/en/…` link — the editor switches page (`PREVIEW_NAVIGATE`);
 * - `fragment`: a `#…` link into the preview's own document (a freeform `#modal-…` trigger, the
 *   fallback renderer's close button) — the browser scrolls or the pop-up opens, and the frame stays
 *   on `/admin/preview`;
 * - `block`: everything else — `tel:`, `mailto:`, `sms:`, `viber:`, `whatsapp:`, another origin, a
 *   same-origin file such as `/media/…`, and any link with a `target` other than the frame itself
 *   (`_blank` opens a popup, `_top`/`_parent` would replace the editor). The preview is same-origin
 *   with the editor's write routes, so it never leaves itself and never calls anyone.
 *
 * `documentHref` is the preview's own `location.href`.
 */
export type EditorLinkAction =
  | { kind: "navigate"; slug: string; hash?: string; service?: string }
  | { kind: "fragment" }
  | { kind: "block" };

const BLOCK: EditorLinkAction = { kind: "block" };

export function editorLinkAction(anchor: { href: string; target?: string }, documentHref: string): EditorLinkAction {
  const target = (anchor.target ?? "").trim().toLowerCase();
  if (target !== "" && target !== "_self") return BLOCK;
  let doc: URL;
  let url: URL;
  try {
    doc = new URL(documentHref);
    url = new URL(anchor.href, doc);
  } catch {
    return BLOCK;
  }
  const action = classifyPreviewLink(url.href, doc.origin);
  if (action.kind === "navigate") return action;
  if (action.kind === "external") return BLOCK;
  // A fragment of this very document: same origin, path and query, and the href carries a `#`
  // (`new URL("#", …).hash` is "", so the raw href is what says it is one).
  const sameDocument = url.origin === doc.origin && url.pathname === doc.pathname && url.search === doc.search;
  return sameDocument && anchor.href.includes("#") ? { kind: "fragment" } : BLOCK;
}

/**
 * Whether the frame leaves a click inside a section to the page itself: only a read-only view with no editor around it (`standalone`,
 * its own parent window), where nothing is selected or edited, and only for a click that is not a link, or a link to a place on this
 * page (a pop-up's button stays the frame's). The page's own script (a click play) then hears the click, as on the site; in an
 * editor's frame the editor owns every click inside a section.
 */
export function leavesClickToPage(standalone: boolean, link: EditorLinkAction | null, opensPopup: boolean): boolean {
  return standalone && !opensPopup && (link === null || link.kind === "fragment");
}
