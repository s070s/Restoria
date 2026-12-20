import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { BACK_SCROLL_AUTO_MS, BACK_SCROLL_SCRIPT } from "@/lib/back-scroll-script";

// AUD-04-c-001: Back/Forward must land on the place left; in-page jumps keep gliding.

type PopstateHandler = (event: { state: unknown }) => void;

function runScript() {
  const style = { scrollBehavior: "" };
  const handlers: PopstateHandler[] = [];
  const timers: { id: number; callback: () => void; delay: number }[] = [];
  const cleared: number[] = [];
  let nextTimerId = 1;
  const addEventListener = (type: string, handler: PopstateHandler) => {
    if (type === "popstate") handlers.push(handler);
  };
  const document = { documentElement: { style } };
  const setTimeout = (callback: () => void, delay: number) => {
    const id = nextTimerId++;
    timers.push({ id, callback, delay });
    return id;
  };
  const clearTimeout = (id: number) => {
    cleared.push(id);
  };
  new Function("addEventListener", "document", "setTimeout", "clearTimeout", BACK_SCROLL_SCRIPT)(
    addEventListener,
    document,
    setTimeout,
    clearTimeout,
  );
  return { style, handlers, timers, cleared };
}

test("back-scroll script: a popstate with Next's state sets scroll-behavior auto, the timer gives it back", () => {
  const { style, handlers, timers } = runScript();
  assert.equal(handlers.length, 1);
  handlers[0]({ state: { __NA: true } });
  assert.equal(style.scrollBehavior, "auto");
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, BACK_SCROLL_AUTO_MS);
  timers[0].callback();
  assert.equal(style.scrollBehavior, "");
});

test("back-scroll script: a popstate with a null state (a fragment jump) leaves scroll-behavior untouched", () => {
  const { style, handlers, timers } = runScript();
  handlers[0]({ state: null });
  assert.equal(style.scrollBehavior, "");
  assert.equal(timers.length, 0);
});

test("back-scroll script: two quick popstates clear the first timer", () => {
  const { handlers, timers, cleared } = runScript();
  handlers[0]({ state: { __NA: true } });
  handlers[0]({ state: { __NA: true } });
  assert.equal(timers.length, 2);
  assert.ok(cleared.includes(timers[0].id));
});

test("back-scroll script: one line, no closing script tag, never throws with every global undefined", () => {
  assert.ok(!BACK_SCROLL_SCRIPT.includes("\n") && !BACK_SCROLL_SCRIPT.includes("</script"));
  assert.doesNotThrow(() =>
    new Function("addEventListener", "document", "setTimeout", "clearTimeout", BACK_SCROLL_SCRIPT)(undefined, undefined, undefined, undefined),
  );
});

test("layout: <html> opts in to data-scroll-behavior and renders the back-scroll script", () => {
  const layout = readFileSync(join(process.cwd(), "src", "app", "[locale]", "layout.tsx"), "utf8");
  assert.match(layout, /<html [^>]*data-scroll-behavior="smooth"/);
  assert.ok(layout.includes("<script dangerouslySetInnerHTML={{ __html: BACK_SCROLL_SCRIPT }} />"));
});
