/**
 * The Turnstile token a form holds for its next send, and a way to wait for it (ENGINE2-07). The widget hands the
 * token over some time after the page loads (or never, when its script is blocked); a visitor who presses send
 * before that used to post an empty token, got a 403 and used up one of the few tries the Worker allows.
 */
interface TokenGate {
  /** The widget's answer; an empty one (a reset) changes nothing for those waiting. */
  set(token: string): void;
  /** Forgets the token: a token is good for one check, so the next send needs a fresh one. */
  clear(): void;
  /** The token as soon as there is one, or `""` once `timeoutMs` has passed without. */
  wait(timeoutMs: number): Promise<string>;
  /**
   * Ends every wait without an answer (the form was removed from the page): their timers stop and nothing is
   * resolved, so a removed form does not go on to show a failure. The gate stays usable.
   */
  cancel(): void;
}

export function createTokenGate(): TokenGate {
  let token = "";
  let waiting: Array<(token: string) => void> = [];
  let timers: Array<ReturnType<typeof setTimeout>> = [];

  return {
    set(next) {
      token = next;
      if (!next) return;
      const wake = waiting;
      waiting = [];
      for (const resolve of wake) resolve(next);
    },
    clear() {
      token = "";
    },
    wait(timeoutMs) {
      if (token) return Promise.resolve(token);
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          waiting = waiting.filter((entry) => entry !== onToken);
          timers = timers.filter((entry) => entry !== timer);
          resolve("");
        }, timeoutMs);
        const onToken = (next: string) => {
          clearTimeout(timer);
          timers = timers.filter((entry) => entry !== timer);
          resolve(next);
        };
        waiting.push(onToken);
        timers.push(timer);
      });
    },
    cancel() {
      for (const timer of timers) clearTimeout(timer);
      timers = [];
      waiting = [];
    },
  };
}

/** The events that count as «the visitor started using the form»: focus moving into it, or typing in it. */
const INTERACTION_EVENTS = ["focusin", "input"] as const;

/**
 * Runs `load` once, on the first focus or typing inside `target` (a form), never before (UXF-09): the Turnstile script
 * is a third-party download, so a page whose form nobody touches never fetches it. Returns the stop that removes the
 * listeners (the form was taken off the page before anyone used it).
 */
export function loadOnFirstInteraction(target: EventTarget, load: () => void): () => void {
  function stop() {
    for (const name of INTERACTION_EVENTS) target.removeEventListener(name, onInteraction);
  }
  function onInteraction() {
    stop();
    load();
  }
  for (const name of INTERACTION_EVENTS) target.addEventListener(name, onInteraction);
  return stop;
}

/** A `<script>` tag as far as the loader needs it: it can be told to call something when its download ends. */
interface LoadableScript {
  addEventListener(name: "load", listener: () => void): void;
}

/**
 * Gets a Turnstile widget drawn once the script is there (UXF-09 review). The script is shared by every form of the page
 * and is fetched on the first use of any of them, so a form that is used later finds one of three states: the script is
 * loaded already (render at once: its `load` event will never come again), still downloading (render when it ends), or
 * not asked for yet (add it, exactly once, and render when it ends).
 */
export function ensureTurnstile(steps: {
  hasApi: () => boolean;
  findScript: () => LoadableScript | null;
  addScript: () => LoadableScript;
  render: () => void;
}): void {
  if (steps.hasApi()) {
    steps.render();
    return;
  }
  const script = steps.findScript() ?? steps.addScript();
  script.addEventListener("load", steps.render);
}

/** What Turnstile's `render` is given for a form's widget. */
export interface TurnstileRenderOptions {
  sitekey: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  theme: "light" | "dark";
  appearance: "always" | "execute" | "interaction-only";
}

/**
 * The widget's options: hidden unless Cloudflare needs a click (no «Success!» box in the footer of every page), and told
 * what to do when a token expires after about 5 minutes: the form forgets it and draws a fresh widget, so a later send
 * waits for a new token instead of posting a stale one.
 */
export function turnstileRenderOptions(input: {
  siteKey: string;
  theme: "light" | "dark";
  onToken: (token: string) => void;
  onExpire: () => void;
}): TurnstileRenderOptions {
  return {
    sitekey: input.siteKey,
    callback: input.onToken,
    "expired-callback": input.onExpire,
    theme: input.theme,
    appearance: "interaction-only",
  };
}

/** How long a send waits for the widget before it gives up with the «security check is slow» answer. */
export const TOKEN_WAIT_MS = 8000;

/**
 * What a send posts as its Turnstile token: `""` where no widget is drawn (`needed` false: the editor's preview, a
 * form without a site key), else the widget's token, waiting for it up to `timeoutMs`. `null` means the widget never
 * answered: the caller sends nothing, so no try of the Worker's limit is used up, and shows its «check did not pass» text.
 */
export async function tokenForSend(gate: TokenGate, needed: boolean, timeoutMs: number = TOKEN_WAIT_MS): Promise<string | null> {
  if (!needed) return "";
  const token = await gate.wait(timeoutMs);
  return token || null;
}

/** What a token-gated send came to: nothing was sent (no token in time), or the request went out and answered. */
type GatedSend<Result> = { sent: false } | { sent: true; result: Result };

/**
 * The forms' whole send decision (RES-ENG-01, RES-ENG-04): wait for the token, and with none send nothing and keep the
 * gate and its widget as they are (the challenge may be about to finish, and no token was spent). With a token, `send`
 * posts it, and the token is spent whatever the answer (the Worker uses it up before it looks at anything else), so
 * the gate is cleared and the caller mounts a fresh widget: `sent` tells it which of the two happened.
 */
export async function sendWithToken<Result>(
  gate: TokenGate,
  needed: boolean,
  send: (token: string) => Promise<Result>,
  timeoutMs: number = TOKEN_WAIT_MS,
): Promise<GatedSend<Result>> {
  const token = await tokenForSend(gate, needed, timeoutMs);
  if (token === null) return { sent: false };
  const result = await send(token);
  gate.clear();
  return { sent: true, result };
}
