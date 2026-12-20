import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareVideoFile, uploadVideoAndChoose } from "@/app/admin/video-upload";

const EBML = [0x1a, 0x45, 0xdf, 0xa3];
const MB = 1024 * 1024;

/** A file of `size` bytes that starts with `head`: made up here, never a real video. */
const fileOf = (name: string, head: number[], size: number, type = ""): File => {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  return new File([bytes], name, { type });
};
const lasts = (seconds: number | null) => () => Promise.resolve(seconds);

test("a small, short video is taken in under its type, with its bytes as a data URL", async () => {
  const prepared = await prepareVideoFile(fileOf("Intro Clip.webm", EBML, 2 * MB), new Set(), lasts(8));
  assert.equal(prepared.error, null);
  assert.equal(prepared.file?.path, "content/media/video/intro-clip.webm");
  const [label, payload] = prepared.file!.dataUrl.split(",");
  assert.equal(label, "data:video/webm;base64");
  const bytes = Buffer.from(payload, "base64");
  assert.equal(bytes.length, 2 * MB);
  assert.deepEqual([...bytes.subarray(0, 5)], [...EBML, 0]);
});

test("a video too big, too long or of another type is refused with its own sentence", async () => {
  const refusal = async (file: File, seconds: number | null) => (await prepareVideoFile(file, new Set(), lasts(seconds))).error;
  assert.equal(await refusal(fileOf("big.webm", EBML, 4 * MB), 8), "«big.webm»: το βίντεο είναι μεγαλύτερο από 3 MB. Ανεβάστε ένα μικρότερο αρχείο.");
  assert.equal(
    await refusal(fileOf("long.webm", EBML, 1000), 12),
    "«long.webm»: το βίντεο διαρκεί περισσότερο από 10 δευτερόλεπτα. Ανεβάστε ένα έως 10 δευτερόλεπτα.",
  );
  assert.equal(await refusal(fileOf("cv.pdf", [...Buffer.from("%PDF-1.7")], 100, "application/pdf"), 1), "«cv.pdf»: ανεβάστε βίντεο WebM, MP4 ή MOV.");
  assert.equal(await refusal(fileOf("photo.webm", [0x89, 0x50, 0x4e, 0x47], 100), 1), "«photo.webm»: ανεβάστε βίντεο WebM, MP4 ή MOV.");
});

test("a length the browser cannot read is judged on the size alone; ten seconds is allowed", async () => {
  const mov = fileOf("a.mov", [0, 0, 0, 0x14, ...Buffer.from("ftypqt  ")], 1000);
  assert.equal((await prepareVideoFile(mov, new Set(), lasts(null))).file?.path, "content/media/video/a.mov");
  assert.equal((await prepareVideoFile(mov, new Set(), lasts(10))).error, null);
});

test("a refused file is never uploaded or chosen", async () => {
  const chosen: string[] = [];
  const upload = () => assert.fail("nothing to upload");
  const error = await uploadVideoAndChoose(fileOf("a.txt", [1, 2, 3], 10), new Set(), upload, (path) => chosen.push(path));
  assert.equal(error, "«a.txt»: ανεβάστε βίντεο WebM, MP4 ή MOV.");
  assert.deepEqual(chosen, []);
});
