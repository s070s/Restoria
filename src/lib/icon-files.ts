/**
 * Which files `identity.icons` becomes in `src/app/` (engine-doctor-parity
 * spec §3.9, p17-36) — the pure half of `scripts/materialize-icons.mjs`.
 *
 * The mechanism is Next's app-dir metadata-file convention: an `icon.<ext>`,
 * `apple-icon.<ext>` or `favicon.ico` file in `src/app/` becomes the matching
 * `<link>` tag (and `/favicon.ico` is served from the file itself). So each
 * icon path a document names is *copied* to the fixed name Next looks for,
 * at `prebuild`, rather than pointed at with `metadata.icons` — that keeps
 * `/favicon.ico` the client's own file and needs no layout change. Nothing
 * commits the copies: a build leaves the repository's own `src/app/` icons
 * modified (see `scripts/materialize-icons.mjs`).
 *
 * - `icon` → `src/app/icon.<ext>` (svg, png, ico, jpg or jpeg — the ones Next
 *   takes; the schema documents svg/png), removing a same-stem file of another
 *   extension so a switch (say svg → png) leaves one `icon.*`, not two.
 * - `appleIcon` → `src/app/apple-icon.<ext>` (png, jpg, jpeg), same rule.
 * - `favicon` → `src/app/favicon.ico` (ico only).
 * - `identity.icons: null`, or a slot that is `null`, plans nothing: the file
 *   `src/app/` already has stays as it is, so a site with no icons of its own
 *   keeps the template's `favicon.ico` byte-for-byte.
 *
 * A value that cannot be used (not a `content/media/` path, a `..` segment, an
 * extension Next does not take for the slot) is a warning, never an error: a
 * bad icon must not fail the build of a site that just published, the same
 * call the missing-media placeholder job makes. Nothing here touches the disk.
 */
import { MEDIA_REF_PREFIX } from "@/lib/media-refs";
import type { Content } from "@/lib/schema";

type Icons = NonNullable<Content["identity"]["icons"]>;

type IconSlot = keyof Icons;

/** Where Next's app-dir convention looks for icon files. */
const APP_ICON_DIR = "src/app";

/** Per slot: the file stem Next looks for and the extensions it accepts for it
 * (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/01-metadata/app-icons.md`). */
const SLOTS: Record<IconSlot, { stem: string; extensions: readonly string[] }> = {
  icon: { stem: "icon", extensions: ["svg", "png", "ico", "jpg", "jpeg"] },
  appleIcon: { stem: "apple-icon", extensions: ["png", "jpg", "jpeg"] },
  favicon: { stem: "favicon", extensions: ["ico"] },
};

const SLOT_ORDER: readonly IconSlot[] = ["icon", "appleIcon", "favicon"];

/** One icon to copy. */
export interface IconFile {
  slot: IconSlot;
  /** The document's `content/media/…` path, relative to the repo root. */
  from: string;
  /** The `src/app/…` file Next reads, relative to the repo root. */
  to: string;
  /** Same-stem files of another extension to delete once `from` has been copied. */
  stale: string[];
}

interface IconPlan {
  files: IconFile[];
  /** Slots left alone, for the script's log. */
  notes: string[];
  /** Values that could not be used; the script prints them and carries on. */
  warnings: string[];
}

/** A `content/media/<rel>` path with no empty, `.` or `..` segment and no backslash. */
function isMediaPath(value: string): boolean {
  if (!value.startsWith(MEDIA_REF_PREFIX) || value.includes("\\")) return false;
  const segments = value.slice(MEDIA_REF_PREFIX.length).split("/");
  return segments.every((segment) => segment !== "" && segment !== "." && segment !== "..");
}

/** The lower-cased extension of a path's file name, without the dot ("" when none). */
function extensionOf(path: string): string {
  const file = path.slice(path.lastIndexOf("/") + 1);
  const dot = file.lastIndexOf(".");
  return dot === -1 ? "" : file.slice(dot + 1).toLowerCase();
}

/** The icon files a parsed `identity.icons` asks for. */
export function planIconFiles(icons: Icons | null): IconPlan {
  if (icons === null) {
    return { files: [], notes: ["identity.icons not set — keeping src/app/favicon.ico"], warnings: [] };
  }

  const plan: IconPlan = { files: [], notes: [], warnings: [] };
  for (const slot of SLOT_ORDER) {
    const { stem, extensions } = SLOTS[slot];
    const value = icons[slot];
    if (value == null || value.trim() === "") {
      const kept = extensions.length === 1 ? `${stem}.${extensions[0]}` : `${stem}.*`;
      plan.notes.push(`identity.icons.${slot} not set — keeping ${APP_ICON_DIR}/${kept}`);
      continue;
    }

    const from = value.trim();
    if (!isMediaPath(from)) {
      plan.warnings.push(`identity.icons.${slot} ${JSON.stringify(value)} is not a ${MEDIA_REF_PREFIX} path — skipped`);
      continue;
    }
    const extension = extensionOf(from);
    if (!extensions.includes(extension)) {
      plan.warnings.push(
        `identity.icons.${slot} ${JSON.stringify(value)} must be a .${extensions.join(" / .")} file — skipped`,
      );
      continue;
    }

    plan.files.push({
      slot,
      from,
      to: `${APP_ICON_DIR}/${stem}.${extension}`,
      stale: extensions.filter((other) => other !== extension).map((other) => `${APP_ICON_DIR}/${stem}.${other}`),
    });
  }
  return plan;
}
