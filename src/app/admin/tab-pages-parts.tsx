"use client";

import type { ComponentProps, ReactNode } from "react";
import type { Content } from "@/lib/schema";
import type { Part } from "@/lib/parts/schema";
import { componentNames, componentRoots, suggestComponentName } from "@/lib/parts/component-edits";
import { PARTS_SECTION_TYPE, type ComponentCategory } from "@/lib/parts/tokens";
import { sectionKey } from "@/lib/section-keys";
import type { SectionEntry } from "@/lib/section-ops";
import { ui } from "@/lib/ui-text";
import { SaveComponentDialog } from "./component-dialogs";
import type { PreviewDevice } from "./live-preview";
import { PartsEditor } from "./parts-editor";
import type { resolveSectionEntry } from "@/lib/content-resolve";
import type { InspectorTabId } from "./panels/inspector-tabs";

type ResolvedSection = NonNullable<ReturnType<typeof resolveSectionEntry>>;

/** The parts of `SectionSettings` (tab-pages.tsx) that draw one kind of section: the parent keeps the state and the handlers. */

/** A synced shared section's settings: where its content lives, and the way there. */
export function SectionSettingsSynced({
  own,
  data,
  onOpen,
}: {
  own: Record<string, string>;
  data: ReactNode;
  onOpen: () => void;
}) {
  return (
    <div className="field-group">
      <div className="field-group" {...own}>
        <p className="field-desc">
          {ui("Κοινή ενότητα: οι αλλαγές της γίνονται στις «Κοινές ενότητες» και ισχύουν σε κάθε σελίδα που τη δείχνει.")}
        </p>
        <div className="section-add">
          <button type="button" className="button-ghost" title={ui("Άνοιγμα στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες»")} onClick={onOpen}>
            {ui("Άνοιγμα κοινής ενότητας")}
          </button>
        </div>
      </div>
      {data}
    </div>
  );
}

/** A «Σύνθεση» section's settings: its parts editor, and the dialog that saves one of its boxes as a component. */
export function SectionSettingsParts({
  own,
  entry,
  section,
  content,
  readOnly,
  formIds,
  onProps,
  onCommitProps,
  device,
  selectedPart,
  onSelectPart,
  pane,
  savingBox,
  onSaveBox,
  onCloseSave,
  onSaveComponent,
}: {
  own: Record<string, string>;
  entry: SectionEntry;
  section: ResolvedSection;
  content: Content;
  readOnly: boolean;
  formIds: string[];
  onProps: (props: Record<string, unknown>) => void;
  onCommitProps: (props: Record<string, unknown>, text: string) => void;
  device: PreviewDevice;
  selectedPart?: string;
  onSelectPart: (id: string) => void;
  pane?: InspectorTabId;
  /** The box being saved as a component, when the dialog is open. */
  savingBox: Part | null;
  onSaveBox: (partId: string, name: string, category: ComponentCategory) => string | null;
  onCloseSave: () => void;
  onSaveComponent: ComponentProps<typeof PartsEditor>["onSaveComponent"];
}) {
  return (
    <div {...own}>
      {savingBox ? (
        <SaveComponentDialog
          suggested={suggestComponentName(savingBox) ?? ""}
          onSave={(name, category) => onSaveBox(savingBox.id, name, category)}
          onClose={onCloseSave}
        />
      ) : null}
      <fieldset className="editor-lock" disabled={readOnly}>
        <PartsEditor
          key={sectionKey(entry)}
          props={section.props}
          onProps={onProps}
          onCommit={onCommitProps}
          device={device}
          selectedPart={selectedPart}
          onSelectPart={onSelectPart}
          themeTokens={content.theme.tokens}
          formIds={formIds}
          popups={Object.keys(content.blocks).filter((id) => content.blocks[id].hidden)}
          components={Object.keys(content.blocks).filter((id) => content.blocks[id].type === PARTS_SECTION_TYPE)}
          componentRoots={componentRoots(content.blocks)}
          componentNames={componentNames(content.blocks)}
          englishEnabled={content.identity.englishEnabled}
          onSaveComponent={onSaveComponent}
          pane={pane}
          insideOffSection={section.motion === "off"}
        />
      </fieldset>
    </div>
  );
}
