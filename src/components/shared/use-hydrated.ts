"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/**
 * False in the server HTML and during hydration, true once the page's scripts have started (UXF-09 re-review R2). The
 * forms keep their send button disabled until then: without JavaScript they cannot send, and a native post to the page
 * would end on a blank «405» page. `useSyncExternalStore`, not an effect, as `Copyright` does for its year: a value
 * that differs between server and client, with no cascading render.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}
