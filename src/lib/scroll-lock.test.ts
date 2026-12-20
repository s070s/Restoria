import assert from "node:assert/strict";
import { test } from "node:test";
import { lockPageScroll, type ScrollLockHost } from "@/lib/scroll-lock";

/** RS-UI-C08: the page behind an open photo does not scroll, and comes back where it was. */

const styles = (given: Partial<Record<"overflow" | "position" | "top" | "left" | "right" | "paddingRight", string>> = {}) => ({
  overflow: "",
  position: "",
  top: "",
  left: "",
  right: "",
  paddingRight: "",
  ...given,
});

function fakeWindow(clientWidth: number) {
  const scrolls: unknown[] = [];
  const host: ScrollLockHost = {
    scrollY: 640,
    innerWidth: 1280,
    scrollTo: (options) => void scrolls.push(options),
    document: { documentElement: { clientWidth, style: styles({ overflow: "clip" }) }, body: { style: styles({ paddingRight: "2px" }) } },
  };
  return { host, scrolls };
}

test("the lock fixes the body where the page was and keeps the scroll bar's room", () => {
  const { host } = fakeWindow(1265);
  lockPageScroll(host);
  assert.deepEqual(host.document.body.style, { overflow: "hidden", position: "fixed", top: "-640px", left: "0", right: "0", paddingRight: "15px" });
  assert.equal(host.document.documentElement.style.overflow, "hidden");
});

test("with no scroll bar the body's padding is left alone", () => {
  const { host } = fakeWindow(1280);
  lockPageScroll(host);
  assert.equal(host.document.body.style.paddingRight, "2px");
});

test("the unlock puts back every style and the scroll place, once", () => {
  const { host, scrolls } = fakeWindow(1265);
  const unlock = lockPageScroll(host);
  unlock();
  unlock();
  assert.deepEqual(host.document.body.style, styles({ paddingRight: "2px" }));
  assert.deepEqual(host.document.documentElement.style, styles({ overflow: "clip" }));
  assert.deepEqual(scrolls, [{ top: 640, left: 0, behavior: "instant" }]);
});
