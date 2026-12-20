"use client";

import { useEffect, useMemo, useState } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { componentNames, componentRoots, editorComponents, placedLevels } from "@/lib/parts/component-edits";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import { treeSchematic, treeTextLines } from "@/lib/parts/schematic";
import type { Part } from "@/lib/parts/schema";
import type { StyleDevice } from "@/lib/parts/tree-edit";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import type { Content } from "@/lib/schema";
import type { SectionEntry } from "@/lib/section-ops";
import { ui } from "@/lib/ui-text";
import { categoryLabel } from "./component-dialogs";
import { ComponentPreview } from "./component-preview";
import { Dialog } from "./dialogs";
import { useEditor, type EditorLibrary } from "./editor-context";
import { SchematicSvg } from "./field-kit-lists";
import type { ComponentUpdate, DroppedChange } from "./host";
import { PartsEditor } from "./parts-editor";

/**
 * A saved component in the «Κοινές ενότητες» tab (plan 42 phase 4, DESIGN §4.2–4.3): its `parts` block opens in the same
 * side-panel editor as a «Σύνθεση» section (`PartsEditor`), under its name, category and version. On the Owner's
 * editor (D9 a) it also offers «Στη βιβλιοθήκη» (a new library version with a one-line note) and, when the
 * library holds a newer version of it, «Ενημέρωση»: the old and the new side by side — each drawn for real in a
 * preview frame of its own (`ComponentPreview`), else as a small picture with its words — then, when some instance
 * changes would be dropped, a step that lists them first (D11 a: never automatic).
 */

type Block = Content["blocks"][string];

export function ComponentBlockEditor({
  blockId,
  block,
  blocks,
  device,
  themeTokens,
  englishEnabled,
  formIds,
  onChange,
  onCommit,
  readContent,
}: {
  blockId: string;
  block: Block;
  blocks: Content["blocks"];
  device: StyleDevice;
  themeTokens: Content["theme"]["tokens"];
  /** Whether the site shows English (`identity.englishEnabled`). */
  englishEnabled: boolean;
  formIds: string[];
  onChange: (id: string, next: Block) => void;
  onCommit: (id: string, next: Block, text: string) => void;
  /** The site's document now: «Ενημέρωση» draws the component in it. */
  readContent: () => Content;
}) {
  const { library } = useEditor();
  const info = editorComponents({ [blockId]: block })[0]?.info ?? null;
  return (
    <div className="field-group">
      {info ? (
        <p className="field-desc">
          {ui("Στοιχείο «{name}» · {category} · έκδοση {version}", { name: info.name, category: categoryLabel(info.category), version: info.version })}
          {info.from ? ` · ${ui("από τη βιβλιοθήκη")}` : ""}
        </p>
      ) : null}
      {library ? (
        <LibraryActions library={library} blockId={blockId} block={block} fromVersion={info?.from?.version ?? null} device={device} readContent={readContent} />
      ) : null}
      <PartsEditor
        props={block.props}
        onProps={(props) => onChange(blockId, { ...block, props })}
        onCommit={(props, text) => onCommit(blockId, { ...block, props }, text)}
        device={device}
        themeTokens={themeTokens}
        formIds={formIds}
        popups={Object.keys(blocks).filter((id) => blocks[id].hidden)}
        components={Object.keys(blocks).filter((id) => id !== blockId && blocks[id].type === PARTS_SECTION_TYPE)}
        componentRoots={componentRoots(blocks)}
        componentNames={componentNames(blocks)}
        englishEnabled={englishEnabled}
        // Its own levels add to those above its deepest place (D9).
        placedLevels={placedLevels(readContent(), blockId)}
      />
    </div>
  );
}

/** What the last library action said: a success, or the route's refusal. */
type ActionNotice = { kind: "ok" | "error"; text: string };

/** «Στη βιβλιοθήκη» and, when the library is newer, «Ενημέρωση». */
function LibraryActions({
  library,
  blockId,
  block,
  fromVersion,
  device,
  readContent,
}: {
  library: EditorLibrary;
  blockId: string;
  block: Block;
  fromVersion: number | null;
  device: StyleDevice;
  readContent: () => Content;
}) {
  const { dialogs, announce } = useEditor();
  const [update, setUpdate] = useState<ComponentUpdate | null>(null);
  const [comparing, setComparing] = useState(false);
  const [notice, setNotice] = useState<ActionNotice | null>(null);
  const [busy, setBusy] = useState(false);

  // Asked again whenever the version this site keeps changes (after a publish or an update).
  useEffect(() => {
    if (fromVersion === null) return;
    let alive = true;
    void library.commands.updates().then((answer) => {
      if (alive) setUpdate(answer.ok ? (answer.value.find((entry) => entry.blockId === blockId) ?? null) : null);
    });
    return () => {
      alive = false;
    };
  }, [library, blockId, fromVersion]);

  const say = (next: ActionNotice) => {
    setNotice(next);
    announce(next.text);
  };

  async function publish() {
    const note = await dialogs.prompt({
      title: "Στη βιβλιοθήκη",
      message: ui("Το στοιχείο γίνεται νέα έκδοση στη βιβλιοθήκη, για τους άλλους ιστότοπους. Γράψτε σε μία γραμμή τι είναι ή τι άλλαξε."),
      label: "Σημείωση",
      emptyError: "Γράψτε μια σημείωση.",
      confirmLabel: "Αποστολή",
      validate: (value) => (value.length > PARTS_LIMITS.maxVersionNoteLength ? ui("Έως {max} χαρακτήρες.", { max: PARTS_LIMITS.maxVersionNoteLength }) : null),
    });
    if (note === null) return;
    setBusy(true);
    const result = await library.run((ifMatch) => library.commands.publish({ blockId, note, ifMatch }));
    setBusy(false);
    say(result.ok ? { kind: "ok", text: ui("Η έκδοση {version} μπήκε στη βιβλιοθήκη.", { version: result.value.version }) } : { kind: "error", text: result.message });
  }

  const currentRoot = (block.props.root ?? null) as Part | null;
  return (
    <div className="field-group">
      <LibraryActionsButtons busy={busy} update={update} onPublish={() => void publish()} onCompare={() => setComparing(true)} />
      <LibraryActionsNewer update={update} />
      <LibraryActionsNotice notice={notice} />
      {comparing && update && currentRoot ? (
        <UpdateDialog
          library={library}
          update={update}
          currentRoot={currentRoot}
          blockProps={block.props}
          device={device}
          readContent={readContent}
          onClose={() => setComparing(false)}
          onDone={(text) => {
            setComparing(false);
            setUpdate(null);
            say({ kind: "ok", text });
          }}
        />
      ) : null}
    </div>
  );
}

/** The «Στη βιβλιοθήκη» button and, when the library is newer, the «Ενημέρωση» one. */
function LibraryActionsButtons({
  busy,
  update,
  onPublish,
  onCompare,
}: {
  busy: boolean;
  update: ComponentUpdate | null;
  onPublish: () => unknown;
  onCompare: () => unknown;
}) {
  return (
    <div className="section-add">
      <button type="button" className="button-ghost" disabled={busy} onClick={onPublish}>
        {ui("Στη βιβλιοθήκη")}
      </button>
      {update ? (
        <button type="button" className="button-primary" disabled={busy} onClick={onCompare}>
          {ui("Ενημέρωση")}
        </button>
      ) : null}
    </div>
  );
}

/** The line that says the library holds a newer version. */
function LibraryActionsNewer({ update }: { update: ComponentUpdate | null }) {
  if (!update) return null;
  return <p className="field-desc">{ui("Η βιβλιοθήκη έχει νεότερη έκδοση ({version}).", { version: update.toVersion })}</p>;
}

/** What the last library action said. */
function LibraryActionsNotice({ notice }: { notice: ActionNotice | null }) {
  if (!notice) return null;
  return (
    <p role="status" className={notice.kind === "ok" ? "save-status" : "save-status save-status-error"}>
      {notice.text}
    </p>
  );
}

/** The plain name of an instance field an update would drop. */
const DROPPED_FIELD_NAMES: Readonly<Record<string, string>> = {
  text: "κείμενο",
  label: "κείμενο",
  src: "εικόνα",
  alt: "περιγραφή εικόνας",
  target: "σύνδεσμος",
};

function droppedLine(change: DroppedChange): string {
  if (change.field === null) return ui("«{part}»: όλες οι αλλαγές (το μέρος δεν υπάρχει πια)", { part: change.partId });
  return ui("«{part}»: {field}", { part: change.partId, field: ui(DROPPED_FIELD_NAMES[change.field] ?? change.field) });
}

const UPDATE_STYLES = `
.component-compare { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.75rem; margin: 0 0 0.75rem; }
.component-compare figure { position: relative; margin: 0; padding: 0.5rem; border: 1px solid ${P.border}; border-radius: 8px; }
.component-compare figcaption { font-weight: 600; margin-bottom: 0.35rem; }
.component-compare .variant-schematic { width: 100%; max-width: 12rem; height: auto; aspect-ratio: 1; }
.component-notes { margin: 0 0 0.75rem; padding-inline-start: 1.2rem; }
.component-words { margin: 0.4rem 0 0; padding-inline-start: 1.1rem; font-size: 0.85rem; overflow-wrap: anywhere; }
`;

/** A version as a small picture with its words: what shows while (or when) its preview frame is not available. */
function TreeSketch({ root }: { root: Part }) {
  return (
    <>
      <SchematicSvg boxes={treeSchematic(root)} />
      <TreeWords root={root} />
    </>
  );
}

/** The words a version shows, under its picture, so a change of text is seen too. */
function TreeWords({ root }: { root: Part }) {
  const lines = treeTextLines(root);
  if (lines.length === 0) return null;
  return (
    <ul className="component-words">
      {lines.map((line, index) => (
        <li key={index}>{line.slice(0, 80)}</li>
      ))}
    </ul>
  );
}

/**
 * «Ενημέρωση»: the site's version and the library's side by side, the notes in between, what changes, and — when
 * instance changes would be dropped — a second step that lists them before anything is applied.
 */
function UpdateDialog({
  library,
  update,
  currentRoot,
  blockProps,
  device,
  readContent,
  onClose,
  onDone,
}: {
  library: EditorLibrary;
  update: ComponentUpdate;
  currentRoot: Part;
  /** The component block's props (its tree and its name), drawn by the preview frames. */
  blockProps: Record<string, unknown>;
  device: StyleDevice;
  readContent: () => Content;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  // The document both frames draw in, as it is when the dialog opens.
  const [content] = useState(readContent);
  const [nextRoot, setNextRoot] = useState<Part | null>(null);
  const [step, setStep] = useState<"compare" | "confirm">("compare");
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The changes to list: the preview's, or the route's own list when it refused without a confirmation.
  const [dropped, setDropped] = useState<readonly DroppedChange[]>(update.dropped);

  useEffect(() => {
    let alive = true;
    void library.commands.entry(update.libraryId, update.toVersion).then((answer) => {
      if (!alive) return;
      if (answer.ok) setNextRoot(answer.value.root);
      else setFailure(answer.message);
    });
    return () => {
      alive = false;
    };
  }, [library, update.libraryId, update.toVersion]);

  async function apply(confirmDrop: boolean) {
    setBusy(true);
    setFailure(null);
    const result = await library.run((ifMatch) => library.commands.update({ blockId: update.blockId, confirmDrop, ifMatch }));
    setBusy(false);
    if (result.ok) {
      onDone(ui("Το στοιχείο «{name}» ενημερώθηκε στην έκδοση {version}.", { name: update.name, version: result.value.version }));
      return;
    }
    if (result.details?.reason !== "confirm_drop") {
      setFailure(result.message);
      return;
    }
    if (Array.isArray(result.details.dropped)) setDropped(result.details.dropped as DroppedChange[]);
    setStep("confirm");
  }

  const proceed = () => (dropped.length > 0 ? setStep("confirm") : void apply(false));
  const currentEntry = useMemo(() => ({ type: PARTS_SECTION_TYPE, props: blockProps }) as SectionEntry, [blockProps]);
  const nextEntry = useMemo(() => (nextRoot ? ({ type: PARTS_SECTION_TYPE, props: { ...blockProps, root: nextRoot } } as SectionEntry) : null), [blockProps, nextRoot]);
  const currentTitle = ui("Τώρα (έκδοση {version})", { version: update.fromVersion });
  const nextTitle = ui("Νέα (έκδοση {version})", { version: update.toVersion });
  return (
    <Dialog open lightDismiss={!busy} wide title="Ενημέρωση" description={ui("Το στοιχείο «{name}»: η έκδοση του ιστότοπου και η νέα της βιβλιοθήκης.", { name: update.name })} onClose={onClose}>
      <style href="admin-component-update" precedence="default">
        {UPDATE_STYLES}
      </style>
      {step === "compare" ? (
        <UpdateDialogCompare
          update={update}
          content={content}
          device={device}
          currentRoot={currentRoot}
          currentEntry={currentEntry}
          currentTitle={currentTitle}
          nextRoot={nextRoot}
          nextEntry={nextEntry}
          nextTitle={nextTitle}
        />
      ) : (
        <UpdateDialogDropped dropped={dropped} />
      )}
      <UpdateDialogFailure failure={failure} />
      <UpdateDialogActions step={step} busy={busy} onClose={onClose} onProceed={proceed} onConfirm={() => void apply(true)} />
    </Dialog>
  );
}

/** The first step: the site's version and the library's side by side, the notes, and what changes. */
function UpdateDialogCompare({
  update,
  content,
  device,
  currentRoot,
  currentEntry,
  currentTitle,
  nextRoot,
  nextEntry,
  nextTitle,
}: {
  update: ComponentUpdate;
  content: Content;
  device: StyleDevice;
  currentRoot: Part;
  currentEntry: SectionEntry;
  currentTitle: string;
  nextRoot: Part | null;
  nextEntry: SectionEntry | null;
  nextTitle: string;
}) {
  return (
    <>
      <div className="component-compare">
        <figure>
          <figcaption>{currentTitle}</figcaption>
          <ComponentPreview content={content} entry={currentEntry} device={device} title={currentTitle} fallback={<TreeSketch root={currentRoot} />} />
        </figure>
        <figure>
          <figcaption>{nextTitle}</figcaption>
          {nextRoot && nextEntry ? (
            <ComponentPreview content={content} entry={nextEntry} device={device} title={nextTitle} fallback={<TreeSketch root={nextRoot} />} />
          ) : (
            <p className="field-desc">{ui("Φόρτωση…")}</p>
          )}
        </figure>
      </div>
      <ul className="component-notes">
        {update.notes.map((note) => (
          <li key={note.version}>{ui("Έκδοση {version}: {note}", { version: note.version, note: note.note })}</li>
        ))}
      </ul>
      <p className="admin-dialog-text">
        {ui("Νέα μέρη: {added} · Αφαιρούνται: {removed} · Αλλάζουν: {changed}.", { added: update.added.length, removed: update.removed.length, changed: update.changed.length })}
      </p>
      {update.changedHere ? <p className="admin-dialog-text">{ui("Το στοιχείο άλλαξε σε αυτόν τον ιστότοπο: η ενημέρωση αντικαθιστά αυτές τις αλλαγές.")}</p> : null}
      <p className="admin-dialog-text">{ui("Οι αλλαγές κειμένων, εικόνων και συνδέσμων στις θέσεις του στοιχείου μένουν.")}</p>
    </>
  );
}

/** The second step: the instance changes that would be dropped. */
function UpdateDialogDropped({ dropped }: { dropped: readonly DroppedChange[] }) {
  return (
    <>
      <p className="admin-dialog-text">{ui("Αυτές οι αλλαγές θέσεων αφορούν μέρη που η νέα έκδοση δεν έχει πια, οπότε θα αφαιρεθούν:")}</p>
      <ul className="component-notes">
        {dropped.map((change, index) => (
          <li key={`${change.partId}-${change.field ?? "all"}-${index}`}>{droppedLine(change)}</li>
        ))}
      </ul>
    </>
  );
}

/** The route's refusal, when there is one. */
function UpdateDialogFailure({ failure }: { failure: string | null }) {
  if (!failure) return null;
  return (
    <p role="alert" className="admin-dialog-error">
      {failure}
    </p>
  );
}

/** «Άκυρο» and the button of the current step. */
function UpdateDialogActions({
  step,
  busy,
  onClose,
  onProceed,
  onConfirm,
}: {
  step: "compare" | "confirm";
  busy: boolean;
  onClose: () => unknown;
  onProceed: () => unknown;
  onConfirm: () => unknown;
}) {
  return (
    <div className="admin-dialog-actions">
      <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onClose}>
        {ui("Άκυρο")}
      </button>
      {step === "compare" ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" disabled={busy} onClick={onProceed}>
          {ui("Ενημέρωση")}
        </button>
      ) : (
        <button type="button" className="admin-dialog-button admin-dialog-danger" disabled={busy} onClick={onConfirm}>
          {ui("Επιβεβαίωση")}
        </button>
      )}
    </div>
  );
}
