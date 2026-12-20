import type { FieldSpec, SpecMap } from "../field-spec";
import { headingFields, image, plain, richParagraph, paragraph, text, toneFields } from "./builders";

/**
 * Field specs of the media lists (plan 71): video-list, episode-list, audiobook. A row whose link is empty or
 * invalid is not drawn on the site and says so under its title (`rowCheck`). The insert defaults are only the
 * headings: the videos, episodes and links are the owner's, never invented. DRK1112 adds the «Αναπαραγωγή στη
 * σελίδα» switch to the podcast and the audiobook (their links play on the page, loaded only after a click) and
 * the `social-links` section.
 */

/** The switch of the podcast and the audiobook: their links play on the page instead of leading away. */
function playInPageField(description: string): FieldSpec {
  return { name: "playInPage", kind: "toggle", default: false, label: "Αναπαραγωγή στη σελίδα", description };
}

/** A web address typed by hand (`https://…`); stored as one plain string. */
function linkField(name: string, label: string, description: string): FieldSpec {
  return { name, kind: "text", localized: false, input: "url", label, description };
}

const EMPTY_TEXT = () => ({ el: "", en: "" });

/** The «πλατφόρμα + σύνδεσμος» rows of the podcast's `shows` and the audiobook's `links`. */
function platformFields(): FieldSpec[] {
  return [
    plain("label", "Πλατφόρμα", "Το όνομα στο κουμπί, π.χ. Spotify. Αν μείνει κενό, εμφανίζεται το όνομα του ιστότοπου του συνδέσμου."),
    linkField("href", "Σύνδεσμος", "Η διεύθυνση της σελίδας στην πλατφόρμα, π.χ. https://open.spotify.com/show/… . Ανοίγει σε νέα καρτέλα. Χωρίς σύνδεσμο το κουμπί δεν εμφανίζεται."),
  ];
}

export const MEDIA_LISTS_SPECS: SpecMap = {
  "video-list": {
    type: "video-list",
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Πολυμέσα» και «Βίντεο». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Βίντεο». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.",
        "Η σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
      ),
      {
        name: "videos",
        kind: "list",
        itemLabel: "βίντεο",
        label: "Βίντεο",
        description:
          "Τα βίντεο YouTube που εμφανίζονται, με τη σειρά τους. Ο επισκέπτης βλέπει πρώτα μια κάρτα· το YouTube φορτώνει μόνο όταν πατήσει αναπαραγωγή. Μια γραμμή χωρίς σύνδεσμο YouTube δεν εμφανίζεται· αν δεν υπάρχει καμία έγκυρη, δεν εμφανίζεται η ενότητα.",
        newItem: { url: "", title: EMPTY_TEXT(), description: EMPTY_TEXT(), poster: null },
        rowCheck: "youtube-link",
        imageText: {
          field: "title",
          warning: "Η κάρτα έχει εικόνα αλλά όχι τίτλο. Συμπληρώστε τον, γιατί αυτόν διαβάζουν οι αναγνώστες οθόνης για το βίντεο.",
        },
        fields: [
          {
            name: "url",
            kind: "text",
            localized: false,
            input: "url",
            // The button under the address fills the card image (`poster`) with the video's own still.
            youtubeThumb: { posterField: "poster" },
            label: "Σύνδεσμος YouTube",
            description:
              "Η διεύθυνση του βίντεο, όπως τη βλέπετε στο YouTube, π.χ. https://www.youtube.com/watch?v=… ή https://youtu.be/… . Δεκτοί και οι σύνδεσμοι shorts, live και embed.",
          },
          text("title", "Τίτλος βίντεο", "Ο τίτλος κάτω από την κάρτα. Τον διαβάζουν και οι αναγνώστες οθόνης στο κουμπί αναπαραγωγής."),
          paragraph("description", "Σύντομη περιγραφή", "Μία ή δύο προτάσεις κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται."),
          image(
            "poster",
            "Εικόνα κάρτας",
            "Προαιρετικά, μια δική σας εικόνα για την κάρτα, ή πατήστε «Εικόνα από το YouTube» κάτω από τον σύνδεσμο. Ο ιστότοπος δεν φορτώνει τίποτα από το YouTube πριν από το κλικ: η εικόνα του βίντεο αντιγράφεται στα Πολυμέσα. Αν λείπει, η κάρτα έχει απαλό φόντο με κουμπί αναπαραγωγής.",
          ),
        ],
      },
      text(
        "channelLabel",
        "Κουμπί καναλιού",
        "Το κείμενο του κουμπιού προς το κανάλι σας στο YouTube. Αν μείνει κενό, εμφανίζεται «Δείτε στο YouTube».",
      ),
      linkField(
        "channelHref",
        "Σύνδεσμος καναλιού",
        "Η διεύθυνση του καναλιού σας στο YouTube. Ανοίγει σε νέα καρτέλα. Αν μείνει κενή, το κουμπί δεν εμφανίζεται.",
      ),
      ...toneFields("plain"),
    ],
    defaults: {
      kicker: { el: "Πολυμέσα", en: "Media" },
      title: { el: "Βίντεο", en: "Videos" },
      videos: [],
    },
  },
  "episode-list": {
    type: "episode-list",
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Podcast» και «Επεισόδια». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Podcast». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.",
        "Η σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
      ),
      {
        name: "shows",
        kind: "list",
        itemLabel: "πλατφόρμα",
        label: "Πλατφόρμες",
        description: "Τα κουμπιά προς το podcast στις πλατφόρμες (Spotify, Apple Podcasts…), πάνω από τη λίστα. Μια γραμμή χωρίς σύνδεσμο δεν εμφανίζεται.",
        newItem: { label: "", href: "" },
        rowCheck: "row-link",
        fields: platformFields(),
      },
      {
        name: "episodes",
        kind: "list",
        itemLabel: "επεισόδιο",
        label: "Επεισόδια",
        description:
          "Τα επεισόδια του podcast, με τη σειρά που εμφανίζονται. Κάθε επεισόδιο έχει έναν σύνδεσμο «Ακούστε» που ανοίγει σε νέα καρτέλα. Ένα επεισόδιο χωρίς σύνδεσμο δεν εμφανίζεται· αν δεν υπάρχει κανένα, δεν εμφανίζεται η ενότητα.",
        newItem: { title: EMPTY_TEXT(), description: EMPTY_TEXT(), date: "", href: "" },
        rowCheck: "row-link",
        fields: [
          text("title", "Τίτλος επεισοδίου", "Ο τίτλος του επεισοδίου."),
          paragraph("description", "Σύντομη περιγραφή", "Μία ή δύο προτάσεις για το επεισόδιο. Αν μείνει κενή, δεν εμφανίζεται."),
          plain("date", "Ημερομηνία", "Προαιρετικά, με μορφή ΕΕΕΕ-ΜΜ ή ΕΕΕΕ-ΜΜ-ΗΗ, π.χ. 2026-03 ή 2026-03-14. Εμφανίζεται γραμμένη στη γλώσσα της σελίδας. Αν μείνει κενή ή δεν είναι έγκυρη, δεν εμφανίζεται."),
          linkField("href", "Σύνδεσμος επεισοδίου", "Η διεύθυνση του επεισοδίου στην πλατφόρμα. Ανοίγει σε νέα καρτέλα. Χωρίς σύνδεσμο το επεισόδιο δεν εμφανίζεται."),
        ],
      },
      playInPageField(
        "Όταν είναι ενεργό, ο σύνδεσμος κάθε επεισοδίου από Spotify, Apple Podcasts ή SoundCloud γίνεται κάρτα που παίζει μέσα στη σελίδα. Ο επισκέπτης πατά αναπαραγωγή και μόνο τότε φορτώνει η πλατφόρμα· πριν από το κλικ δεν γίνεται καμία επικοινωνία με τρίτους. Ένας σύνδεσμος από άλλον ιστότοπο εμφανίζεται ως απλός σύνδεσμος. Όταν είναι ανενεργό, κάθε επεισόδιο έχει το κουμπί «Ακούστε».",
      ),
      ...toneFields("plain"),
    ],
    defaults: {
      kicker: { el: "Podcast", en: "Podcast" },
      title: { el: "Επεισόδια", en: "Episodes" },
      shows: [],
      episodes: [],
    },
  },
  audiobook: {
    type: "audiobook",
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
        "Ο τίτλος του ηχητικού βιβλίου. Αν μείνει κενός, δεν εμφανίζεται.",
      ),
      richParagraph(
        "body",
        "Κείμενο",
        "Λίγα λόγια για το ηχητικό βιβλίο. Αφήστε μια κενή γραμμή για νέα παράγραφο. Αν μείνει κενό, δεν εμφανίζεται.",
      ),
      image("cover", "Εξώφυλλο", "Το εξώφυλλο του βιβλίου. Αν λείπει, το κείμενο εμφανίζεται μόνο του.", "photo"),
      text("coverAlt", "Περιγραφή εξωφύλλου", "Τι δείχνει το εξώφυλλο, για όσους δεν το βλέπουν. Αν μείνει κενή, η εικόνα θεωρείται διακοσμητική."),
      {
        name: "links",
        kind: "list",
        itemLabel: "σύνδεσμος",
        label: "Σύνδεσμοι",
        description: "Τα κουμπιά προς το βιβλίο, π.χ. σε βιβλιοπωλείο ή πλατφόρμα ήχου. Μια γραμμή χωρίς σύνδεσμο δεν εμφανίζεται.",
        newItem: { label: "", href: "" },
        rowCheck: "row-link",
        fields: platformFields(),
      },
      playInPageField(
        "Όταν είναι ενεργό, κάθε σύνδεσμος από Spotify, Apple Podcasts ή SoundCloud γίνεται κάρτα που παίζει μέσα στη σελίδα, αντί για κουμπί. Ο επισκέπτης πατά αναπαραγωγή και μόνο τότε φορτώνει η πλατφόρμα· πριν από το κλικ δεν γίνεται καμία επικοινωνία με τρίτους. Ένας σύνδεσμος από άλλον ιστότοπο (π.χ. βιβλιοπωλείο) εμφανίζεται ως απλός σύνδεσμος. Όταν είναι ανενεργό, οι σύνδεσμοι είναι κουμπιά.",
      ),
      ...toneFields("plain"),
    ],
    defaults: {
      title: { el: "Ηχητικό βιβλίο", en: "Audiobook" },
      links: [],
    },
  },
  "social-links": {
    type: "social-links",
    fields: [
      ...headingFields(
        "Η σύντομη φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο. Αν μείνουν κενά και ο υπέρτιτλος και ο τίτλος, εμφανίζονται «Κοινωνικά δίκτυα» και «Ακολουθήστε μας». Αν ο τίτλος μείνει κενός, αυτή γίνεται ο τίτλος.",
        "Ο μεγάλος τίτλος της ενότητας, π.χ. «Ακολουθήστε μας». Αν μείνει κενός, στη θέση του εμφανίζεται ο υπέρτιτλος.",
        "Η σύντομη πρόταση κάτω από τον τίτλο. Αν μείνει κενή, δεν εμφανίζεται.",
      ),
      {
        name: "links",
        kind: "list",
        itemLabel: "σύνδεσμος",
        label: "Άλλοι σύνδεσμοι",
        description:
          "Επιπλέον κάρτες, με τη σειρά που εμφανίζονται, μετά τα προφίλ του ιστότοπου (π.χ. μια συγκεκριμένη σελίδα ή ανάρτηση). Τα προφίλ που έχετε συμπληρώσει στις «Ρυθμίσεις ιστότοπου», στο «Διαδίκτυο», εμφανίζονται πάντα πρώτα. Μια γραμμή χωρίς έγκυρο σύνδεσμο δεν εμφανίζεται· αν δεν υπάρχει κανένα προφίλ ούτε σύνδεσμος, δεν εμφανίζεται η ενότητα.",
        newItem: { label: "", url: "" },
        rowCheck: "social-link",
        fields: [
          plain("label", "Όνομα", "Το όνομα στην κάρτα, π.χ. Facebook. Αν μείνει κενό, εμφανίζεται το όνομα του ιστότοπου του συνδέσμου."),
          linkField("url", "Σύνδεσμος", "Η διεύθυνση του προφίλ ή της ανάρτησης, π.χ. https://www.facebook.com/… . Ανοίγει σε νέα καρτέλα. Χωρίς έγκυρο σύνδεσμο η κάρτα δεν εμφανίζεται."),
        ],
      },
      ...toneFields("plain"),
    ],
    defaults: {
      title: { el: "Ακολουθήστε μας", en: "Follow us" },
      links: [],
    },
  },
};
