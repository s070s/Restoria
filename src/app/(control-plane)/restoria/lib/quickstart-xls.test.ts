import assert from "node:assert/strict";
import { test } from "node:test";
import * as XLSX from "xlsx";
import { expectedEntries, plainEntries, sampleLayout, samplePhotos } from "./quickstart-office-layout.testkit";
import { cellText, XLS_CODEC, XLS_MAX_CELL_TEXT } from "./quickstart-xls";
import { QUICKSTART_LIMITS, QuickstartRefusal, type QuickstartLayout, type QuickstartProblem } from "./quickstart-types";

/**
 * The Excel 97 codec with the real producer (SheetJS BIFF8 writer) and consumer: the full layout, what BIFF8 cannot
 * do (measured: hidden column, drop-downs), formulas and dates, VBA, a text file renamed `.xls`, and the deadline.
 */

const FAR = () => ({ fileName: "template.xls", deadline: Date.now() + 60_000 });

async function refusalCodeOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal, `expected a QuickstartRefusal, got ${String(error)}`);
    return error.problems[0].code;
  }
  assert.fail("expected a refusal");
}

function biff8(cells: Record<string, XLSX.CellObject>, extra: Partial<XLSX.WorkSheet> = {}): Uint8Array {
  const worksheet: XLSX.WorkSheet = { ...cells, "!ref": "A1:D6", ...extra } as XLSX.WorkSheet;
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Ιατρός");
  return new Uint8Array(XLSX.write(workbook, { bookType: "biff8", type: "buffer" }) as Buffer);
}

test("the full layout survives write then read, in both label languages, with no pictures", async () => {
  const photos = await samplePhotos();
  for (const labels of ["el", "en"] as const) {
    const layout = sampleLayout(photos, labels);
    const bytes = await XLS_CODEC.write(layout);
    assert.deepEqual(Array.from(bytes.subarray(0, 4)), [0xd0, 0xcf, 0x11, 0xe0], "an OLE file");
    const result = await XLS_CODEC.read(bytes, FAR());
    assert.deepEqual(plainEntries(result.entries), expectedEntries(layout));
    assert.deepEqual(result.problems, []);
    assert.deepEqual(result.photos, []);
  }
});

/** The sample layout with its first value set to `text` (and its help to `help`, when given). */
function withFirstValue(layout: QuickstartLayout, text: string, help?: string): QuickstartLayout {
  const groups = layout.groups.map((group, groupIndex) => ({
    ...group,
    sections: group.sections.map((part, partIndex) => ({
      ...part,
      rows: part.rows.map((item, rowIndex) =>
        groupIndex === 0 && partIndex === 0 && rowIndex === 0
          ? { ...item, ...(help === undefined ? {} : { help }), values: item.values.map((value, valueIndex) => (valueIndex === 0 ? { ...value, text } : value)) }
          : item,
      ),
    })),
  }));
  return { ...layout, groups };
}

test("a text longer than 255 characters survives write then read whole (the shared string table)", async () => {
  const layout = withFirstValue(sampleLayout(await samplePhotos()), `${"Αβγ δεζ ".repeat(400)}τέλος`);
  const result = await XLS_CODEC.read(await XLS_CODEC.write(layout), FAR());
  assert.deepEqual(plainEntries(result.entries), expectedEntries(layout));
});

test("a value past XLS_MAX_CELL_TEXT is refused as too_long (SheetJS would hang on it); a help text that long is shortened", async () => {
  const photos = await samplePhotos();
  const started = Date.now();
  const tooLong = withFirstValue(sampleLayout(photos), "α".repeat(XLS_MAX_CELL_TEXT + 1));
  assert.equal(await refusalCodeOf(XLS_CODEC.write(tooLong)), "too_long");
  const longHelp = withFirstValue(sampleLayout(photos), "τιμή", "β".repeat(XLS_MAX_CELL_TEXT * 3));
  const result = await XLS_CODEC.read(await XLS_CODEC.write(longHelp), FAR());
  assert.ok(result.entries.some((entry) => entry.text === "τιμή"));
  assert.ok(Date.now() - started < 20_000, `took ${Date.now() - started} ms`);
});

test("measured D6: BIFF8 through SheetJS CE keeps no hidden column, so the key column stays visible", () => {
  const bytes = biff8({ A1: { t: "s", v: "doctor.name" } }, { "!cols": [{ hidden: true, wch: 10 }, { wch: 30 }] });
  const back = XLSX.read(bytes, { type: "buffer", dense: true });
  const columns = back.Sheets["Ιατρός"]["!cols"];
  assert.equal(columns?.[0]?.hidden ?? false, false, "if this fails SheetJS keeps hidden columns: hide the key column in xls too");
});

test("measured D6: no drop-downs, so the allowed values follow the help text", async () => {
  const photos = await samplePhotos();
  const bytes = await XLS_CODEC.write(sampleLayout(photos, "en"));
  const workbook = XLSX.read(bytes, { type: "buffer", dense: true });
  const sheet = workbook.Sheets["Doctor"] as unknown as { "!data": XLSX.CellObject[][] };
  const specialtyRow = sheet["!data"].find((row) => row?.[0]?.v === "doctor.specialty");
  assert.match(String(specialtyRow?.[5]?.v), /Allowed values: Δερματολόγος \| Καρδιολόγος \| Ορθοπεδικός \| Άλλη ειδικότητα/);
  assert.equal(workbook.Sheets["Doctor"]["!dataValidation" as keyof XLSX.WorkSheet], undefined);
});

test("text that looks like a formula stays text; numbers read as written; a date behind a date format becomes ISO", async () => {
  const bytes = biff8({
    A1: { t: "s", v: "doctor.name" },
    C1: { t: "s", v: "=1+1" },
    A2: { t: "s", v: "contact.phone" },
    C2: { t: "n", v: 2310555012 },
    D2: { t: "n", v: 46023, z: "yyyy-mm-dd" },
    A4: { t: "s", v: "contact.whatsapp" },
    C4: { t: "b", v: true },
  });
  const result = await XLS_CODEC.read(bytes, FAR());
  const get = (key: string, locale: "el" | "en"): string | undefined => result.entries.find((entry) => entry.key === key && entry.locale === locale)?.text;
  assert.equal(get("doctor.name", "el"), "=1+1");
  assert.equal(get("contact.phone", "el"), "2310555012");
  assert.equal(get("contact.phone", "en"), "2026-01-01");
  assert.equal(get("contact.whatsapp", "el"), "true");
  assert.deepEqual(result.problems.map((problem) => problem.code), ["invalid_value"]);
});

test("a formula cell gives its cached value and one warning (SheetJS CE cannot write a BIFF8 formula, so the cell function is tested)", () => {
  const problems: QuickstartProblem[] = [];
  const state = { dateSeen: false, formulaSeen: false };
  const location = { format: "xls" as const, sheet: "Ιατρός", row: 3, column: "C" };
  assert.equal(cellText({ t: "n", v: 2, f: "1+1" }, state, problems, location), "2");
  assert.equal(cellText({ t: "s", v: "ab", f: 'CONCATENATE("a","b")' }, state, problems, location), "ab");
  assert.deepEqual(problems.map((problem) => problem.code), ["formula_value"]);
  assert.deepEqual(problems[0].location, location);
  assert.equal(cellText({ t: "e", v: 7 }, state, problems, location), "");
});

test("a workbook with VBA is refused as macros", async () => {
  const plain = biff8({ A1: { t: "s", v: "doctor.name" } });
  const container = XLSX.CFB.read(Buffer.from(plain), { type: "buffer" });
  XLSX.CFB.utils.cfb_add(container, "/_VBA_PROJECT_CUR/VBA/dir", Buffer.from([1, 2, 3, 4]));
  XLSX.CFB.utils.cfb_add(container, "/_VBA_PROJECT_CUR/VBA/ThisWorkbook", Buffer.from("Attribute VB_Name = \"ThisWorkbook\""));
  const withVba = new Uint8Array(XLSX.CFB.write(container, { type: "buffer" }) as Buffer);
  assert.equal(await refusalCodeOf(XLS_CODEC.read(withVba, FAR())), "macro");
});

test("a file that is not OLE is the wrong format, damaged OLE is refused, and the deadline is honoured", async () => {
  const text = new TextEncoder().encode("doctor.name;x\n");
  assert.equal(await refusalCodeOf(XLS_CODEC.read(text, FAR())), "wrong_format");
  const damaged = new Uint8Array(512);
  damaged.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  const code = await refusalCodeOf(XLS_CODEC.read(damaged, FAR()));
  assert.ok(["bad_syntax", "macro"].includes(code), code);
  const bytes = await XLS_CODEC.write(sampleLayout(await samplePhotos()));
  assert.equal(await refusalCodeOf(XLS_CODEC.read(bytes, { fileName: "a.xls", deadline: Date.now() - 1 })), "too_slow");
});

test("L4: a sheet that SheetJS cuts at the read range is refused as too_many_rows, never truncated silently", async () => {
  const last = QUICKSTART_LIMITS.maxRows + 20;
  const cut = biff8({ A1: { t: "s", v: "doctor.name" }, [`C${last}`]: { t: "s", v: "far below" } }, { "!ref": `A1:D${last}` });
  const started = Date.now();
  assert.equal(await refusalCodeOf(XLS_CODEC.read(cut, { fileName: "a.xls", deadline: Date.now() + 5000 })), "too_many_rows");
  assert.ok(Date.now() - started < 20_000, `took ${Date.now() - started} ms`);
  // A sheet that ends inside the range is read as before.
  const inside = biff8({ A1: { t: "s", v: "doctor.name" }, C1: { t: "s", v: "x" } }, { "!ref": "A1:D6" });
  assert.equal((await XLS_CODEC.read(inside, FAR())).entries.find((entry) => entry.key === "doctor.name" && entry.locale === "el")?.text, "x");
});
