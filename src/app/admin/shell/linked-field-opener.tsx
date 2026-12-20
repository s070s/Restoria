"use client";

import { useEffect, useEffectEvent } from "react";
import { LINKED_FIELD_PARAM, linkedFieldPath } from "../invalid-field";

/**
 * A «Μετάβαση» link from the dashboard (`?field=…`, plan 39 task 2a): its field opens once, on the tick after the
 * editor's first render, and the address drops the parameter, so a reload opens the editor as usual.
 */
export function LinkedFieldOpener({ onOpen }: { onOpen: (path: readonly (string | number)[]) => void }) {
  const open = useEffectEvent(onOpen);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const path = linkedFieldPath(window.location.search);
      if (!path) return;
      const address = new URL(window.location.href);
      address.searchParams.delete(LINKED_FIELD_PARAM);
      window.history.replaceState(window.history.state, "", address);
      open(path);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}
