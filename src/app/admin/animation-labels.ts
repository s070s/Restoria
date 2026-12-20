/**
 * The Greek names of the animation panel (RS-ANIM-05, design 10): the effects, the choices inside them, the easing curves, what the
 * panel says after a change and the warnings. English lives in `src/lib/ui-text/en/animation.ts`; every text is shown through
 * `ui()`. The labels and hints of the fields themselves are the schema's own (`editor-labels.el.ts`, read with `fieldMeta`).
 *
 * The label tables that name an effect's variant are keyed `effect:variant` (a colon), never by the bare variant word: a bare word
 * such as a utility name written in an editor file would add a rule to every client's stylesheet (DEVELOPER-GUIDE, Tailwind).
 */
import { LAYER_REFUSALS, type AnimationProblem } from "@/lib/animation/checks";
import type { Notice } from "@/lib/animation/edit";
import { DROP_KEYS, PICTURE_LAYER } from "@/lib/animation/merge";
import type { AnimationTone, GroupName } from "@/lib/animation/vocabulary";
import { ui } from "@/lib/ui-text";

/** The four tabs, named after the groups (design 10). */
export const GROUP_TITLES: Readonly<Record<GroupName, string>> = {
  enter: "Είσοδος",
  hover: "Ποντίκι και πληκτρολόγιο",
  play: "Προσοχή και πάτημα",
  follow: "Με την κύλιση",
};

/** Under each tab's effects: what the group is for. */
export const GROUP_HINTS: Readonly<Record<GroupName, string>> = {
  enter: "Πώς εμφανίζεται το στοιχείο: όταν φορτώνει η σελίδα ή όταν ο επισκέπτης φτάνει σε αυτό κυλώντας.",
  hover: "Πώς αντιδρά όταν περνά από πάνω το ποντίκι ή όταν το επιλέγει το πληκτρολόγιο.",
  play: "Μια σύντομη κίνηση που τραβά το βλέμμα: μόλις φορτώσει η σελίδα, όταν φτάνει ο επισκέπτης, με το ποντίκι ή με πάτημα.",
  follow: "Κίνηση που ακολουθεί την κύλιση της σελίδας, όπου το υποστηρίζει ο περιηγητής του επισκέπτη.",
};

/** The effects' names, by group. */
export const EFFECT_NAMES: Readonly<Record<GroupName, Readonly<Record<string, string>>>> = {
  enter: {
    none: "Καμία",
    fade: "Σταδιακή εμφάνιση",
    slide: "Ολίσθηση",
    zoomIn: "Μεγέθυνση",
    zoomOut: "Σμίκρυνση",
    flip: "Αναστροφή",
    rotateIn: "Είσοδος με περιστροφή",
    lightSpeed: "Αστραπιαία είσοδος",
    jackInTheBox: "Ελατήριο",
  },
  hover: {
    none: "Καμία",
    lift: "Ανύψωση",
    scaleUp: "Μεγάλωμα",
    scaleDown: "Μίκρεμα",
    rotateTo: "Περιστροφή",
    skewTo: "Λοξή κλίση",
    glow: "Λάμψη",
    fill: "Γέμισμα χρώματος",
    lineIn: "Υπογράμμιση",
    frameIn: "Περίγραμμα",
  },
  play: {
    none: "Καμία",
    pulse: "Παλμός",
    heartBeat: "Καρδιοχτύπι",
    bounce: "Αναπήδηση",
    shake: "Κούνημα",
    swing: "Αιώρηση",
    wobble: "Ταλάντευση",
    jello: "Ζελέ",
    rubberBand: "Λάστιχο",
    tada: "Τα-ντα",
    pop: "Ξεπετάγεται",
    bob: "Επίπλευση",
    flash: "Αναλαμπή",
  },
  follow: {
    none: "Καμία",
    fade: "Σβήνει-ανάβει με την κύλιση",
    parallax: "Παράλλαξη",
  },
};

/** The tone labels of design 8: calm effects carry none. */
export const TONE_LABELS: Readonly<Record<AnimationTone, string | null>> = {
  calm: null,
  playful: "Παιχνιδιάρικο",
  flashing: "Κίνδυνος αναλαμπής",
};

/** What a playful or flashing effect says under its group, for a doctor's site (FR-003, BR-002). */
export const TONE_WARNINGS: Readonly<Record<AnimationTone, string | null>> = {
  calm: null,
  playful: "Παιχνιδιάρικο εφέ: σε ιστότοπο ιατρού προτιμήστε ήρεμα εφέ. Ο έλεγχος πριν από τη δημοσίευση θα το επισημάνει κι αυτός.",
  flashing: "Κίνδυνος αναλαμπής: το εφέ αναβοσβήνει. Μπορεί να ενοχλήσει επισκέπτες με ευαισθησία στο φως· κρατήστε το σπάνιο και αργό.",
};

/** The straight and diagonal directions; for an entrance «up» means it rises into place. */
export const DIRECTION_NAMES: Readonly<Record<string, string>> = {
  up: "Προς τα πάνω",
  down: "Προς τα κάτω",
  left: "Προς τα αριστερά",
  right: "Προς τα δεξιά",
  upLeft: "Προς τα πάνω αριστερά",
  upRight: "Προς τα πάνω δεξιά",
  downLeft: "Προς τα κάτω αριστερά",
  downRight: "Προς τα κάτω δεξιά",
  none: "Χωρίς κατεύθυνση",
};

/** The choices of the small lists. Each list's own key, so the same word is not shared between two meanings. */
export const CHOICE_NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  trigger: {
    scroll: "Όταν φτάνει ο επισκέπτης",
    load: "Μόλις φορτώσει η σελίδα",
    hover: "Με το ποντίκι",
    click: "Με πάτημα",
  },
  replay: {
    once: "Μία φορά",
    everyTime: "Κάθε φορά που ξαναφαίνεται",
    mirror: "Και αντίστροφα όταν φεύγει",
  },
  anchor: {
    bottom: "Κάτω στην οθόνη",
    center: "Στη μέση της οθόνης",
  },
  tone: {
    accent: "Έμφαση",
    primary: "Κύριο χρώμα",
    foreground: "Χρώμα κειμένου",
  },
  target: {
    self: "Το ίδιο το στοιχείο",
    icon: "Το εικονίδιο μέσα του",
    image: "Η εικόνα μέσα του",
  },
};

/** The variants, keyed `effect:variant`; `effect:` (nothing after the colon) is the plain form. */
export const VARIANT_NAMES: Readonly<Record<string, string>> = {
  "rotateTo:": "Στροφή",
  "rotateTo:grow": "Στροφή με μεγέθυνση",
  "rotateTo:spin": "Πλήρης στροφή",
  "skewTo:": "Προς τα εμπρός",
  "skewTo:backward": "Προς τα πίσω",
  "fill:": "Σταδιακό χρώμα",
  "fill:sweepRight": "Σάρωση προς τα δεξιά",
  "fill:sweepLeft": "Σάρωση προς τα αριστερά",
  "fill:sweepUp": "Σάρωση προς τα πάνω",
  "fill:sweepDown": "Σάρωση προς τα κάτω",
  "fill:center": "Από το κέντρο",
  "fill:centerX": "Από το κέντρο, οριζόντια",
  "fill:centerY": "Από το κέντρο, κάθετα",
  "fill:round": "Κυκλικά",
  "lineIn:": "Κάτω, από αριστερά",
  "lineIn:underCenter": "Κάτω, από το κέντρο",
  "lineIn:underRight": "Κάτω, από δεξιά",
  "lineIn:overLeft": "Πάνω, από αριστερά",
  "lineIn:overCenter": "Πάνω, από το κέντρο",
  "lineIn:overRight": "Πάνω, από δεξιά",
  "frameIn:": "Σταδιακά",
  "frameIn:grow": "Απλώνεται προς τα έξω",
  "frameIn:shrink": "Μαζεύεται προς τα μέσα",
  "frameIn:inset": "Εσωτερικό πλαίσιο",
  "pulse:": "Μεγαλώνει",
  "pulse:shrink": "Μικραίνει",
  "pop:": "Προς τα έξω",
  "pop:in": "Προς τα μέσα",
  "shake:": "Οριζόντια",
  "shake:y": "Κάθετα",
  "shake:rotate": "Με περιστροφή",
  "wobble:": "Οριζόντια",
  "wobble:y": "Κάθετα",
};

/** The easing presets, in the order of design 3. */
export const EASING_NAMES: Readonly<Record<string, string>> = {
  linear: "Γραμμική",
  ease: "Ομαλή",
  easeIn: "Επιτάχυνση",
  easeOut: "Επιβράδυνση",
  easeInOut: "Επιτάχυνση-επιβράδυνση",
  easeOutCubic: "Απαλή επιβράδυνση",
  easeOutQuint: "Έντονη επιβράδυνση",
  easeOutExpo: "Πολύ έντονη επιβράδυνση",
  easeOutBack: "Με μικρή υπέρβαση",
  easeInOutBack: "Υπέρβαση και στις δύο άκρες",
  spring: "Ελατήριο",
  soft: "Του ιστότοπου",
};

/** The reasons a site group is not drawn on an element (`siteGroupsFor`): the pair of groups that fight, or a key of `merge.ts` (`DROP_KEYS`, the layer refusals). */
export const DROP_REASONS: Readonly<Record<string, string>> = {
  "enter-follow": "η εμφάνιση ήδη ξεθωριάζει το στοιχείο",
  "hover-follow": "η ανύψωση και η παράλλαξη κινούν και οι δύο το ίδιο πράγμα",
  "play-follow": "η αναλαμπή και το ξεθώριασμα με την κύλιση αλλάζουν και οι δύο τη διαφάνεια",
  [DROP_KEYS.noHost]: "η εικόνα ή το εικονίδιο δεν βρίσκεται μέσα σε κουμπί ή σε κουτί με σύνδεσμο, που θα την κινούσε",
  [DROP_KEYS.hostMoves]: "το κουμπί ή το κουτί γύρω της κινεί ήδη τις εικόνες και τα εικονίδια μέσα του",
  [DROP_KEYS.ownIcon]: "ένα εικονίδιο με δική του κίνηση δεν παίρνει τις κινήσεις του ιστότοπου",
  [DROP_KEYS.hostTrigger]: "η κίνηση με το ποντίκι και το εφέ προσοχής με το ποντίκι θα χρειάζονταν διαφορετικό σκανδαλισμό",
  [PICTURE_LAYER]: "μια εικόνα ή ένα εικονίδιο δεν μπορεί να σχεδιάσει στρώμα πάνω της",
  [LAYER_REFUSALS.clipsFocusRing]: "το στοιχείο θα έπρεπε να κόψει αυτό το γέμισμα, και θα έκοβε το περίγραμμα εστίασης ενός κουμπιού ή συνδέσμου μέσα του",
  [LAYER_REFUSALS.collides]: "το στοιχείο σχεδιάζει ήδη δικό του στρώμα ή είναι τοποθετημένο με θέση",
  [LAYER_REFUSALS.clipsOutside]: "το στοιχείο κόβει ό,τι βγαίνει έξω από αυτό",
};

/** The text of a name the paste dropped: a group, or `group.field`. */
function droppedName(name: string, fieldName: (group: GroupName, field: string) => string): string {
  const [group, field] = name.split(".");
  if (field === undefined) return ui(GROUP_TITLES[group as GroupName]);
  return `${ui(GROUP_TITLES[group as GroupName])} → ${fieldName(group as GroupName, field)}`;
}

/** What the panel says after a change (a polite status line). */
export function noticeText(notice: Notice, fieldName: (group: GroupName, field: string) => string = (_group, field) => field): string {
  const values = notice.values ?? {};
  switch (notice.id) {
    case "load-clamped":
      return ui("Η εμφάνιση γίνεται μόλις φορτώσει η σελίδα, γι' αυτό η καθυστέρηση και η διάρκεια μειώθηκαν ώστε να χωρούν μαζί σε {limit} χιλιοστά του δευτερολέπτου.", { limit: values.limit ?? 1500 });
    case "group-dropped":
      return ui("Αφαιρέθηκε η κίνηση «{group}»: δεν μπορεί να υπάρχει μαζί με την «{other}» στο ίδιο στοιχείο.", {
        group: ui(GROUP_TITLES[values.group as GroupName]),
        other: ui(GROUP_TITLES[values.other as GroupName]),
      });
    case "infinite-removed":
      return ui("Το «Συνεχώς» επιτρέπεται μόνο όταν η κίνηση ξεκινά με το ποντίκι, γι' αυτό αφαιρέθηκε.");
    case "still-limit":
      return ui("Η κίνηση πρέπει να παίζει τουλάχιστον σε μία συσκευή. Για να μην παίζει πουθενά, επιλέξτε «Καμία».");
    case "pasted-dropped":
      return ui("Επικολλήθηκε. Δεν ταιριάζουν εδώ και δεν επικολλήθηκαν: {names}.", {
        names: String(values.names ?? "")
          .split(",")
          .map((name) => droppedName(name, fieldName))
          .join(", "),
      });
  }
}

/** The warnings of `animationProblems`, in Greek; `values` carry the numbers the sentence names. */
export function problemText(problem: AnimationProblem, values: { loadLimit: number; flashMinimum: number; playLimit: number }): string {
  switch (problem.id) {
    case "items_owner":
      return ui("Το «Ένα-ένα» και το διάστημα ανήκουν σε ενότητα, κουτί ή λίστα: αυτό το στοιχείο δεν έχει περιεχόμενα να εμφανίσει ένα-ένα.");
    case "stagger_without_items":
      return ui("Το διάστημα δεν έχει αποτέλεσμα χωρίς το «Ένα-ένα».");
    case "items_load_no_stagger":
      return ui("Όταν η εμφάνιση γίνεται μόλις φορτώσει η σελίδα, τα περιεχόμενα εμφανίζονται όλα μαζί. Για ένα-ένα επιλέξτε «Όταν φτάνει ο επισκέπτης».");
    case "load_too_slow":
      return ui("Η εμφάνιση μόλις φορτώσει η σελίδα πρέπει να τελειώνει σε {limit} χιλιοστά του δευτερολέπτου, μαζί με την καθυστέρηση.", { limit: values.loadLimit });
    case "flash_too_fast":
      return ui("Ένας κύκλος αναλαμπής διαρκεί τουλάχιστον {min} χιλιοστά (το πολύ δύο αναλαμπές το δευτερόλεπτο)· ο ιστότοπος το διορθώνει μόνος του.", { min: values.flashMinimum });
    case "play_too_long":
      return ui("Μια κίνηση που ξεκινά μόνη της σταματά μέσα σε {max} χιλιοστά του δευτερολέπτου· ο ιστότοπος την κόβει.", { max: values.playLimit });
    case "groups_conflict":
      return ui("Αυτά τα δύο εφέ δεν μπορούν να υπάρχουν μαζί στο ίδιο στοιχείο: κινούν το ίδιο πράγμα.");
    case "not_drawn":
      return ui("Σε βίντεο YouTube ή Vimeo, σε χάρτη και σε λίστα που εμφανίζεται ως καρουζέλ, ακορντεόν, συλλογή ή καρτέλες, η κίνηση δεν εμφανίζεται.");
    case "free_image_zoom":
      return ui("Η εικόνα δεν έχει πλαίσιο· η μεγέθυνσή της ξεχειλίζει πάνω από τα διπλανά στοιχεία.");
    case "inside_off_section":
      return ui("Η ενότητα έχει «Χωρίς κίνηση»: οι κινήσεις μέσα της δεν παίζουν.");
    default:
      return problem.message;
  }
}
