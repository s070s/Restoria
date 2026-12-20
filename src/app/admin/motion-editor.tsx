"use client";

import { useId, useMemo } from "react";
import { SITE_KINDS, withKindAnimation } from "@/lib/animation/edit";
import type { ComponentAnimation } from "@/lib/animation/schema";
import type { ComponentKind } from "@/lib/animation/vocabulary";
import { ENTER_EXTRA_MAX, ENTER_EXTRA_STEP, resolveEnterExtra, resolveMotionLevel, withEnterExtra, withMotionLevel, type MotionLevel } from "@/lib/motion";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { AnimationControl, AnimationSiteContext, type AnimationSite } from "./animation-control";
import { NumberSliderField } from "./number-slider-field";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

type Theme = Content["theme"];

/** The list value that removes the level: the site keeps the motion it has today. */
const AS_BEFORE = "";

/** One choice of the list: the Greek words it shows and the plain sentence under them (English: `ui-text/en/drk1112-motion.ts`). */
interface MotionChoice {
  value: MotionLevel | typeof AS_BEFORE;
  label: string;
  explanation: string;
}

/**
 * The choices in the order shown. «Ήρεμη» is the recommended one (it is what a new site gets and what
 * dr-deigmatias runs, with a clearly visible but unhurried movement), «Ζωντανή» the one that moves more than calm.
 */
const CHOICES: readonly MotionChoice[] = [
  {
    value: AS_BEFORE,
    label: "Όπως πριν",
    explanation: "Ο ιστότοπος κρατά την κίνηση που έχει ήδη. Τίποτα δεν αλλάζει.",
  },
  {
    value: "off",
    label: "Καμία κίνηση",
    explanation: "Τίποτα δεν κινείται: οι ενότητες φαίνονται αμέσως και τα κουμπιά δεν ανασηκώνονται.",
  },
  {
    value: "calm",
    label: "Ήρεμη (προτεινόμενη)",
    explanation:
      "Οι ενότητες ανεβαίνουν και εμφανίζονται απαλά, μία μόνο φορά, καθώς κυλάει η σελίδα, με κίνηση που φαίνεται καθαρά αλλά μένει ήρεμη. Οι κάρτες και τα κουμπιά ανασηκώνονται και παίρνουν σκιά όταν περνάει από πάνω το ποντίκι. Η κορυφή της σελίδας καλωσορίζει με απαλό ξεθώριασμα, οι φωτογραφίες ξεθωριάζουν καθώς εμφανίζονται (όπου το υποστηρίζει ο περιηγητής), η σελίδα ανοίγει με ελαφρύ ξεθώριασμα, το μενού του κινητού ανοίγει ήρεμα και η μπάρα του μενού παίρνει ελαφριά σκιά όταν κυλήσει η σελίδα.",
  },
  {
    value: "lively",
    label: "Ζωντανή",
    explanation:
      "Όλα όσα κάνει η ήρεμη, αλλά πιο έντονα: οι ενότητες ανεβαίνουν από πιο μακριά και πιο αργά, οι κάρτες και τα κουμπιά ανασηκώνονται περισσότερο, και οι φωτογραφίες και η σελίδα ξεθωριάζουν πιο αργά και πιο φανερά.",
  },
];

/** What the setting changes, and what a visitor who asked for less motion gets, said under the title. */
export const MOTION_NOTE =
  "Πώς εμφανίζονται οι ενότητες καθώς κυλάει η σελίδα και πώς αντιδρούν τα κουμπιά και οι κάρτες. Ένας επισκέπτης που έχει ζητήσει λιγότερη κίνηση από τη συσκευή του δεν βλέπει καμία κίνηση, όποια επιλογή κι αν γίνει.";

/** The extra entrance times the box and slider accept: 0 to the maximum in steps of the step (RS-SITE-LOOK-01); 0 stores nothing. */
const ENTER_EXTRA_RANGE = { min: 0, max: ENTER_EXTRA_MAX } as const;

/** What the extra entrance time changes, said under its box. */
const ENTER_EXTRA_NOTE =
  "Κάνει πιο αργή την είσοδο κάθε στοιχείου που δεν έχει δική του διάρκεια. Μια κίνηση στην οποία έχετε ορίσει εσείς διάρκεια δεν αλλάζει. Με «Καμία κίνηση» δεν έχει αποτέλεσμα.";

/** Where one section opts out, said under the list. */
export const MOTION_SECTION_NOTE =
  "Για μία μόνο ενότητα χωρίς κίνηση: στις «Ενότητες», στο μενού ⋮⋮ της ενότητας, επιλέξτε «Χωρίς κίνηση».";

/** The kinds of element a site default reaches, each with the elements it means in plain words (design 4.3). */
const KIND_TEXTS: Readonly<Record<ComponentKind, { title: string; open: string; reaches: string }>> = {
  button: {
    title: "Κουμπιά",
    open: "Κίνηση κουμπιών…",
    reaches: "Κάθε κουμπί και κάθε σύνδεσμος-κουμπί μέσα στις ενότητες, και το κουμπί της σελίδας υπηρεσίας. Ό,τι ορίσετε εδώ αντικαθιστά την ανύψωση που δίνει το επίπεδο κίνησης.",
  },
  card: {
    title: "Κάρτες",
    open: "Κίνηση καρτών…",
    reaches: "Οι κάρτες που είναι σύνδεσμοι ή περιέχουν σύνδεσμο, και οι κάρτες των κοινωνικών δικτύων. Δεν περιλαμβάνει τις κάρτες που έχουν δική τους σχεδιασμένη κίνηση.",
  },
  image: {
    title: "Εικόνες",
    open: "Κίνηση εικόνων…",
    reaches: "Κάθε εικόνα μέσα στις ενότητες, στη σελίδα υπηρεσίας και στο ιστολόγιο. Η κίνηση με την κύλιση αφορά μόνο τις εικόνες που φορτώνουν πιο κάτω στη σελίδα, όχι την εικόνα της κορυφής.",
  },
  icon: {
    title: "Εικονίδια",
    open: "Κίνηση εικονιδίων…",
    reaches: "Τα εικονίδια μέσα σε κουμπί ή σε κάρτα με σύνδεσμο: κινούνται όταν το ποντίκι ή το πληκτρολόγιο πάει στο κουμπί ή στην κάρτα.",
  },
};

/** What the level feeds, and where the site defaults stop: said under «Κίνηση ανά είδος στοιχείου». */
const COMPONENT_DEFAULTS_NOTE =
  "Εδώ ορίζετε την κίνηση που παίρνουν όλα τα κουμπιά, οι κάρτες, οι εικόνες και τα εικονίδια του ιστότοπου. Ό,τι δεν ορίζετε εδώ ακολουθεί το επίπεδο κίνησης που επιλέξατε παραπάνω· μια κίνηση που δίνετε σε ένα στοιχείο μόνο του αντικαθιστά αυτήν γι' εκείνο το στοιχείο.";
const COMPONENT_DEFAULTS_LEFT_OUT =
  "Δεν αφορά την κεφαλίδα, το μενού, το υποσέλιδο, τα στοιχεία επικοινωνίας και τα εργαλεία αναπαραγωγής (βίντεο, ήχος, μεγέθυνση φωτογραφιών).";

/**
 * «Κίνηση ανά είδος στοιχείου» (RS-ANIM-05, design 4.3): the site defaults of `theme.motion.components`, one «Κίνηση…» panel per kind. Each says which elements
 * it reaches; a kind left empty stores nothing (`withKindAnimation`), so a site that sets none is as it was.
 */
function ComponentDefaultsEditor({ value, onChange }: { value: Theme; onChange: (next: Theme) => void }) {
  const level = resolveMotionLevel(value);
  const components = value.motion?.components;
  const site = useMemo<AnimationSite>(() => ({ level, components }), [level, components]);
  return (
    <AnimationSiteContext.Provider value={site}>
      {/* Closed (AUD-09-e-001); `openFoldsAround` opens it for a jump to a panel inside. */}
      <details className="admin-details">
        <summary>
          {/* Drawn inside «Κίνηση» (MotionEditor), so one level below it. */}
          <SubgroupTitle nested>{ui("Κίνηση ανά είδος στοιχείου")}</SubgroupTitle>
        </summary>
        <div className="field-group">
          <p className="field-desc">{ui(COMPONENT_DEFAULTS_NOTE)}</p>
          {SITE_KINDS.map((kind) => (
            <AnimationControl
              key={kind}
              title={ui(KIND_TEXTS[kind].title)}
              buttonLabel={ui(KIND_TEXTS[kind].open)}
              description={ui(KIND_TEXTS[kind].reaches)}
              owner="component"
              kind={kind}
              value={components?.[kind]}
              onChange={(next) => onChange(withKindAnimation(value, kind, next as ComponentAnimation | null))}
            />
          ))}
          <p className="field-desc">{ui(COMPONENT_DEFAULTS_LEFT_OUT)}</p>
        </div>
      </details>
    </AnimationSiteContext.Provider>
  );
}

/**
 * «Κίνηση» (DRK1112): the site's motion level (`theme.motion.level`), as a list of choices that each say in plain words
 * what it does. «Όπως πριν» removes the key, so a site that never chose keeps exactly the motion it has; each choice is
 * a normal theme edit (live preview, undo, saved with the draft) through `withMotionLevel`. The preview frame follows
 * the choice at once (`data-motion`). One section can opt out on its own from the outline («Χωρίς κίνηση»).
 */
export function MotionEditor({ value, onChange }: { value: Theme; onChange: (next: Theme) => void }) {
  const level = resolveMotionLevel(value) ?? AS_BEFORE;
  const id = useId();
  return (
    <div className="field-group">
      <SubgroupTitle id={`${id}-title`}>
        {ui("Κίνηση")}
      </SubgroupTitle>
      <p id={`${id}-note`} className="field-desc">
        {ui(MOTION_NOTE)}
      </p>
      <div role="radiogroup" aria-labelledby={`${id}-title`} aria-describedby={`${id}-note`} className="field">
        {CHOICES.map((choice) => (
          <label key={choice.value || "as-before"} className="field-toggle">
            <input
              type="radio"
              name={id}
              value={choice.value}
              checked={choice.value === level}
              onChange={() => onChange(withMotionLevel(value, choice.value === AS_BEFORE ? null : choice.value))}
            />
            <span>
              {ui(choice.label)}
              <span className="field-desc" style={{ display: "block" }}>
                {ui(choice.explanation)}
              </span>
            </span>
          </label>
        ))}
      </div>
      <NumberSliderField
        attribute={{ name: "data-motion-field", value: "enterExtra" }}
        label={ui("Επιπλέον χρόνος εισόδου")}
        unit="ms"
        sliderName={`${ui("Κίνηση")}: ${ui("Επιπλέον χρόνος εισόδου")}`}
        hint={ui(ENTER_EXTRA_NOTE)}
        range={ENTER_EXTRA_RANGE}
        step={ENTER_EXTRA_STEP}
        shown={resolveEnterExtra(value)}
        headExtra={() => null}
        onSet={(milliseconds) => onChange(withEnterExtra(value, milliseconds))}
      />
      <p className="field-desc">{ui(MOTION_SECTION_NOTE)}</p>
      <ComponentDefaultsEditor value={value} onChange={onChange} />
    </div>
  );
}
