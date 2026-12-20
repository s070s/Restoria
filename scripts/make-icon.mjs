#!/usr/bin/env node
/**
 * Writes `public/restoria.ico`, the icon of the Desktop shortcut «Restoria» (scripts/make-shortcut.ps1), from the
 * engine's own icon `src/app/icon.svg`. Run `node scripts/make-icon.mjs` again only if that logo changes; the .ico is
 * committed. `sharp` (a dev dependency) draws one PNG per size and scripts/ico-writer.mjs wraps them.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildIco } from "./ico-writer.mjs";

const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256];
// The icon is drawn at a high density so even the 256 px picture is sharp.
const SVG_DENSITY = 768;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = join(root, "src", "app", "icon.svg");
const targetFile = join(root, "public", "restoria.ico");

async function renderPicture(svgBytes, size) {
  const png = await sharp(svgBytes, { density: SVG_DENSITY }).resize(size, size).png().toBuffer();
  return { size, png };
}

const svgBytes = readFileSync(sourceFile);
const pictures = await Promise.all(ICON_SIZES.map((size) => renderPicture(svgBytes, size)));
mkdirSync(dirname(targetFile), { recursive: true });
writeFileSync(targetFile, buildIco(pictures));
console.log(`make-icon: wrote ${targetFile} (${pictures.length} sizes: ${ICON_SIZES.join(", ")}).`);
