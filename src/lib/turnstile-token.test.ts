import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import {
  createTokenGate,
  ensureTurnstile,
  loadOnFirstInteraction,
  sendWithToken,
  TOKEN_WAIT_MS,
  tokenForSend,
  turnstileRenderOptions,
} from "@/lib/turnstile-token";

/** ENGINE2-07: a form that is sent before Turnstile has answered waits for the token instead of sending an empty one. */

test("a token already there is handed over at once", async () => {
  const gate = createTokenGate();
  gate.set("abc");
  assert.equal(await gate.wait(1000), "abc");
});

test("an early send waits and gets the token when the widget answers", async () => {
  const gate = createTokenGate();
  const waiting = gate.wait(1000);
  gate.set("late");
  assert.equal(await waiting, "late");
});

test("two early sends both get the token", async () => {
  const gate = createTokenGate();
  const first = gate.wait(1000);
  const second = gate.wait(1000);
  gate.set("both");
  assert.deepEqual(await Promise.all([first, second]), ["both", "both"]);
});

test("no token in time (the widget is blocked): an empty answer, never a hang", async () => {
  const gate = createTokenGate();
  assert.equal(await gate.wait(10), "");
  gate.set("after");
  assert.equal(await gate.wait(10), "after", "a token that arrives later is still kept");
});

test("a spent token is cleared, so the next send waits for a fresh one", async () => {
  const gate = createTokenGate();
  gate.set("once");
  gate.clear();
  assert.equal(await gate.wait(10), "");
});

test("an empty token from the widget does not wake a waiting send", async () => {
  const gate = createTokenGate();
  const waiting = gate.wait(30);
  gate.set("");
  assert.equal(await waiting, "");
});

/*
 * What `DefinitionForm` and `NewsletterFormFields` call before they post (`tokenForSend`), on the clock of the test:
 * `null` is their branch that sends nothing and shows the existing «security check did not pass» text. The components
 * themselves need a browser; this is their decision, run for real.
 */
describe("tokenForSend (the forms' token gate), on fake timers", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  test("no token ever arrives: null after TOKEN_WAIT_MS, not before, and nothing is posted meanwhile", async () => {
    const gate = createTokenGate();
    let settled = false;
    const decision = tokenForSend(gate, true).then((token) => {
      settled = true;
      return token;
    });
    mock.timers.tick(TOKEN_WAIT_MS - 1);
    await Promise.resolve();
    assert.equal(settled, false, "still waiting one millisecond before the limit");
    mock.timers.tick(1);
    assert.equal(await decision, null, "the form takes its failed branch");
  });

  test("the token arrives while the send waits: the send gets it and the timer is gone", async () => {
    const gate = createTokenGate();
    const decision = tokenForSend(gate, true);
    mock.timers.tick(TOKEN_WAIT_MS / 2);
    gate.set("fresh");
    assert.equal(await decision, "fresh");
    mock.timers.tick(TOKEN_WAIT_MS);
  });

  test("no widget drawn (the editor's preview, a form without a site key): an empty token at once, no wait", async () => {
    const gate = createTokenGate();
    assert.equal(await tokenForSend(gate, false), "");
  });

  test("cancel (the form was removed): the timer stops and the wait is never answered, so a removed form shows nothing", async () => {
    const gate = createTokenGate();
    let answered = false;
    void tokenForSend(gate, true).then(() => {
      answered = true;
    });
    gate.cancel();
    mock.timers.tick(TOKEN_WAIT_MS * 2);
    await Promise.resolve();
    assert.equal(answered, false);
    gate.set("later");
    assert.equal(await gate.wait(10), "later", "the gate stays usable after a cancel");
  });
});

/*
 * `sendWithToken` is the whole decision both forms (`DefinitionForm`, `NewsletterFormFields`) call: they post through it
 * and read `sent` to decide whether the widget is remounted (RES-ENG-01, RES-ENG-04).
 */
describe("sendWithToken (the forms' token-gated send), on fake timers", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  test("no token in time: no request, `sent` false (the form shows its failure text and keeps the widget)", async () => {
    const gate = createTokenGate();
    const requests: string[] = [];
    const attempt = sendWithToken(gate, true, async (token) => void requests.push(token));
    mock.timers.tick(TOKEN_WAIT_MS);
    assert.deepEqual(await attempt, { sent: false });
    assert.deepEqual(requests, [], "nothing was posted");
    gate.set("late");
    assert.equal(await gate.wait(10), "late", "the widget's late token is still there for the next send");
  });

  test("a token that arrives while waiting: one request with it, the token is spent, `sent` true", async () => {
    const gate = createTokenGate();
    const requests: string[] = [];
    const attempt = sendWithToken(gate, true, async (token) => {
      requests.push(token);
      return "answer";
    });
    mock.timers.tick(TOKEN_WAIT_MS / 2);
    gate.set("fresh");
    assert.deepEqual(await attempt, { sent: true, result: "answer" });
    assert.deepEqual(requests, ["fresh"]);
    const next = gate.wait(10);
    mock.timers.tick(10);
    assert.equal(await next, "", "the spent token is gone: the next send needs a fresh one");
  });

  test("a refused send spends the token too and still reports `sent`, so the form mounts a fresh widget", async () => {
    const gate = createTokenGate();
    gate.set("once");
    const attempt = await sendWithToken(gate, true, async () => ({ ok: false }));
    assert.deepEqual(attempt, { sent: true, result: { ok: false } });
    const next = gate.wait(10);
    mock.timers.tick(10);
    assert.equal(await next, "");
  });

  test("no widget drawn: the request goes out at once with an empty token", async () => {
    const gate = createTokenGate();
    assert.deepEqual(await sendWithToken(gate, false, async (token) => `[${token}]`), { sent: true, result: "[]" });
  });
});

test("both forms cancel the token gate when removed", () => {
  for (const file of ["definition-form.tsx", "newsletter-form-fields.tsx"]) {
    const source = readFileSync(new URL(`../components/shared/${file}`, import.meta.url), "utf8");
    assert.match(source, /useEffect\(\(\) => \(\) => tokenGate\.cancel\(\), \[tokenGate\]\)/, `${file}: cancelled on removal`);
  }
});

/*
 * UXF-09: the Turnstile script is fetched on the visitor's first focus or typing inside a form, never on page load.
 * `loadOnFirstInteraction` is the widget's whole trigger; the loader is a counter here, so no script is ever fetched.
 */
describe("loadOnFirstInteraction (the widget's trigger)", () => {
  test("nothing loads before the first interaction, and the first one loads exactly once", () => {
    const target = new EventTarget();
    let loads = 0;
    loadOnFirstInteraction(target, () => (loads += 1));
    assert.equal(loads, 0, "page load alone loads nothing");
    target.dispatchEvent(new Event("focusin"));
    assert.equal(loads, 1, "the first focus loads it");
    target.dispatchEvent(new Event("input"));
    target.dispatchEvent(new Event("focusin"));
    assert.equal(loads, 1, "later interaction does not load it again");
  });

  test("typing counts too (a field filled without a focus event)", () => {
    const target = new EventTarget();
    let loads = 0;
    loadOnFirstInteraction(target, () => (loads += 1));
    target.dispatchEvent(new Event("input"));
    assert.equal(loads, 1);
  });

  test("the returned stop (the form was removed) keeps the loader from ever running", () => {
    const target = new EventTarget();
    let loads = 0;
    const stop = loadOnFirstInteraction(target, () => (loads += 1));
    stop();
    target.dispatchEvent(new Event("focusin"));
    assert.equal(loads, 0);
  });
});

test("the slow answer is the 8 s wait of the token gate, shown by both forms in their own words (UXF-09)", () => {
  assert.equal(TOKEN_WAIT_MS, 8000);
  const forms = { "definition-form.tsx": "turnstileSlow", "newsletter-form-fields.tsx": "newsletterTurnstileSlow" };
  for (const [file, key] of Object.entries(forms)) {
    const source = readFileSync(new URL(`../components/shared/${file}`, import.meta.url), "utf8");
    assert.ok(source.includes(key), `${file}: the failed branch of sendWithToken says «${key}»`);
  }
});

test("the widget loads on first interaction, never at page load (UXF-09)", () => {
  const source = readFileSync(new URL("../components/shared/turnstile-widget.tsx", import.meta.url), "utf8");
  assert.ok(source.includes("loadOnFirstInteraction("));
});

/** A script tag as far as the loader sees it: it can be told to call something when its download ends. */
function fakeScript() {
  const listeners: Array<() => void> = [];
  return {
    addEventListener: (_name: "load", listener: () => void) => void listeners.push(listener),
    finishLoading: () => listeners.splice(0).forEach((listener) => listener()),
    listenerCount: () => listeners.length,
  };
}

test("the script is already loaded (a second form): the widget renders at once, nothing waits for a load that never comes again (UXF-09 review)", () => {
  let renders = 0;
  let added = 0;
  const alreadyThere = fakeScript();
  ensureTurnstile({ hasApi: () => true, findScript: () => alreadyThere, addScript: () => (added++, fakeScript()), render: () => void renders++ });
  assert.equal(renders, 1);
  assert.equal(added, 0);
  assert.equal(alreadyThere.listenerCount(), 0, "no load listener is left waiting");
});

test("the script is still loading (another form started it): the widget renders when it has loaded, not before", () => {
  let renders = 0;
  const loading = fakeScript();
  ensureTurnstile({ hasApi: () => false, findScript: () => loading, addScript: () => fakeScript(), render: () => void renders++ });
  assert.equal(renders, 0);
  loading.finishLoading();
  assert.equal(renders, 1);
});

test("no script yet: exactly one is added, and the widget renders when it has loaded", () => {
  let renders = 0;
  let added = 0;
  const created = fakeScript();
  ensureTurnstile({ hasApi: () => false, findScript: () => null, addScript: () => (added++, created), render: () => void renders++ });
  assert.equal(added, 1);
  assert.equal(renders, 0);
  created.finishLoading();
  assert.equal(renders, 1);
});

test("the widget is hidden unless Cloudflare asks for a click, and tells the form when its token expires (UXF-09 review)", () => {
  const events: string[] = [];
  const options = turnstileRenderOptions({
    siteKey: "key",
    theme: "dark",
    onToken: (token) => events.push(`token:${token}`),
    onExpire: () => events.push("expired"),
  });
  assert.equal(options.sitekey, "key");
  assert.equal(options.theme, "dark");
  assert.equal(options.appearance, "interaction-only");
  options.callback("abc");
  options["expired-callback"]();
  assert.deepEqual(events, ["token:abc", "expired"]);
});

test("after an expiry a send waits for a fresh token and never posts the stale one", async () => {
  const gate = createTokenGate();
  gate.set("old");
  gate.clear();
  assert.equal(await tokenForSend(gate, true, 10), null);
  const waiting = tokenForSend(gate, true, 1000);
  gate.set("fresh");
  assert.equal(await waiting, "fresh");
});
