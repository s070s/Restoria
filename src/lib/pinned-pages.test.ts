import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { comparePinned, normalisePage, recordOf } from "../../scripts/pinned-pages.mjs";

/*
 * RS-UPG-GUARD: `scripts/pinned-pages.mjs`, the record of a built `out/` (a hash per page, the stylesheet's rules) and the comparison of a
 * later build with it: a changed page or rule is named, a new look's own rules and a rebuild's volatile parts are not a change.
 */

const root = mkdtempSync(join(tmpdir(), "pinned-pages-"));
after(() => rmSync(root, { recursive: true, force: true }));

let counter = 0;
const STYLESHEET = "_next/static/chunks/aaa111.css";

const pageEl = (text: string, href = "/" + STYLESHEET) =>
  `<html><head><link rel="stylesheet" href="${href}"></head><body><p class="x">${text}</p></body></html>`;
const FOOTER = "© 2026 Ιατρείο. Τελευταία ενημέρωση: Νοέμβριος 2026";

/** A built export: two pages and one stylesheet; `files` replace or add files (relative path -> text; null removes). */
function build(files: Record<string, string | null> = {}): string {
  const defaults: Record<string, string> = {
    "el.html": pageEl(FOOTER),
    "en.html": `<html><head><link rel="stylesheet" href="/${STYLESHEET}"></head><body><p class="y">Hello</p></body></html>`,
    [STYLESHEET]: ".x{color:red}.y{color:blue}",
  };
  const out = join(root, `out-${(counter += 1)}`);
  for (const [relative, text] of Object.entries({ ...defaults, ...files })) {
    if (text === null) continue;
    mkdirSync(dirname(join(out, relative)), { recursive: true });
    writeFileSync(join(out, relative), text);
  }
  return out;
}

const record = () => recordOf(build());

test("a build compared with its own record is the same, with nothing listed", () => {
  const result = comparePinned(build(), record());
  assert.equal(result.same, true);
  assert.deepEqual(result.pages, { changed: [], missing: [], added: [] });
  assert.deepEqual(result.css, { changed: [], order: [], unsafeAdded: [], statements: [], safeAdded: 0 });
});

test("the record holds a hash per part of each page and the stylesheet text", () => {
  const made = record();
  assert.equal(made.schema, 3);
  assert.deepEqual(Object.keys(made.pages), ["el.html", "en.html"]);
  assert.deepEqual(Object.keys(made.pages["el.html"]), ["head", "body", "styles", "scripts"]);
  for (const hash of Object.values(made.pages["el.html"])) assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(made.css, ".x{color:red}.y{color:blue}");
});

test("a changed page says which part differs: head tags, visible HTML, inline CSS, scripts and page data, or the place of a script", () => {
  type Parts = { title?: string; style?: string; text?: string; script?: string; scriptFirst?: boolean };
  const withParts = ({ title = "T", style = "p{margin:0}", text = "a", script = "push(1)", scriptFirst = false }: Parts) => {
    const paragraph = `<p class="x">${text}</p>`;
    const element = `<script>${script}</script>`;
    const body = scriptFirst ? element + paragraph : paragraph + element;
    return build({ "el.html": `<html><head><title>${title}</title><link rel="stylesheet" href="/${STYLESHEET}"></head><body><style>${style}</style>${body}</body></html>` });
  };
  const made = recordOf(withParts({}));
  const partsOfChange = (parts: Parts) => comparePinned(withParts(parts), made).changedParts["el.html"];
  assert.deepEqual(partsOfChange({}), undefined);
  assert.deepEqual(partsOfChange({ title: "U" }), ["head tags"]);
  assert.deepEqual(partsOfChange({ text: "b" }), ["visible HTML"]);
  assert.deepEqual(partsOfChange({ style: "p{margin:1px}" }), ["inline CSS"]);
  assert.deepEqual(partsOfChange({ script: "push(2)" }), ["scripts and page data"]);
  assert.deepEqual(partsOfChange({ scriptFirst: true }), ["visible HTML"]);
  assert.deepEqual(partsOfChange({ text: "b", script: "push(2)" }), ["visible HTML", "scripts and page data"]);
});

test("the SVG icon's hash from another checkout's line ends is the same; another icon is a change", () => {
  // Next hashes the icon's bytes: a CRLF checkout and an LF one link the same icon under two names.
  const withIcon = (icon: string, hash: string) =>
    build({
      "icon.svg": icon,
      "el.html": `<html><head><link rel="stylesheet" href="/${STYLESHEET}"><link rel="icon" href="/icon.svg?icon.${hash}.svg" sizes="any"></head><body><p class="x">a</p><script>push("{\\"href\\":\\"/icon.svg?icon.${hash}.svg\\"}")</script></body></html>`,
    });
  const made = recordOf(withIcon("<svg>\r\n<circle/>\r\n</svg>\r\n", "1yw8f11zfvh7o"));
  assert.equal(comparePinned(withIcon("<svg>\n<circle/>\n</svg>\n", "33zam0a9mlte0"), made).same, true);
  const changed = comparePinned(withIcon("<svg>\n<rect/>\n</svg>\n", "2_o-2vm.ykya3"), made);
  assert.deepEqual(changed.changedParts["el.html"], ["head tags", "scripts and page data"]);
});

/*
 * One page as Next writes it, in the forms two platforms give it. By default the Windows form; each option changes one
 * thing, either as another platform writes it or as a real change of the page would.
 */
type Written = {
  // How a platform writes the same page.
  scripts?: number;
  otherIds?: boolean;
  rowsReversed?: boolean;
  timeZone?: string;
  metaLast?: boolean;
  repeatInline?: boolean;
  // Real changes.
  title?: string;
  metaContent?: string;
  visibleText?: string;
  attribute?: string;
  propValue?: string;
  noteText?: string;
  dropRow?: boolean;
  swapReferences?: boolean;
  moduleReference?: "link" | "react";
};

const IDS = { react: "1", link: "2", note: "3", footer: "4", first: "6", chunk: "7" };
const OTHER_IDS = { react: "9", link: "a", note: "1f", footer: "2", first: "3", chunk: "b" };

function pageData(written: Written): string {
  const { otherIds = false, rowsReversed = false, timeZone = "Europe/Athens", propValue = "Τίτλος", dropRow = false } = written;
  const id = otherIds ? OTHER_IDS : IDS;
  const chunk = otherIds ? "/_next/static/chunks/zzz999.js" : "/_next/static/chunks/bbb111.js";
  const moduleNumber = otherIds ? 63491 : 2314;
  // A text row holds its length in bytes; a "$…" or a line end inside it is only text.
  const note = written.noteText ?? `Σημείωση "$2"\nδεύτερη γραμμή`;
  const references = [`$L${id.footer}`, `$L${id.first}`];
  if (written.swapReferences) references.reverse();
  // A value used twice is written once, and the second use names the path to it: either use may be the written one.
  const shared = { className: "shared" };
  const sharedPath = `$${id.footer}:props:style`;
  const rows = [
    `${id.react}:"$Sreact.fragment"\n`,
    `${id.chunk}:"${chunk}"\n`,
    `${id.link}:I[${moduleNumber},["$${written.moduleReference === "react" ? id.react : id.chunk}"],"Link"]\n`,
    `:HL["${chunk}","script"]\n`,
    `${id.note}:T${Buffer.byteLength(note).toString(16)},${note}`,
    `${id.footer}:["$","footer",null,{"style":${JSON.stringify(shared)},"children":"$${id.note}"}]\n`,
    dropRow ? "" : `${id.first}:["$","$L${id.link}",null,{"buildYear":2026,"children":"Πρώτο"}]\n`,
  ];
  if (rowsReversed) rows.reverse();
  const second = written.repeatInline ? shared : sharedPath;
  const root = `0:["$","$${id.react}",null,{"timeZone":"${timeZone}","title":"${propValue}","style":${JSON.stringify(second)},"children":${JSON.stringify(references)}}]\n`;
  return rows.join("") + root;
}

/** The data cut into `count` scripts, as React writes it: a JSON string with no `<` in it. */
function dataScripts(data: string, count: number): string {
  const size = Math.ceil(data.length / count);
  return Array.from({ length: count }, (_unused, index) => {
    const piece = JSON.stringify([1, data.slice(index * size, (index + 1) * size)]).replace(/</g, "\\u003c");
    return `<script>self.__next_f.push(${piece})</script>`;
  }).join("");
}

function writtenPage(written: Written = {}): string {
  const { scripts = 4, metaLast = false, title = "T", metaContent = "", visibleText = "Κείμενο", attribute = "x" } = written;
  const meta = `<meta name="next-size-adjust" content="${metaContent}"/>`;
  const tags = [`<title>${title}</title>`, '<meta name="description" content="d"/>'];
  if (metaLast) tags.push(meta);
  else tags.unshift(meta);
  const head = `<link rel="stylesheet" href="/${STYLESHEET}"><script src="/_next/static/chunks/ccc222.js" async=""></script>${tags.join("")}`;
  const body = `<p class="${attribute}">${visibleText}</p><script>(self.__next_f=self.__next_f||[]).push([0])</script>`;
  return build({ "el.html": `<html><head>${head}</head><body>${body}${dataScripts(pageData(written), scripts)}</body></html>` });
}

/** The zone of the computer a page is "built on": what its page data names unless the test changes the value itself. */
const RECORDING_ZONE = "Europe/Athens";
const zoneOf = (written: Written) => written.timeZone ?? RECORDING_ZONE;

const changesFrom = (written: Written, buildZone = zoneOf(written)) =>
  comparePinned(writtenPage(written), recordOf(writtenPage(), RECORDING_ZONE), buildZone).changedParts["el.html"];

test("only the building computer's own time zone is set aside: another timeZone value is a change", () => {
  const data = ["scripts and page data"];
  assert.deepEqual(changesFrom({ timeZone: "America/New_York" }, RECORDING_ZONE), data, "on the computer that recorded");
  assert.deepEqual(changesFrom({ timeZone: "America/New_York" }, "UTC"), data, "on the Linux runner");
  assert.deepEqual(changesFrom({ timeZone: "UTC" }, "UTC"), undefined, "the runner's own zone");
});

test("a page as another platform writes it is the same page", () => {
  const variations: Record<string, Written> = {
    "the page data in one script": { scripts: 1 },
    "the page data in seven scripts": { scripts: 7 },
    "other row ids, chunk names and module numbers": { otherIds: true },
    "the rows in another order": { rowsReversed: true },
    "the build machine's time zone": { timeZone: "UTC" },
    "next-size-adjust at another place of the head": { metaLast: true },
    "the other use of a repeated value written out": { repeatInline: true },
    "all of them": { scripts: 1, otherIds: true, rowsReversed: true, timeZone: "UTC", metaLast: true, repeatInline: true },
  };
  for (const [name, written] of Object.entries(variations)) assert.deepEqual(changesFrom(written), undefined, name);
});

test("a real change still shows, also in a page written the other platform's way", () => {
  const data = ["scripts and page data"];
  const changes: [string, Written, string[]][] = [
    ["a visible text", { visibleText: "Άλλο" }, ["visible HTML"]],
    ["an attribute", { attribute: "y" }, ["visible HTML"]],
    ["a head tag", { title: "U" }, ["head tags"]],
    ["the moved head tag itself", { metaContent: "other" }, ["head tags"]],
    ["a prop value in the page data", { propValue: "Άλλος" }, data],
    ["a text row of the page data", { noteText: "Άλλη σημείωση" }, data],
    ["a removed row of the page data", { dropRow: true }, data],
    ["two rows used in each other's place", { swapReferences: true }, data],
    ["a module's row that names another row", { moduleReference: "react" }, data],
  ];
  const elsewhere: Written = { scripts: 1, otherIds: true, rowsReversed: true, timeZone: "UTC", metaLast: true };
  for (const [name, written, parts] of changes) {
    assert.deepEqual(changesFrom(written), parts, name);
    assert.deepEqual(changesFrom({ ...elsewhere, ...written }), parts, `${name}, written elsewhere`);
  }
});

test("the head's other tags keep their order", () => {
  const headed = (tags: string) => build({ "el.html": `<html><head>${tags}</head><body></body></html>` });
  const made = recordOf(headed('<title>T</title><meta name="a"/><meta name="next-size-adjust" content=""/>'));
  assert.deepEqual(comparePinned(headed('<meta name="a"/><title>T</title><meta name="next-size-adjust" content=""/>'), made).changedParts["el.html"], ["head tags"]);
  assert.deepEqual(comparePinned(headed('<title>T</title><meta name="a"/>'), made).changedParts["el.html"], ["head tags"], "the tag removed");
});

test("changed markup of one page names that page", () => {
  const result = comparePinned(build({ "el.html": pageEl("Άλλο κείμενο") }), record());
  assert.equal(result.same, false);
  assert.deepEqual(result.pages.changed, ["el.html"]);
});

test("a changed declaration of a rule a page uses names the rule and the page", () => {
  const result = comparePinned(build({ [STYLESHEET]: ".x{color:green}.y{color:blue}" }), record());
  assert.equal(result.same, false);
  assert.deepEqual(result.css.changed, [{ rule: ".x", pages: ["el.html"] }]);
});

test("a rule that names no class is listed with every page that links a stylesheet", () => {
  const made = recordOf(build({ [STYLESHEET]: ":root{--a:1}.x{color:red}" }));
  const result = comparePinned(build({ [STYLESHEET]: ":root{--a:2}.x{color:red}" }), made);
  assert.deepEqual(result.css.changed, [{ rule: ":root", pages: ["el.html", "en.html"] }]);
});

test("a removed declaration or a removed rule is a change; a new custom property on a rule is not", () => {
  assert.equal(comparePinned(build({ [STYLESHEET]: ".x{}.y{color:blue}" }), record()).css.changed[0]?.rule, ".x");
  assert.equal(comparePinned(build({ [STYLESHEET]: ".y{color:blue}" }), record()).css.changed[0]?.rule, ".x");
  assert.equal(comparePinned(build({ [STYLESHEET]: ".x{color:red;--look:1}.y{color:blue}" }), record()).same, true);
  assert.equal(comparePinned(build({ [STYLESHEET]: ".x{color:red;margin:0}.y{color:blue}" }), record()).same, false);
});

test("a new rule for a class no page uses is a safe addition", () => {
  const result = comparePinned(build({ [STYLESHEET]: ".x{color:red}.y{color:blue}.newlook{color:green}" }), record());
  assert.equal(result.same, true);
  assert.equal(result.css.safeAdded, 1);
});

test("a new rule that may reach an existing page is an unsafe addition", () => {
  const made = record();
  const withRule = (rule: string) => comparePinned(build({ [STYLESHEET]: `.x{color:red}.y{color:blue}${rule}` }), made);
  assert.deepEqual(withRule("p{margin:0}").css.unsafeAdded, ["p"]);
  assert.equal(withRule("p{margin:0}").same, false);
  assert.deepEqual(withRule(".x{margin:0}").css.unsafeAdded, [".x"], "a second rule for a class a page uses");
  assert.deepEqual(withRule(".newlook,.x{margin:0}").css.unsafeAdded, [".newlook,.x"], "one part of the list reaches a page");
  assert.deepEqual(withRule(".x:not(.newlook){margin:0}").css.unsafeAdded, [".x:not(.newlook)"], "a class inside :not() guards nothing");
  assert.equal(withRule(".newlook .x{margin:0}").same, true, "inside a class no page uses");
  assert.equal(withRule(".sm\\:newlook{margin:0}").same, true, "an escaped class name is read unescaped");
  assert.equal(withRule("@media (min-width:40rem){.newlook{margin:0}}").same, true, "a group at-rule around a new look");
  assert.equal(withRule("@media (min-width:40rem){p{margin:0}}").same, false);
});

test("a new rule for a class only a script names (added at run time) may reach an existing page", () => {
  const chunk = "_next/static/chunks/app/client.js";
  const withScript = (script: string) => comparePinned(build({ [STYLESHEET]: ".x{color:red}.y{color:blue}.newlook{color:green}", [chunk]: script }), record());
  for (const script of ['e.classList.add("newlook")', "const c='a newlook b';", "t.className=`newlook`", "newlook"]) {
    assert.deepEqual(withScript(script).css.unsafeAdded, [".newlook"], script);
  }
  // A longer name that merely holds it is another class.
  assert.equal(withScript('add("newlooks","x-newlook","newlook-wide")').same, true);
  const guarded = comparePinned(build({ [STYLESHEET]: ".x{color:red}.y{color:blue}.newlook .never{color:green}", [chunk]: 'add("newlook")' }), record());
  assert.equal(guarded.same, true, "another class of the selector is used nowhere");
});

test("a new @property or @keyframes is safe only while the recorded styles never name it", () => {
  const withSheet = (before: string, after: string) => comparePinned(build({ [STYLESHEET]: after }), recordOf(build({ [STYLESHEET]: before })));
  assert.equal(withSheet(".x{color:red}", ".x{color:red}@keyframes fresh{to{top:0}}@property --fresh{syntax:'*';inherits:false}").css.safeAdded, 2);
  assert.equal(withSheet(".x{animation:spin 1s}", ".x{animation:spin 1s}@keyframes spin{to{top:0}}").same, false);
});

test("the recorded rules keep their order, and statement at-rules stay the same list", () => {
  const made = recordOf(build({ [STYLESHEET]: "@layer a,b;.x{color:red}.y{color:blue}" }));
  const swapped = comparePinned(build({ [STYLESHEET]: "@layer a,b;.y{color:blue}.x{color:red}" }), made);
  assert.deepEqual(swapped.css.order, [".y"], "the first recorded rule found out of order");
  assert.equal(swapped.same, false);
  const statement = comparePinned(build({ [STYLESHEET]: "@layer a,c;.x{color:red}.y{color:blue}" }), made);
  assert.deepEqual(statement.css.statements.sort(), ["@layer a,b", "@layer a,c"]);
});

test("a renamed stylesheet with the same content, another build id, year or month is the same", () => {
  const made = record();
  const renamed = build({
    [STYLESHEET]: null,
    "_next/static/chunks/bbb222.css": ".x{color:red}.y{color:blue}",
    "el.html": pageEl(FOOTER.replace("2026 Ιατρείο", "2027 Ιατρείο").replace("Νοέμβριος 2026", "Δεκέμβριος 2026"), "/_next/static/chunks/bbb222.css"),
    "en.html": `<html><head><link rel="stylesheet" href="/_next/static/chunks/bbb222.css"></head><body><p class="y">Hello</p></body></html>`,
  });
  assert.equal(comparePinned(renamed, made).same, true);

  const withBuildId = (id: string) => build({ [`_next/static/${id}/_buildManifest.js`]: "x", "en.html": `<html><head><link rel="stylesheet" href="/${STYLESHEET}"></head><body><p class="y">/_next/static/${id}/a.js</p></body></html>` });
  assert.equal(comparePinned(withBuildId("IDBBBBBBBBBBBBBBBBBBB"), recordOf(withBuildId("IDAAAAAAAAAAAAAAAAAAA"))).same, true);
});

test("the build year in a page's data is normalised, and the footer's English month too", () => {
  assert.equal(normalisePage('{"buildYear":2026}', null), '{"buildYear":[YEAR]}');
  assert.equal(normalisePage('{\\"buildYear\\":2026}', null), '{\\"buildYear\\":[YEAR]}');
  assert.equal(normalisePage("<p>Last updated: November 2026</p>", null), "<p>Last updated: [MONTH_YEAR]</p>");
  assert.equal(normalisePage("© 2026 Name", null), "© [YEAR] Name");
  assert.equal(normalisePage("15:I[83610,[1],\"default\"]", null), "15:I[MODULE,[1],\"default\"]", "module numbers follow the checkout's path");
  assert.equal(
    normalisePage('push({"otherChunks":["static/chunks/10qge9wt2y69j.js","static/chunks/2b1l.js"],"runtimeModuleIds":[14789,5]});', null),
    'push({"otherChunks":["static/chunks/[chunk]","static/chunks/[chunk]"],"runtimeModuleIds":[MODULES]});',
  );
});

test("a removed page is missing and an extra page is added", () => {
  const made = record();
  assert.deepEqual(comparePinned(build({ "en.html": null }), made).pages.missing, ["en.html"]);
  const extra = comparePinned(build({ "gr/new.html": pageEl("Νέα") }), made);
  assert.deepEqual(extra.pages.added, ["gr/new.html"]);
  assert.equal(extra.same, false);
});

test("a stylesheet no page links is ignored", () => {
  const made = record();
  const result = comparePinned(build({ "_next/static/chunks/zzz999.css": ".x{color:pink}" }), made);
  assert.equal(result.same, true);
});

/** The command line on `out` and a record folder; `stdout` and `stderr` as lines. */
function cli(command: string, out: string, recordDir: string, ...more: string[]) {
  const script = join(process.cwd(), "scripts", "pinned-pages.mjs");
  const run = spawnSync(process.execPath, [script, command, "--out", out, "--record-dir", recordDir, ...more], { encoding: "utf8" });
  return { status: run.status, stdout: run.stdout.trim().split("\n"), stderr: run.stderr.trim() };
}

test("record writes the two files, check on the same build exits 0 and says how many pages are identical", () => {
  const recordDir = join(root, "record-1");
  const recorded = cli("record", build(), recordDir);
  assert.equal(recorded.status, 0);
  assert.ok(existsSync(join(recordDir, "doctor.json")) && existsSync(join(recordDir, "doctor.css")));
  assert.equal(readFileSync(join(recordDir, "doctor.css"), "utf8"), ".x{color:red}.y{color:blue}\n");
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(recordDir, "doctor.json"), "utf8"))), ["schema", "pages"]);
  const checked = cli("check", build({ [STYLESHEET]: ".x{color:red}.y{color:blue}.newlook{color:green}" }), recordDir);
  assert.equal(checked.status, 0);
  assert.deepEqual(checked.stdout, ["pinned pages: 2 pages identical, 1 new CSS rules no page uses (allowed)"]);
});

test("check exits 1 with one line per differing page or rule and the re-record line", () => {
  const recordDir = join(root, "record-2");
  cli("record", build(), recordDir);
  const result = cli("check", build({ "el.html": pageEl("Άλλο"), [STYLESHEET]: ".x{color:green}.y{color:blue}p{margin:0}", "en.html": null, "new.html": pageEl("Νέο") }), recordDir);
  assert.equal(result.status, 1);
  assert.deepEqual(result.stdout.slice(0, 7), [
    "pinned pages: DIFFERENT",
    "page changed: el.html (differs in: visible HTML)",
    "page missing: en.html",
    "page added: new.html",
    "css rule changed: .x (pages: el.html, new.html)",
    "css rule added that may reach existing pages: p",
    'An intended change of the present look? Re-record: npm run build, then node scripts/pinned-pages.mjs record, and give the reason in the commit message as a line "Pinned pages re-recorded: <reason>".',
  ]);
});

test("a list longer than forty lines is cut with the number of the rest", () => {
  const recordDir = join(root, "record-3");
  const many = (text: string) => Object.fromEntries(Array.from({ length: 45 }, (_unused, index) => [`p${index}.html`, pageEl(text)]));
  cli("record", build(many("a")), recordDir);
  const result = cli("check", build(many("b")), recordDir);
  assert.equal(result.status, 1);
  assert.equal(result.stdout.filter((line) => line.startsWith("page changed: ")).length, 40);
  assert.ok(result.stdout.includes("… and 5 more"));
});

test("a missing record or out folder, or a wrong command line, exits 2 naming what is missing", () => {
  const recordDir = join(root, "record-4");
  const noRecord = cli("check", build(), recordDir);
  assert.equal(noRecord.status, 2);
  assert.match(noRecord.stderr, /no record at .*doctor.json/);
  const noOut = cli("check", join(root, "no-such-out"), recordDir);
  assert.equal(noOut.status, 2);
  assert.match(noOut.stderr, /no-such-out is not a folder/);
  assert.equal(cli("frobnicate", build(), recordDir).status, 2);
  assert.equal(cli("check", build(), recordDir, "--bogus").status, 2);
  assert.equal(cli("check", build(), recordDir, "--name").status, 2);
});

test("a record whose line ends were turned into CRLF by a checkout still matches", () => {
  const recordDir = join(root, "record-5");
  cli("record", build(), recordDir);
  for (const file of ["doctor.json", "doctor.css"]) writeFileSync(join(recordDir, file), readFileSync(join(recordDir, file), "utf8").replace(/\n/g, "\r\n"));
  assert.equal(cli("check", build(), recordDir).status, 0);
});
