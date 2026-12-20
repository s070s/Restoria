import assert from "node:assert/strict";
import { test } from "node:test";
import { OFFICE_CODECS } from "./quickstart-office";
import { sampleLayout, samplePhotos } from "./quickstart-office-layout.testkit";
import { OFFICE_FORMATS } from "./quickstart-types";

/** The registry: all six office formats, each codec for its own format, every one writes and reads the same layout. */

test("the registry holds the six office codecs, each under its own format", () => {
  assert.deepEqual(Object.keys(OFFICE_CODECS).sort(), [...OFFICE_FORMATS].sort());
  for (const format of OFFICE_FORMATS) assert.equal(OFFICE_CODECS[format]?.format, format);
});

test("all six read their own output and refuse each other's", async () => {
  const layout = sampleLayout(await samplePhotos());
  const written = new Map<string, Uint8Array>();
  for (const format of OFFICE_FORMATS) written.set(format, await (OFFICE_CODECS[format]?.write(layout) ?? Promise.reject(new Error(format))));
  for (const format of OFFICE_FORMATS) {
    const codec = OFFICE_CODECS[format];
    assert.ok(codec);
    const result = await codec.read(written.get(format) ?? new Uint8Array(), { fileName: `x.${format}`, deadline: Date.now() + 60_000 });
    assert.ok(result.entries.some((entry) => entry.key === "doctor.name" && entry.text === "Δρ. Θεοδώρα Μαυρίδη"), format);
    for (const other of OFFICE_FORMATS) {
      if (other === format) continue;
      await assert.rejects(OFFICE_CODECS[other]?.read(written.get(format) ?? new Uint8Array(), { fileName: `x.${other}`, deadline: Date.now() + 60_000 }) ?? Promise.resolve(), `${other} must refuse a ${format} file`);
    }
  }
});
