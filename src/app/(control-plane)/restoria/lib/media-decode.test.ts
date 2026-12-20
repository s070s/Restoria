import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, test } from "node:test";
import sharp from "sharp";
import { setUiLanguage } from "@/lib/ui-text";
import { assertPhotosDecode } from "./media-decode";
import { SiteError } from "./site-error";

/** What the upload refuses (AUD-03-d-001): a JPEG or PNG that `sharp` cannot read whole, as the build cannot. */

// The route applies the editor's stored interface language (English until chosen): these tests read the Greek text.
afterEach(async () => {
  await setUiLanguage("el");
});

const SIZE = 64;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A noisy picture, so a cut file really loses pixel rows. */
function noise(): Promise<{ jpeg: Buffer; png: Buffer }> {
  const raw = { raw: { width: SIZE, height: SIZE, channels: 3 as const } };
  const pixels = randomBytes(SIZE * SIZE * 3);
  return Promise.all([sharp(pixels, raw).jpeg().toBuffer(), sharp(pixels, raw).png().toBuffer()]).then(([jpeg, png]) => ({ jpeg, png }));
}

const dataUrl = (bytes: Buffer, type: string) => `data:${type};base64,${bytes.toString("base64")}`;
const firstThird = (bytes: Buffer) => bytes.subarray(0, Math.floor(bytes.length / 3));

async function refused(path: string, bytes: Buffer, type: string): Promise<SiteError> {
  try {
    await assertPhotosDecode([{ path, dataUrl: dataUrl(bytes, type) }]);
  } catch (error) {
    assert.ok(error instanceof SiteError, "a SiteError");
    return error;
  }
  throw new Error(`${path} was accepted`);
}

test("whole JPEG and PNG files pass", async () => {
  const { jpeg, png } = await noise();
  await assertPhotosDecode([
    { path: "uploads/a.jpg", dataUrl: dataUrl(jpeg, "image/jpeg") },
    { path: "uploads/b.png", dataUrl: dataUrl(png, "image/png") },
  ]);
});

test("a JPEG and a PNG cut to their first third are refused with invalid_media", async () => {
  const { jpeg, png } = await noise();
  for (const [path, bytes, type] of [
    ["uploads/cut.jpg", firstThird(jpeg), "image/jpeg"],
    ["uploads/cut.png", firstThird(png), "image/png"],
  ] as const) {
    const error = await refused(path, bytes, type);
    assert.deepEqual([error.code, error.status], ["invalid_media", 400]);
    assert.match(error.message, new RegExp(path.split("/")[1].replace(".", "\\.")));
  }
});

test("a PNG signature followed by random bytes is refused", async () => {
  const garbage = Buffer.concat([PNG_SIGNATURE, randomBytes(400)]);
  const error = await refused("uploads/fake.png", garbage, "image/png");
  assert.equal(error.code, "invalid_media");
});

test("a .webp path is not decoded", async () => {
  await assertPhotosDecode([{ path: "uploads/c.webp", dataUrl: dataUrl(randomBytes(200), "image/webp") }]);
});
