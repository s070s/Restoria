import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyPreviewLink, editorLinkAction, leavesClickToPage } from "./preview-links";

const ORIGIN = "http://localhost:3000";

test("a locale-prefixed internal path navigates to its first segment as the page slug", () => {
  assert.deepEqual(classifyPreviewLink(`${ORIGIN}/el/menu`, ORIGIN), { kind: "navigate", slug: "menu" });
  assert.deepEqual(classifyPreviewLink("/en/contact/", ORIGIN), { kind: "navigate", slug: "contact" });
  assert.deepEqual(classifyPreviewLink("/el/blog/summer", ORIGIN), { kind: "navigate", slug: "blog" });
});

test("the locale root is the home page", () => {
  assert.deepEqual(classifyPreviewLink(`${ORIGIN}/el`, ORIGIN), { kind: "navigate", slug: "home" });
  assert.deepEqual(classifyPreviewLink(`${ORIGIN}/en/`, ORIGIN), { kind: "navigate", slug: "home" });
});

test("a fragment on an internal link is carried as hash", () => {
  assert.deepEqual(classifyPreviewLink("/el/contact#map", ORIGIN), { kind: "navigate", slug: "contact", hash: "#map" });
});

test("same-origin links outside the locale tree pass through (hash modals, media files, the preview route itself)", () => {
  assert.deepEqual(classifyPreviewLink(`${ORIGIN}/admin/preview#modal-abc`, ORIGIN), { kind: "passthrough" });
  assert.deepEqual(classifyPreviewLink("#", ORIGIN), { kind: "passthrough" });
  assert.deepEqual(classifyPreviewLink("/media/menu/gyros.jpg", ORIGIN), { kind: "passthrough" });
  assert.deepEqual(classifyPreviewLink("/election", ORIGIN), { kind: "passthrough" });
});

test("non-http schemes pass through to the browser", () => {
  assert.deepEqual(classifyPreviewLink("tel:+302101234567", ORIGIN), { kind: "passthrough" });
  assert.deepEqual(classifyPreviewLink("mailto:info@example.com", ORIGIN), { kind: "passthrough" });
});

test("another origin is external", () => {
  assert.deepEqual(classifyPreviewLink("https://www.doctoranytime.gr/x", ORIGIN), { kind: "external" });
  assert.deepEqual(classifyPreviewLink("http://localhost:4173/el/menu", ORIGIN), { kind: "external" });
});

test("an unparseable href passes through", () => {
  assert.deepEqual(classifyPreviewLink("http://", ORIGIN), { kind: "passthrough" });
});

/* ---- editorLinkAction (plan 34, DESIGN §3.5): the preview never leaves itself and never calls anyone ---- */

const PREVIEW = "http://127.0.0.1:3200/admin/preview";
const at = (href: string, target = "") => editorLinkAction({ href, target }, PREVIEW);

test("editorLinkAction: an internal locale link switches the editor's page, with its fragment", () => {
  assert.deepEqual(at("http://127.0.0.1:3200/el/about"), { kind: "navigate", slug: "about" });
  assert.deepEqual(at("/en/"), { kind: "navigate", slug: "home" });
  assert.deepEqual(at("/el/contact#map"), { kind: "navigate", slug: "contact", hash: "#map" });
  assert.deepEqual(at("/el/services", "_self"), { kind: "navigate", slug: "services" }, "_self stays in the frame");
});

test("editorLinkAction: phone, mail, SMS and messenger links are blocked", () => {
  for (const href of [
    "tel:+302101234567",
    "mailto:info@example.com",
    "sms:+306900000000",
    "viber://chat?number=%2B306900000000",
    "whatsapp://send?phone=306900000000",
    "javascript:alert(1)",
  ]) {
    assert.deepEqual(at(href), { kind: "block" }, href);
  }
});

test("editorLinkAction: another origin is blocked, whatever it looks like", () => {
  for (const href of [
    "https://wa.me/306900000000",
    "https://www.doctoranytime.gr/giatros/x",
    "https://maps.google.com/?q=x",
    "http://localhost:3200/el/about",
    "//evil.example/el/about",
  ]) {
    assert.deepEqual(at(href), { kind: "block" }, href);
  }
});

test("editorLinkAction: any target but the frame itself is blocked, internal links included", () => {
  for (const target of ["_blank", "_top", "_parent", "named-window", " _BLANK "]) {
    assert.deepEqual(at("/el/about", target), { kind: "block" }, target);
  }
});

test("editorLinkAction: a same-origin file or route outside the locale tree is blocked (it would navigate the frame away)", () => {
  assert.deepEqual(at("/media/menu.pdf"), { kind: "block" });
  assert.deepEqual(at("/admin"), { kind: "block" });
  assert.deepEqual(at("/restoria/sites/x/media/a.jpg"), { kind: "block" });
  assert.deepEqual(at("/admin/preview?x=1#a"), { kind: "block" }, "another query is another document");
});

test("editorLinkAction: a fragment of the preview's own document stays (CSS :target modals, the fallback's close button)", () => {
  assert.deepEqual(at("http://127.0.0.1:3200/admin/preview#modal-visit-note"), { kind: "fragment" });
  assert.deepEqual(at("http://127.0.0.1:3200/admin/preview#"), { kind: "fragment" });
  assert.deepEqual(at("#modal-x"), { kind: "fragment" });
  assert.deepEqual(at("http://127.0.0.1:3200/admin/preview"), { kind: "block" }, "a reload of the frame is no fragment");
});

test("D2: a service's own page (/services/<slug>) navigates with the service named; the hub page alone does not", () => {
  assert.deepEqual(classifyPreviewLink("/el/services/elenxos-ypertasis", ORIGIN), { kind: "navigate", slug: "services", service: "elenxos-ypertasis" });
  assert.deepEqual(classifyPreviewLink("/en/services/consultation/#faq", ORIGIN), { kind: "navigate", slug: "services", hash: "#faq", service: "consultation" });
  assert.deepEqual(classifyPreviewLink("/el/services", ORIGIN), { kind: "navigate", slug: "services" }, "«Όλες οι υπηρεσίες»: the page itself");
  assert.deepEqual(editorLinkAction({ href: "/el/services/consultation" }, `${ORIGIN}/admin/preview`), { kind: "navigate", slug: "services", service: "consultation" });
});

test("a read-only view with no editor around it leaves a click inside a section to the page (a click play hears it), except a pop-up's button or a link to another place; an editor's frame keeps every click", () => {
  const fragment = editorLinkAction({ href: "#a04" }, `${ORIGIN}/restoria/sites/x/view`);
  assert.deepEqual(fragment, { kind: "fragment" });
  assert.equal(leavesClickToPage(true, null, false), true, "a click that is no link");
  assert.equal(leavesClickToPage(true, fragment, false), true, "a link to a place on the page");
  assert.equal(leavesClickToPage(true, fragment, true), false, "a pop-up's button");
  assert.equal(leavesClickToPage(true, { kind: "block" }, false), false, "an external link stays blocked");
  assert.equal(leavesClickToPage(true, { kind: "navigate", slug: "menu" }, false), false, "a page link is the frame's");
  assert.equal(leavesClickToPage(false, null, false), false, "inside an editor's frame the editor owns the click");
  assert.equal(leavesClickToPage(false, fragment, false), false);
});
