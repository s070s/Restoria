"use client"

import dynamic from "next/dynamic"
import { useEffect, useSyncExternalStore } from "react"
import type { ToasterProps } from "sonner"

/**
 * The toast area, loaded after the page is interactive (plan 36 task 5). Toasts only answer a form being sent,
 * so the toast library (and its theme hook) need not be in any page's first load; `ssr: false` because the
 * server has nothing to draw for it.
 */
const SonnerToaster = dynamic(() => import("./sonner-toaster").then((module) => module.Toaster), { ssr: false })

/*
 * Whether a form on this page has asked for the toast area (plan 30 p30-07). Until one does, `Toaster` draws
 * nothing, so a page without a form never downloads the toast library. One flag for the whole page: it only ever
 * turns on, and every `Toaster` re-renders when it does.
 */
let toasterWanted = false
const toasterListeners = new Set<() => void>()

function subscribeToToasterWanted(listener: () => void) {
  toasterListeners.add(listener)
  return () => {
    toasterListeners.delete(listener)
  }
}

function readToasterWanted() {
  return toasterWanted
}

/** The server draws no toast area, and the browser's first render must match it. */
function readToasterWantedOnServer() {
  return false
}

/**
 * Called by a form that shows toasts: the toast area loads once the form is on the page, long before anyone can
 * send it.
 */
function useToasterArea() {
  useEffect(() => {
    if (toasterWanted) return
    toasterWanted = true
    for (const listener of toasterListeners) listener()
  }, [])
}

/**
 * `toast.success` / `toast.error` without a static `import "sonner"`: the form that shows a toast would otherwise
 * carry its own copy of the library in its chunk, next to the toast area's. The toast comes from `./sonner-toaster`,
 * the toast area's own chunk (which re-exports it), so the library is downloaded once. A toast is only ever shown after
 * a send, long after the toast area has loaded. A chunk that cannot be fetched (offline) loses only the toast: the form
 * also writes the message under itself, so nothing is thrown at the page.
 */
const toast = {
  success(message: string) {
    import("./sonner-toaster").then((module) => module.toast.success(message)).catch(ignoreMissingToastChunk)
  },
  error(message: string) {
    import("./sonner-toaster").then((module) => module.toast.error(message)).catch(ignoreMissingToastChunk)
  },
}

function ignoreMissingToastChunk() {
  // Deliberately empty: see `toast` above.
}

/** The site's one toast area (mounted by the site shell); it loads only once a form on the page has asked for it. */
function Toaster(props: ToasterProps) {
  const wanted = useSyncExternalStore(subscribeToToasterWanted, readToasterWanted, readToasterWantedOnServer)
  if (!wanted) return null
  return <SonnerToaster {...props} />
}

export { Toaster, toast, useToasterArea }
