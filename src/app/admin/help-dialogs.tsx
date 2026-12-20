"use client";

import { EDITOR_SHORTCUTS, SHORTCUT_NAMES, shortcutLabel } from "@/lib/editor-shortcuts";
import type { Content } from "@/lib/schema";
import { undoLifetimeHint } from "@/lib/task-bar-copy";
import { ui } from "@/lib/ui-text";
import { Dialog } from "./dialogs";
import { KeyCaps } from "./ui-kit/key-caps";
import { GUIDE_LABEL, GUIDE_STEP_TEXTS, type GuideStep } from "./shell/editor-menus";

/** The steps without links: what a host gives no commands for shows. */
const DEFAULT_STEPS: GuideStep[] = GUIDE_STEP_TEXTS.map((text) => ({ text }));

/**
 * The Βοήθεια menu's dialogs (plan 34, DESIGN §4.2/§4.3), loaded with `next/dynamic` when one opens:
 * «Συντομεύσεις πληκτρολογίου», the help «Βοήθεια: από το παράδειγμα στη δημοσίευση» and — only while «Για προχωρημένους → Εμφάνιση τεχνικών δεδομένων
 * (JSON)» is on — «Δεδομένα JSON», a read-only view of the document built only while it is open.
 */
export type HelpKind = "shortcuts" | "guide" | "json";

export default function HelpDialog({
  kind,
  mac,
  phone,
  content,
  steps = DEFAULT_STEPS,
  onClose,
}: {
  kind: HelpKind;
  mac: boolean;
  /** Below 768 px the editor shows one pane at a time: the guide says so instead of «αριστερά … δεξιά». */
  phone: boolean;
  content: Content;
  /** The guide's task list with its links (`guideSteps`); without it the steps are plain sentences. */
  steps?: GuideStep[];
  onClose: () => void;
}) {
  // A link closes the guide first, so the dialog or panel it opens is the only one on screen.
  const runStep = (action: GuideStep["action"]) => {
    onClose();
    action?.run();
  };
  const close = <HelpDialogClose onClose={onClose} />;

  if (kind === "shortcuts") {
    return (
      <Dialog
        open
        lightDismiss
        title="Συντομεύσεις πληκτρολογίου"
        description="Οι εντολές ενότητας ισχύουν για την επιλεγμένη ενότητα, όταν βρίσκεστε στη λίστα των ενοτήτων της σελίδας ή στην προεπισκόπηση, όχι μέσα σε ένα πεδίο."
        onClose={onClose}
      >
        <HelpDialogShortcuts mac={mac} />
        {close}
      </Dialog>
    );
  }

  if (kind === "guide") {
    return (
      <Dialog open lightDismiss title={GUIDE_LABEL} description="Τέσσερα βήματα από το παράδειγμα ως τον ιστότοπο του πελάτη." onClose={onClose}>
        <HelpDialogGuideSteps steps={steps} onStep={runStep} />
        <HelpDialogGuideNotes phone={phone} mac={mac} />
        {close}
      </Dialog>
    );
  }

  return (
    <Dialog open lightDismiss title="Δεδομένα JSON" description="Το περιεχόμενο του ιστότοπου όπως αποθηκεύεται, μόνο για ανάγνωση." onClose={onClose} wide>
      <pre className="debug-json" tabIndex={0}>
        {JSON.stringify(content, null, 2)}
      </pre>
      {close}
    </Dialog>
  );
}

/** «Κλείσιμο», under the text of every dialog. */
function HelpDialogClose({ onClose }: { onClose: () => void }) {
  return (
    <div className="admin-dialog-actions">
      <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onClose} data-autofocus="">
        {ui("Κλείσιμο")}
      </button>
    </div>
  );
}

/** The shortcuts' table: each command with its keys. */
function HelpDialogShortcuts({ mac }: { mac: boolean }) {
  return (
    <table className="shortcut-table">
      <thead>
        <tr>
          <th scope="col">{ui("Εντολή")}</th>
          <th scope="col">{ui("Πλήκτρα")}</th>
        </tr>
      </thead>
      <tbody>
        {EDITOR_SHORTCUTS.map((action) => (
          <tr key={action}>
            <td>{ui(SHORTCUT_NAMES[action])}</td>
            <td>
              <KeyCaps shortcut={shortcutLabel(action, mac)} />
              {/* The key caps are decoration (aria-hidden): the keys are read from here. */}
              <span className="visually-hidden">{shortcutLabel(action, mac)}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The guide's task list: each step's sentence, with its link button when it has one. */
function HelpDialogGuideSteps({ steps, onStep }: { steps: GuideStep[]; onStep: (action: GuideStep["action"]) => void }) {
  return (
    <ol className="guide-steps" style={{ display: "grid", gap: "0.5rem", paddingInlineStart: "1.25rem", fontSize: "0.9rem" }}>
      {steps.map((step) => (
        <li key={step.text}>
          {ui(step.text)}
          {step.action ? (
            <>
              {" "}
              <button type="button" className="admin-dialog-button" onClick={() => onStep(step.action)}>
                {ui(step.action.label)}
              </button>
            </>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** «Πώς δουλεύει ο επεξεργαστής»: the guide's notes on how the editor works. */
function HelpDialogGuideNotes({ phone, mac }: { phone: boolean; mac: boolean }) {
  return (
    <>
      <h3 style={{ fontSize: "1rem", margin: "1rem 0 0.5rem" }}>{ui("Πώς δουλεύει ο επεξεργαστής")}</h3>
      <ul className="plain-list" style={{ fontSize: "0.9rem", display: "grid", gap: "0.5rem" }}>
        <li>{phone ? ui("Στο κινητό η προεπισκόπηση πιάνει όλη την οθόνη· όταν διαλέξετε μια ενότητα, οι ρυθμίσεις της ανοίγουν από κάτω.") : ui("Η προεπισκόπηση του ιστότοπου πιάνει όλο το πλάτος και ενημερώνεται με κάθε αλλαγή· όταν διαλέξετε μια ενότητα, οι ρυθμίσεις της ανοίγουν στα δεξιά.")}</li>
        <li>
          {ui("Οι καρτέλες κάτω από την πάνω γραμμή είναι οι σελίδες του ιστότοπου· το κουμπί «Ενότητες» δείχνει τις ενότητες της σελίδας με τη σειρά τους.")}{" "}
          {phone
            ? ui("Μπορείτε επίσης να αγγίξετε μια ενότητα στην προεπισκόπηση· ανοίγουν αμέσως οι ρυθμίσεις της.")
            : ui("Μπορείτε επίσης να πατήσετε μια ενότητα της προεπισκόπησης.")}
        </li>
        <li>
          {ui("Το «Οι ιστότοποί μου» (←) αποθηκεύει και σας γυρίζει στη λίστα των ιστότοπων.")} {ui("Η ενότητα που επεξεργάζεστε έχει το ίδιο μπλε χρώμα και το ίδιο όνομα στις «Ενότητες» και στην προεπισκόπηση.")}
        </li>
        <li>
          {ui("Με «Τι θέλετε να αλλάξετε;» ({shortcut}) βρίσκετε γρήγορα μια εντολή, μια σελίδα, μια ενότητα ή μια ρύθμιση και πηγαίνετε εκεί με ένα Enter.", {
            shortcut: shortcutLabel("finder", mac),
          })}
        </li>
        <li>
          {ui("Οι εντολές μιας ενότητας (προσθήκη, αντιγραφή, μετακίνηση, απόκρυψη, διαγραφή) είναι στο μενού ⋮⋮ της γραμμής της στις «Ενότητες», στη γραμμή εργαλείων της στην προεπισκόπηση και στο «Τι θέλετε να αλλάξετε;» ({shortcut}).", {
            shortcut: shortcutLabel("finder", mac),
          })}
        </li>
        <li>{ui("Στην προεπισκόπηση, το «+ Ενότητα εδώ» πάνω ή κάτω από μια ενότητα προσθέτει νέα ενότητα σε εκείνη τη θέση.")}</li>
        <li>{ui("Οι «Ρυθμίσεις ιστότοπου» έχουν ό,τι ισχύει για όλο τον ιστότοπο: όνομα, επικοινωνία, ωράριο, ανακοίνωση, στυλ, φωτογραφίες, φόρμες.")}</li>
        <li>{ui("Οι αλλαγές αποθηκεύονται μόνες τους λίγα δευτερόλεπτα μετά την τελευταία σας αλλαγή· το «Περισσότερα → Αποθήκευση» αποθηκεύει αμέσως.")}</li>
        <li>
          {ui("Με «Αναίρεση» επιστρέφετε ένα βήμα πίσω, και με «Ιστορικό εκδόσεων…» σε μια παλιότερη αποθηκευμένη μορφή.")} {undoLifetimeHint()}
        </li>
      </ul>
    </>
  );
}
