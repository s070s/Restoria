/**
 * What an image field holds, in the words of its buttons (UXF2-B4-G, B4-19): an icon field says «εικονίδιο», the logo
 * «λογότυπο», the share image «εικόνα», every other picture field «φωτογραφία» (the round-1 wording, kept). Pure, so
 * `npm test` pins it; `MediaPathField` reads it and so does the problem line under the field (`media-path-check.ts`).
 */
import { ui } from "@/lib/ui-text";

export type MediaNoun = "photo" | "icon" | "logo" | "image";

/** The part of a field's path after the last dot: what the field is called in the document. */
function lastSegment(path: string): string {
  return path.slice(path.lastIndexOf(".") + 1);
}

export function mediaNounFor(path: string): MediaNoun {
  const key = lastSegment(path).toLowerCase();
  // `icon`, `appleIcon`, `favicon` and a section's `defaultIcon` all hold an icon.
  if (key.endsWith("icon")) return "icon";
  if (key === "logo") return "logo";
  if (key === "ogimage" || key === "shareimage") return "image";
  return "photo";
}

interface MediaWords {
  /** The picker's button while the field holds a file. */
  change: string;
  /** The picker's button while the field is empty. */
  choose: string;
  /** The button that empties the field. */
  remove: string;
  /** The spoken name of the remove button: it says which field. */
  removeNamed: (target: string) => string;
  /** The spoken name of the picker's button. */
  chooseNamed: (target: string) => string;
  /** The spoken name of the picker's button while the field holds a file: starts with the visible «Αλλαγή …». */
  changeNamed: (target: string) => string;
}

// One literal `ui()` call per text, so the editor-labels lint finds every English entry.
function photoWords(): MediaWords {
  return {
    change: ui("Αλλαγή φωτογραφίας…"),
    choose: ui("Επιλογή φωτογραφίας…"),
    remove: ui("Αφαίρεση φωτογραφίας"),
    removeNamed: (target) => ui("Αφαίρεση φωτογραφίας: {name}", { name: target }),
    chooseNamed: (target) => ui("Επιλογή φωτογραφίας: {name}", { name: target }),
    changeNamed: (target) => ui("Αλλαγή φωτογραφίας: {name}", { name: target }),
  };
}

function iconWords(): MediaWords {
  return {
    change: ui("Αλλαγή εικονιδίου…"),
    choose: ui("Επιλογή εικονιδίου…"),
    remove: ui("Αφαίρεση εικονιδίου"),
    removeNamed: (target) => ui("Αφαίρεση εικονιδίου: {name}", { name: target }),
    chooseNamed: (target) => ui("Επιλογή εικονιδίου: {name}", { name: target }),
    changeNamed: (target) => ui("Αλλαγή εικονιδίου: {name}", { name: target }),
  };
}

function logoWords(): MediaWords {
  return {
    change: ui("Αλλαγή λογοτύπου…"),
    choose: ui("Επιλογή λογοτύπου…"),
    remove: ui("Αφαίρεση λογοτύπου"),
    removeNamed: (target) => ui("Αφαίρεση λογοτύπου: {name}", { name: target }),
    chooseNamed: (target) => ui("Επιλογή λογοτύπου: {name}", { name: target }),
    changeNamed: (target) => ui("Αλλαγή λογοτύπου: {name}", { name: target }),
  };
}

function imageWords(): MediaWords {
  return {
    change: ui("Αλλαγή εικόνας…"),
    choose: ui("Επιλογή εικόνας…"),
    remove: ui("Αφαίρεση εικόνας"),
    removeNamed: (target) => ui("Αφαίρεση εικόνας: {name}", { name: target }),
    chooseNamed: (target) => ui("Επιλογή εικόνας: {name}", { name: target }),
    changeNamed: (target) => ui("Αλλαγή εικόνας: {name}", { name: target }),
  };
}

export function mediaWords(noun: MediaNoun): MediaWords {
  if (noun === "icon") return iconWords();
  if (noun === "logo") return logoWords();
  if (noun === "image") return imageWords();
  return photoWords();
}
