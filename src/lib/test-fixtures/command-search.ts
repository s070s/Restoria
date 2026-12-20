import type { CommandMatches } from "@/lib/command-search";

/** Whether the list shows fewer commands than matched (the palette's own line under the box compares the same two numbers). */
export function isCut(matches: CommandMatches): boolean {
  return matches.total > matches.commands.length;
}
