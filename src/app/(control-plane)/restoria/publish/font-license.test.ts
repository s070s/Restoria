import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fontLicenseText, isOflAddress, readFontNotice } from "./font-license";
import { fakeWoff2, FAKE_COPYRIGHT } from "./font-license-test-kit";

/* The license of a stored Google font, read from the font file's own name table (AUD-24-a-001). No network. */

test("the copyright line and the license address are read back from a woff2 file", () => {
  assert.deepEqual(readFontNotice(fakeWoff2("Copyright 2019 The Test Authors (é Ω)", "https://scripts.sil.org/OFL")), {
    copyright: "Copyright 2019 The Test Authors (é Ω)",
    licenseUrl: "https://scripts.sil.org/OFL",
  });
});

test("a file with no copyright or no address, a damaged file and junk give no notice", () => {
  assert.equal(readFontNotice(fakeWoff2(null)), null);
  assert.equal(readFontNotice(fakeWoff2(FAKE_COPYRIGHT, null)), null);
  assert.equal(readFontNotice(fakeWoff2().subarray(0, 60)), null);
  assert.equal(readFontNotice(new TextEncoder().encode("wOF2 a fake font file")), null);
  assert.equal(readFontNotice(new Uint8Array(0)), null);
  assert.equal(fontLicenseText(new TextEncoder().encode("not a font")), null);
});

test("only the SIL Open Font License's two addresses count as the OFL", () => {
  for (const url of ["https://scripts.sil.org/OFL", "http://scripts.sil.org/OFL", "https://openfontlicense.org", "https://openfontlicense.org/"]) {
    assert.equal(isOflAddress(url), true, url);
  }
  for (const url of ["https://www.apache.org/licenses/LICENSE-2.0", "https://scripts.sil.org/OFL_web", "https://evil.example/scripts.sil.org/OFL", "ftp://openfontlicense.org", "OFL", ""]) {
    assert.equal(isOflAddress(url), false, url);
  }
});

test("the license text is the copyright line, then the SIL Open Font License; another license gives none", () => {
  const text = fontLicenseText(fakeWoff2());
  assert.ok(text?.startsWith(`${FAKE_COPYRIGHT}\n\nThis Font Software is licensed under the SIL Open Font License, Version 1.1.`));
  assert.ok(text?.includes("SIL OPEN FONT LICENSE Version 1.1"));
  assert.equal(fontLicenseText(fakeWoff2(FAKE_COPYRIGHT, "https://www.apache.org/licenses/LICENSE-2.0")), null);
});

test("the Unageo font file of the engine is read as Google's files are", () => {
  const notice = readFontNotice(readFileSync(join(process.cwd(), "public", "fonts", "unageo", "unageo.woff2")));
  assert.ok(notice?.copyright.includes("Unageo"));
  // Its address is checked first: only when it is an OFL address does the full text follow.
  if (notice && isOflAddress(notice.licenseUrl)) assert.ok(fontLicenseText(readFileSync(join(process.cwd(), "public", "fonts", "unageo", "unageo.woff2")))?.includes("Unageo"));
});
