/**
 * Runs once when the server starts (Next.js `register`). It starts the editor's event-loop stall watchdog
 * (`src/lib/slow-log.ts`), which writes to `<data>/logs/editor-slow.log` when the whole server stood still for a
 * second or more. Node only: the edge runtime has no `node:fs`, and a site's static export never runs this.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startEventLoopWatchdog } = await import("@/lib/slow-log");
  startEventLoopWatchdog();
}
