import { useEffect, useRef, useState } from "react";
import { dialogStack, type EscapeLayer } from "@/lib/dialog-stack";

/**
 * Keeps one layer on the editor's stack while the calling component is mounted. It closes through the latest
 * `close`, whatever the render made of it, so a new callback each render does not take the layer off the stack and
 * put it back on top. Returns the layer (the same object for the component's life), for `dialogStack.isTop`.
 */
export function useEscapeLayer(close: () => void): EscapeLayer {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  const [layer] = useState<EscapeLayer>(() => ({ close: () => closeRef.current() }));
  useEffect(() => dialogStack.push(layer), [layer]);
  return layer;
}
