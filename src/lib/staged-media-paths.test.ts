import assert from "node:assert/strict";
import { test } from "node:test";
import {
  editedMediaPath,
  stagedImageExtension,
  stagedUploadPath,
  stagedVideoPath,
} from "./staged-media-paths";
import { isValidMediaPath } from "../worker/staged-media";

/**
 * What the local editor's media route accepts for an uploaded file — a copy of the rule in
 * `src/worker/staged-media.ts` (`isValidMediaPath` + the extension-versus-
 * declared-type check in `parseStagedMedia`), kept here so a path this module
 * builds can be held to it. If that rule changes, this copy is the thing to
 * update.
 */
const MEDIA_SEGMENT_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
const MEDIA_BASENAME_RE = /^[a-z0-9][a-z0-9._-]{0,99}\.(png|jpe?g|webp|gif)$/i;
const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};
function publishAccepts(path: string, declaredMime: string): boolean {
  if (!path.startsWith("content/media/") || path.endsWith("/") || path.includes("..")) return false;
  const segments = path.slice("content/media/".length).split("/");
  if (segments.length > 4 || path.length > 220) return false;
  const basename = segments.pop() ?? "";
  if (!segments.every((s) => MEDIA_SEGMENT_RE.test(s)) || !MEDIA_BASENAME_RE.test(basename)) return false;
  return MIME_BY_EXT[basename.slice(basename.lastIndexOf(".") + 1).toLowerCase()] === declaredMime;
}

test("a video is staged under content/media/video/ with the extension of its type, on a path the media route accepts", () => {
  const first = stagedVideoPath("Ο ιατρός μιλά.webm", "video/webm", new Set());
  assert.equal(first, "content/media/video/o-iatros-mila.webm");
  assert.equal(stagedVideoPath("Ο ιατρός μιλά.webm", "video/webm", new Set([first])), "content/media/video/o-iatros-mila-2.webm");
  assert.equal(stagedVideoPath("clip.MP4", "video/quicktime", new Set()), "content/media/video/clip.mov");
  assert.equal(stagedVideoPath("clip", "video/mp4", new Set()), "content/media/video/clip.mp4");
  assert.equal(stagedVideoPath("AUX.webm", "video/webm", new Set()), "content/media/video/aux-1.webm");
  for (const refused of ["image/png", "video/x-matroska", "", "constructor"]) assert.equal(stagedVideoPath("clip.webm", refused, new Set()), null, refused);
  for (const mime of ["video/webm", "video/mp4", "video/quicktime"]) {
    for (const name of ["x".repeat(160), "CON", "..hidden", "βίντεο (1)"]) {
      const path = stagedVideoPath(name, mime, new Set());
      assert.ok(path && isValidMediaPath(path), `${name} → ${path}`);
    }
  }
});

test("stagedImageExtension maps the four publishable image types and refuses everything else", () => {
  assert.equal(stagedImageExtension("image/png"), "png");
  assert.equal(stagedImageExtension("image/jpeg"), "jpg");
  assert.equal(stagedImageExtension("image/webp"), "webp");
  assert.equal(stagedImageExtension("image/gif"), "gif");
  assert.equal(stagedImageExtension("IMAGE/JPEG"), "jpg", "a MIME type is case-insensitive");
  for (const refused of ["image/svg+xml", "image/avif", "image/bmp", "image/tiff", "image/heic", "", "text/html", "constructor", "__proto__"]) {
    assert.equal(stagedImageExtension(refused), null, `${JSON.stringify(refused)} cannot be published`);
  }
});

test("an upload's extension comes from its type, not its name", () => {
  const none = new Set<string>();
  assert.equal(stagedUploadPath("photo.jfif", "image/jpeg", none), "content/media/uploads/photo.jpg");
  assert.equal(stagedUploadPath("PHOTO.JPEG", "image/jpeg", none), "content/media/uploads/photo.jpg");
  assert.equal(stagedUploadPath("scan", "image/png", none), "content/media/uploads/scan.png", "no extension at all");
  assert.equal(stagedUploadPath("really-a-jpeg.png", "image/jpeg", none), "content/media/uploads/really-a-jpeg.jpg");
  assert.equal(stagedUploadPath("banner.webp", "image/webp", none), "content/media/uploads/banner.webp");
  assert.equal(stagedUploadPath("anim.gif", "image/gif", none), "content/media/uploads/anim.gif");
});

test("an upload's name is a plain ASCII slug", () => {
  const none = new Set<string>();
  assert.equal(stagedUploadPath("Résumé Photo (3).JPG", "image/jpeg", none), "content/media/uploads/resume-photo-3.jpg");
  assert.equal(stagedUploadPath("my.holiday.photo.png", "image/png", none), "content/media/uploads/my-holiday-photo.png");
  // MEDIA-11: a Greek name is transliterated, so two Greek files are no longer file.jpg and file-2.jpg.
  assert.equal(stagedUploadPath("Φωτογραφία ιατρείου.jpg", "image/jpeg", none), "content/media/uploads/fotografia-iatreiou.jpg");
  assert.equal(stagedUploadPath("2024 Εξωτερικό.PNG", "image/png", none), "content/media/uploads/2024-eksoteriko.png", "digits stay in front");
  assert.equal(stagedUploadPath("΄΄΄.jpg", "image/jpeg", none), "content/media/uploads/file.jpg", "nothing survives: the plain word");
  assert.equal(stagedUploadPath("---.png", "image/png", none), "content/media/uploads/file.png");
});

test("a type a publish would refuse is turned away at upload (null), before it is staged", () => {
  const none = new Set<string>();
  assert.equal(stagedUploadPath("logo.svg", "image/svg+xml", none), null);
  assert.equal(stagedUploadPath("photo.avif", "image/avif", none), null);
  assert.equal(stagedUploadPath("photo.heic", "", none), null);
});

test("a taken path gets a -2, -3 … copy", () => {
  const taken = new Set(["content/media/uploads/photo.jpg", "content/media/uploads/photo-2.jpg"]);
  assert.equal(stagedUploadPath("photo.jpg", "image/jpeg", taken), "content/media/uploads/photo-3.jpg");
  assert.equal(stagedUploadPath("other.jpg", "image/jpeg", taken), "content/media/uploads/other.jpg");
});

test("a very long name is cut, and its copies and edits still fit the 100-character cap", () => {
  const long = `${"a".repeat(70)}-${"b".repeat(70)}.jpg`;
  const taken = new Set<string>();
  const first = stagedUploadPath(long, "image/jpeg", taken);
  assert.ok(first);
  assert.ok(publishAccepts(first, "image/jpeg"), first);
  assert.ok(first.split("/").pop()!.length <= 80 + ".jpg".length, "a fresh name leaves headroom under the cap");
  taken.add(first);

  // Twenty copies of the same over-long name, then a chain of crops of a crop.
  let last = first;
  for (let i = 0; i < 20; i++) {
    const next = stagedUploadPath(long, "image/jpeg", taken);
    assert.ok(next && publishAccepts(next, "image/jpeg"), `copy ${i + 2}: ${next}`);
    taken.add(next);
    last = next;
  }
  for (let i = 0; i < 40; i++) {
    const edited = editedMediaPath(last, "image/jpeg", taken);
    assert.ok(publishAccepts(edited, "image/jpeg"), `edit ${i + 1} is ${edited.length} characters: ${edited}`);
    taken.add(edited);
    last = edited;
  }
});

test("an edited image is <source>-edit next to its source, with its extension from the re-encoded type", () => {
  const none = new Set<string>();
  assert.equal(
    editedMediaPath("content/media/menu/gyros.jpg", "image/jpeg", none),
    "content/media/menu/gyros-edit.jpg",
  );
  assert.equal(
    editedMediaPath("content/media/uploads/logo.png", "image/png", none),
    "content/media/uploads/logo-edit.png",
  );
  assert.equal(
    editedMediaPath("content/media/menu/gyros.jpeg", "image/png", none),
    "content/media/menu/gyros-edit.png",
    "the extension follows the type the editor re-encoded to, not the source's",
  );
  assert.equal(
    editedMediaPath("content/media/menu/gyros.jpg", "image/jpeg", new Set(["content/media/menu/gyros-edit.jpg"])),
    "content/media/menu/gyros-edit-2.jpg",
    "a second edit never overwrites the first",
  );
  assert.equal(
    editedMediaPath("content/media/menu/Souvlaki_1.JPG", "image/jpeg", none),
    "content/media/menu/Souvlaki_1-edit.jpg",
    "a name a publish already accepts is kept as it is",
  );
  assert.equal(
    editedMediaPath("content/media/menu/my photo.jpg", "image/jpeg", none),
    "content/media/menu/my-photo-edit.jpg",
    "one it would refuse (a space) is slugified",
  );
});

test("every path this module builds is one the publish endpoint accepts", () => {
  const none = new Set<string>();
  const uploads: [string, string][] = [
    ["photo.jfif", "image/jpeg"],
    ["IMG_2026-09-12 14.05.33.JPG", "image/jpeg"],
    ["Ωραία φωτογραφία.PNG", "image/png"],
    ["x".repeat(300) + ".webp", "image/webp"],
    ["ζ.gif", "image/gif"],
    [".hidden.png", "image/png"],
  ];
  for (const [name, mime] of uploads) {
    const path = stagedUploadPath(name, mime, none);
    assert.ok(path, name);
    assert.ok(publishAccepts(path, mime), `${name} → ${path}`);
    const edited = editedMediaPath(path, "image/jpeg", none);
    assert.ok(publishAccepts(edited, "image/jpeg"), `${path} → ${edited}`);
  }
});

test("SEC-002: a Windows device name or a name ending in a dot is refused by the shared path check", () => {
  const refused = [
    "content/media/uploads/aux.png",
    "content/media/uploads/AUX.PNG",
    "content/media/uploads/con.jpg",
    "content/media/uploads/nul.webp",
    "content/media/uploads/com1.gif",
    "content/media/uploads/lpt9.tar.png",
    "content/media/prn/x.png",
    "content/media/a./x.png",
  ];
  for (const path of refused) assert.equal(isValidMediaPath(path), false, path);
  const accepted = ["content/media/uploads/aux-1.png", "content/media/uploads/auxiliary.jpg", "content/media/uploads/com10.gif", "content/media/a.b/x.png"];
  for (const path of accepted) assert.equal(isValidMediaPath(path), true, path);
});

test("SEC-002: an upload named like a Windows device gets a suffix instead of failing at publish", () => {
  const none = new Set<string>();
  assert.equal(stagedUploadPath("AUX.png", "image/png", none), "content/media/uploads/aux-1.png");
  assert.equal(stagedUploadPath("Con.jpeg", "image/jpeg", none), "content/media/uploads/con-1.jpg");
  assert.equal(stagedUploadPath("COM1.gif", "image/gif", none), "content/media/uploads/com1-1.gif");
  assert.equal(stagedUploadPath("aux.png", "image/png", new Set(["content/media/uploads/aux-1.png"])), "content/media/uploads/aux-1-2.png");
  for (const name of ["nul.webp", "lpt3.png"]) {
    const path = stagedUploadPath(name, name.endsWith(".webp") ? "image/webp" : "image/png", none);
    assert.ok(path && isValidMediaPath(path), `${name} → ${path}`);
  }
});
