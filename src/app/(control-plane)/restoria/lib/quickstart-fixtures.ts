// ui-text-keep-file: the fixture's texts are the invented doctor's own words (test data), not editor interface text
/**
 * Test fixtures of the quickstart file (RS-QUICKSTART-FILE, plan Stream A): one invented doctor with every kind of
 * field filled, and the smallest valid file (name and specialty). Nothing here is a real person or practice. The five
 * photos are tiny images made once with sharp and kept as base64 (the fixtures are synchronous): two JPEG, two PNG and
 * a WebP, so every photo path (embedded JPEG/PNG, WebP in a zip) is exercised.
 */
import { QUICKSTART_KIND, TEMPLATE_VERSION, type FieldValue, type QuickstartBundle, type QuickstartPhoto } from "./quickstart-types";

const PHOTO_DATA = {
  "portrait.jpg": { mime: "image/jpeg", data: "/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAgABgDASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAABgAFA//EABoQAAMAAwEAAAAAAAAAAAAAAAADYQZlo+L/xAAVAQEBAAAAAAAAAAAAAAAAAAAEA//EACcRAAEBBgMJAAAAAAAAAAAAAAQAAQMFIqHREkFhFCEjMjNRUoHB/9oADAMBAAIRAxEAPwDTUmBxSYM1JgcUmEQ80eMvul7+LmpMI0FJhD0R2+lShSYG1Jh1VmGt7+Q4rMdb38kwwCN8tWXVYyCVwpe+bNNUqUmEYKsw1vfyQ7YCPGrLojsErDy1Zdf/2Q==" },
  "cover.jpg": { mime: "image/jpeg", data: "/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQACADASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAwQCBf/EAB0QAAICAQUAAAAAAAAAAAAAAAADAWECESIxQVH/xAAVAQEBAAAAAAAAAAAAAAAAAAAFBv/EAB4RAAIBAwUAAAAAAAAAAAAAAAABAwQFQQIREiHB/9oADAMBAAIRAxEAPwDnKTRYpNCKTRYpNDSD6aYNSaEynTZhz3PgmU6bMOe58NKTQBdLrx3hhfeX4ijo9eWf/9k=" },
  "logo.png": { mime: "image/png", data: "iVBORw0KGgoAAAANSUhEUgAAABQAAAAUCAIAAAAC64paAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAD3ElEQVQ4ywXBQae0XAAA4Nbt2rVr165du3bt2rVr165duzafXi5xuRmNJsNhNJQ4pChxSFHiMBomw2E03Fzi6uXtT3zPQ9Hef4z3h/U+OM/hvU/B+xK9g+QdZe+keGfVA5p30b2r4UWml1getL3U8XLXK3yvoujgDxN8sIHDBZ988CUEBzE4SsFJDs5KANTgogVXPYiMIDEDaAWpHeROULhB5QeIosEHAxwWfHLgiwcHARxFcJLAWQZAARcVXDUQ6SAxADRBaoHcBoUDKhcgH9QUHTpM+MmGX1x44MOjEJ7E8CyFQA4vSnhVw0gLEz2ERpiaYW6FhR1WTojcsPbDlqLjTyb+YuMDFx/5+CTEZzEGUnyR46sSR2qcaDHU49SIczMurLiyY+TEtRu3ftxRNPxi4IGFRw6eeHgWIBDhRYJXGUYKTFQINZjqMDdgYcLKgsiGtQNbF3Y+HCg6OzDZkc1OXHbmMyBkFzG7SlkkZ4mSQTVLtSzXs8LIKjNDVlbbWetknZsNfoYpujwy5Yktz1wJ+PIilFexjKQykUuolKla5lpZ6GVllMgsa6ts7bJzysEtsV/eKBqdGHRmEeDQhUdXAUUiSiQEZZQqKFdRoaFKR8hAtYlaC3U2GhyEXXTz0Z2imzPTALa5cM2VbyKhScQGSk0qN7nSFGpTaQ3Sm9poWrPprGawG+w0N7e5+82DonvA9Be2v3J9xPeJ0EOxT6U+l/tC6Su1R1pf631r9J3ZD1aP7f7m9He3f/j9k6LxhcFXFkccTngMBZyKOJdwIeNKwUjFtYZbHXcGHkyMLXyz8d3BDxc/fUwoerwyY8SOCTdCfkyFMRfHQhoreUTKWKtjq42dPg7GiM3xZo13e3w449MdiT++KHqKmClhJ8hNKT/lwlSIUyVNSJ5qZWrVqdOmQZ+wMd3M6W5ND3t6OhNxp5c/vSmaJAyBLEk5kvOkEEglEiSRWiatQjqVDBrBOrkZ5G6Sh0WeNiEOebnk7ZNvip4hM6fsnHNzwc+VMCNxrqW5ledOmQd1xtp80+e7MT/M+WnNxJ5fzvx2529//qHoJWWWnF0Kbqn4BQlLLS6ttHTyMigLVpebttz15WEsT3Mh1vKyl7ezfLvLj7+sFL3mzFqwa8WtiF9rYW3FtZPWQV6xst7U9a6tD319Gisx15e1vu3121l/3HX111+K3gpmq9gNcVvNb62wdeI2SBuWt5uy3dXtoW1PfSPG9jK3t7V929uPs63u9utvfyl6r5gdsXvN7S2/d8I+iDuW9pu835X9oe5PbSf6/jL2t7l/W/uPva/O/uvuf/393/+KJLEv5eH2LgAAAABJRU5ErkJggg==" },
  "gallery-2.png": { mime: "image/png", data: "iVBORw0KGgoAAAANSUhEUgAAABAAAAAYCAIAAAB8wupbAAAACXBIWXMAAAPoAAAD6AG1e1JrAAADxElEQVQ4ywXBsce8bgAA8Ka2tra2tra2lkRDLS0tLfHVlzcvcToux8MpSjykKPGQosTD6bgcx3G8vLy8fPn9CW1tbW1t/T4fYhLNWfyziH9X8WMTP3fRIcUDJR5p8cSIZ1YEnHjhxUAQQ0mMFRESk/xnlv8u8scqf26ys8sHUj5S8omWz4wMWPnCyQEvh4IcSzJU5ISY1L+z+rGon6vqbOphV4+keqLUM60CRr2wasCpIa/GggolNVHUjJi0j1n7XDRn1Q6bdty1E6mdKQ3Q2oXRAlYLOS3mNShoiaRlipYTk/45686iH1b9uOmnXT+TOqD0C60HjB6yeszpkNcTQc8kPVf0kpgMZzYOi3FcjdNmnHcDkMaFMgLaCBkjZg3IGQlvZIKRS0apGIiYzMNsHhfztJrnzQS7eSHNgDJD2owZE7JmwpkZb+aCWUomUsyKmKzjbJ0W67xaYLMuuxWQVkhZMW1BxkpYK+OsnLdKwUKSVSlWQ0z2abbPiw1W+7LZwW6HpB1TNqTthLEz1s45u+RtJNiVZDeK3RKTc54dsDiX1Qk2J9ydmHQg5SS0kzFOzjol5yDeqQSnkZxWcXpicsHsXhY3WN1wc+PdhaSbUG5GuznjlqyLOLfi3UZwW8ntFRcTk3eZvWDxwtWLNw/uXkJ6GeXltFcyHmK9ivMa3msFr5c8rHhXYgLBDMIFxCuAG0h2kJEgp0BJA8SAigUNB1oe9ALAErgq4EZMfjj78eLD1U82P9v9nPRLyke0XzF+w/ot5/e8jwX/Kvk3xb8TUxTPEVyiZI2yLcr3qCQjREUVHTVM1LJRz0WYj65CdJOiuxI9iAnCGSYLzFaYb7DcISJhRcGGhi0DexZiDl55eBPgXYIPBT6JKU3mNFvSfE3LLUV7WpFpQ6UtnfZMitn0yqU3Pr0L6UNKn0r6IqYim4t8Kcq1QFtR7UVDFi1V9HSBmeLKFjeuuPPFQyieUvFSijcxoXxG5YLQiqoNNTtqSdRTCNPoyqAbi+4cevDoKaCXhN4K+iKmupxrtNTVWjdb3e51T9aYqq90fWPqO1s/uPrJ1y+hfkv1l1J/E1OH5q5aumbt2q3r9w6T3ZXqbnR3Z7oH2z257sV3b6H7krpvpfshJlzNuFlwu+J+w3jHVxLfKHyn8YPBTxa/OPzm8ZeAvyX8o+BfYhqaeWiXoV8HvA3XfbiRw50aHvTwZIYXO7y54YsfvoXhRxp+leEfMY3tPPbLiNfxuo23fbyT44Man/T4YsY3O35x4zc//gjjrzT+U8b//gedfzWfh+Y8oQAAAABJRU5ErkJggg==" },
  "gallery-1.webp": { mime: "image/webp", data: "UklGRnoAAABXRUJQVlA4IG4AAAAQBACdASoYABAAPrUwqVC/oiSjGAPwFolqJwAP4cP/dgAE7uxbu3NWAAD90kS5IKsSlYvg9fH/wrX7Ad72K8LPxT//qLWHJ+f51qwazN/OtWDf6febt25MRQ4P3MEfkYTpVHdWtmyPPOdfgAAAAA==" },
} as const satisfies Record<string, { mime: QuickstartPhoto["mime"]; data: string }>;

function fixturePhotos(): Map<string, QuickstartPhoto> {
  return new Map(
    Object.entries(PHOTO_DATA).map(([name, photo]) => [name, { name, mime: photo.mime, bytes: new Uint8Array(Buffer.from(photo.data, "base64")) }]),
  );
}

const pair = (el: string, en: string): { el: string; en: string } => ({ el, en });

/** The values of the invented doctor, by instance key. */
function fullValues(): Map<string, FieldValue> {
  const values = new Map<string, FieldValue>();
  const set = (key: string, value: FieldValue) => values.set(key, value);

  set("doctor.name", pair("Δρ. Θεοδώρα Μαυρίδη", "Dr. Theodora Mavridi"));
  set("doctor.specialty", "Dermatology");
  set("doctor.title", pair("Επιμελήτρια Α΄ Δερματολογικής Κλινικής", "Senior Consultant, Dermatology Clinic"));
  set("doctor.registrationNo", pair("Α.Μ. 12345", "Reg. No. 12345"));
  set("doctor.association", pair("Ιατρικός Σύλλογος Θεσσαλονίκης", "Medical Association of Thessaloniki"));
  set("doctor.bio", pair("Η Θεοδώρα Μαυρίδη είναι δερματολόγος με εμπειρία δεκαπέντε ετών.\n\nΕξειδικεύεται στη δερματοσκόπηση και στις παθήσεις του δέρματος των παιδιών.", "Theodora Mavridi is a dermatologist with fifteen years of experience.\n\nShe specialises in dermoscopy and children's skin conditions."));
  set("doctor.portrait", "portrait.jpg");
  set("doctor.languages", "Ελληνικά\nΑγγλικά\nΓερμανικά");

  set("practice.name", pair("Δερματολογικό Ιατρείο Μαυρίδη", "Mavridi Dermatology Office"));
  set("practice.brandLine", pair("Φροντίδα του δέρματος με επιστημονική γνώση", "Skin care with scientific knowledge"));
  set("practice.wordmark", pair("Μαυρίδη", "Mavridi"));
  set("practice.blurb", pair("Δερματολογικό ιατρείο στο κέντρο της Θεσσαλονίκης.", "A dermatology office in the centre of Thessaloniki."));
  set("practice.logo", "logo.png");
  set("practice.heroPhoto", "cover.jpg");
  set("practice.heroBlur", "soft");
  set("practice.serviceNote", pair("- Εξυπηρέτηση κατόπιν ραντεβού", "- By appointment only"));

  set("contact.phone", "2310 555 012");
  set("contact.mobile", "6944 555 012");
  set("contact.whatsapp", "true");
  set("contact.viber", "false");
  set("contact.email", "info@iatreio-mavridi.gr");
  set("contact.street", pair("Τσιμισκή 120", "120 Tsimiski St"));
  set("contact.zip", "546 21");
  set("contact.area", pair("Κέντρο", "City centre"));
  set("contact.city", pair("Θεσσαλονίκη", "Thessaloniki"));
  set("contact.lat", "40.6321");
  set("contact.lng", "22.9428");

  set("hours.monday", "09:00-15:00");
  set("hours.tuesday", "09:00-14:00, 17:00-20:00");
  set("hours.wednesday", "09:00-15:00");
  set("hours.thursday", "09:00-14:00, 17:00-20:00");
  set("hours.friday", "09:00-14:00");
  set("hours.saturday", "10:00-13:00");
  set("hours.sunday", "closed");

  set("services.1.name", pair("Δερματολογική εξέταση", "Dermatological examination"));
  set("services.1.description", pair("Πλήρης εξέταση του δέρματος.", "A complete skin examination."));
  set("services.1.body", pair("Η εξέταση περιλαμβάνει δερματοσκόπηση.\nΔιαρκεί περίπου μισή ώρα.", "The examination includes dermoscopy.\nIt takes about half an hour."));
  set("services.1.duration", "45 λεπτά");
  set("services.1.group", pair("Γενική δερματολογία", "General dermatology"));
  set("services.1.photo", "gallery-2.png");
  set("services.1.imageAlt", pair("Εξέταση δέρματος", "A skin examination"));
  set("services.1.slug", "dermatologiki-eksetasi");
  set("services.1.seoTitle", pair("Δερματολογική εξέταση στη Θεσσαλονίκη", "Dermatological examination in Thessaloniki"));
  set("services.1.seoDescription", pair("Κλείστε ραντεβού για δερματολογική εξέταση.", "Book a dermatological examination."));
  set("services.1.reviewedAt", "2026-03-15");
  set("services.1.related", "aisthitiki-dermatologia");
  set("services.1.faq.1.question", pair("Χρειάζεται προετοιμασία;", "Do I need to prepare?"));
  set("services.1.faq.1.answer", pair("Όχι, ελάτε χωρίς καλλυντικά.", "No, come without make-up."));
  set("services.1.faq.2.question", pair("Πόσο κοστίζει;", "How much does it cost?"));
  set("services.1.faq.2.answer", pair("Ρωτήστε στο ιατρείο.", "Ask at the office."));
  set("services.1.sections.1.heading", pair("Τι περιλαμβάνει", "What it includes"));
  set("services.1.sections.1.body", pair("Ιστορικό, εξέταση και οδηγίες.", "History, examination and advice."));
  set("services.2.name", pair("Αισθητική δερματολογία", "Aesthetic dermatology"));
  set("services.2.description", pair("Θεραπείες για το δέρμα του προσώπου.", "Treatments for the skin of the face."));
  set("services.2.slug", "aisthitiki-dermatologia");
  set("services.2.related", "dermatologiki-eksetasi");
  set("services.3.name", pair("Δερματοσκόπηση σπίλων", "Mole mapping"));
  set("services.3.slug", "dermatoskopisi-spilon");

  set("about.education.1.years", "2001-2007");
  set("about.education.1.title", pair("Πτυχίο Ιατρικής", "Medical degree"));
  set("about.education.1.place", pair("Αριστοτέλειο Πανεπιστήμιο Θεσσαλονίκης", "Aristotle University of Thessaloniki"));
  set("about.education.2.years", "2008-2013");
  set("about.education.2.title", pair("Ειδικότητα Δερματολογίας", "Dermatology residency"));
  set("about.education.2.place", pair("Νοσοκομείο Παπαγεωργίου", "Papageorgiou Hospital"));
  set("about.experience.1.years", "2013-2020");
  set("about.experience.1.title", pair("Επιμελήτρια Β΄", "Consultant"));
  set("about.experience.1.place", pair("Νοσοκομείο Παπαγεωργίου", "Papageorgiou Hospital"));
  set("about.collaborations.1.years", "2018");
  set("about.collaborations.1.title", pair("Ερευνητικό πρόγραμμα", "Research programme"));
  set("about.collaborations.1.place", pair("Πανεπιστήμιο Αθηνών", "University of Athens"));
  set("about.memberships.1.years", "2010");
  set("about.memberships.1.title", pair("Ελληνική Δερματολογική Εταιρεία", "Hellenic Society of Dermatology"));
  set("about.memberships.1.place", pair("Αθήνα", "Athens"));
  set("about.publications.1.years", "2016");
  set("about.publications.1.title", pair("Μελέτη για την ψωρίαση", "A study of psoriasis"));
  set("about.publications.1.place", pair("Ελληνικό περιοδικό", "Greek journal"));
  set("about.credentials.1.title", pair("Πιστοποίηση δερματοσκόπησης", "Dermoscopy certificate"));
  set("about.credentials.1.institution", pair("Διεθνής Εταιρεία", "International Society"));
  set("about.credentials.1.year", "2015");
  set("about.expertise.1", pair("Δερματοσκόπηση", "Dermoscopy"));
  set("about.expertise.2", pair("Παιδική δερματολογία", "Paediatric dermatology"));
  set("about.insurance.1", "ΕΟΠΥΥ");
  set("about.insurance.2", "Interlife");

  set("faq.1.question", pair("Πώς κλείνω ραντεβού;", "How do I book?"));
  set("faq.1.answer", pair("Καλέστε στο ιατρείο ή κλείστε online.", "Call the office or book online."));
  set("faq.2.question", pair("Δέχεστε ΕΟΠΥΥ;", "Do you accept EOPYY?"));
  set("faq.2.answer", pair("Ναι.", "Yes."));

  set("reviews.publish", "true");
  set("reviews.average", "4.9");
  set("reviews.count", "128");
  set("reviews.asOf", "2026-02-01");
  set("reviews.source", "https://www.example.com/reviews");
  set("reviews.items.1.author", "Μαρία Κ.");
  set("reviews.items.1.text", "Άψογη εξυπηρέτηση και ουσιαστική συμβουλή.");
  set("reviews.items.1.stars", "5");
  set("reviews.items.1.date", "2026-01-10");

  set("media.videos.1.title", pair("Πώς προστατεύουμε το δέρμα το καλοκαίρι", "How to protect the skin in summer"));
  set("media.videos.1.url", "https://www.youtube.com/watch?v=abcdefghijk");
  set("media.podcast.1.title", pair("Συνέντευξη για την ακμή", "An interview about acne"));
  set("media.podcast.1.url", "https://www.example.com/podcast/1");
  set("media.podcast.1.date", "2025-11-20");
  set("media.audiobook.title", pair("Ο οδηγός του δέρματος", "The skin guide"));
  set("media.audiobook.url", "https://www.example.com/audiobook");
  set("media.audiobook.cover", "cover.jpg");
  set("media.audio.1.title", "Spotify");
  set("media.audio.1.url", "https://open.spotify.com/show/abcdefghijklmnop");
  set("media.audio.2.title", "SoundCloud");
  set("media.audio.2.url", "https://soundcloud.com/iatreio-mavridi/episode-1");

  set("gallery.1.photo", "gallery-1.webp");
  set("gallery.1.caption", pair("Η αίθουσα αναμονής", "The waiting room"));
  set("gallery.1.alt", pair("Αίθουσα αναμονής με καναπέ", "A waiting room with a sofa"));
  set("gallery.2.photo", "gallery-2.png");
  set("gallery.2.caption", pair("Το ιατρείο", "The consulting room"));

  for (const network of ["facebook", "instagram", "linkedin", "youtube", "tiktok", "x", "threads", "pinterest"]) set(`links.${network}`, `https://www.${network}.com/iatreio-mavridi`);
  set("links.doctoranytime", "https://www.doctoranytime.gr/d/mavridi");
  set("links.google", "https://g.page/iatreio-mavridi");
  set("links.googleMaps", "https://maps.google.com/?q=40.6321,22.9428");
  set("links.xrysosOdigos", "https://www.xo.gr/iatreio-mavridi");
  set("links.vrisko", "https://www.vrisko.gr/iatreio-mavridi");

  set("booking.calcomUser", "dr-mavridi");
  set("booking.calcomEvent", "consultation");
  set("booking.ctaLabel", pair("Κλείστε ραντεβού online", "Book online"));

  set("newsletter.enabled", "true");
  set("newsletter.title", pair("Ενημερωθείτε", "Stay informed"));
  set("newsletter.body", pair("Μία φορά τον μήνα, χρήσιμες συμβουλές.", "Useful tips once a month."));
  set("newsletter.consent", pair("Συμφωνώ να λαμβάνω το ενημερωτικό δελτίο.", "I agree to receive the newsletter."));
  set("newsletter.brevoListId", "12");

  set("forms.email", "forms@iatreio-mavridi.gr");

  set("seo.siteName", pair("Δερματολόγος Θεσσαλονίκη", "Dermatologist Thessaloniki"));
  for (const [page, el, en] of [["home", "Αρχική", "Home"], ["about", "Σχετικά", "About"], ["services", "Υπηρεσίες", "Services"], ["gallery", "Φωτογραφίες", "Photos"], ["media", "Πολυμέσα", "Media"], ["contact", "Επικοινωνία", "Contact"]]) {
    set(`seo.${page}.title`, pair(`${el} | Δρ. Μαυρίδη`, `${en} | Dr. Mavridi`));
    set(`seo.${page}.description`, pair(`${el}: δερματολόγος στη Θεσσαλονίκη.`, `${en}: dermatologist in Thessaloniki.`));
  }

  set("legal.legalName", pair("Μαυρίδη Θεοδώρα Ιατρική Μονοπρόσωπη ΙΚΕ", "Mavridi Theodora Medical Single-Member PC"));
  set("legal.vatNumber", "123456783");
  set("legal.doy", "ΔΟΥ Θεσσαλονίκης");
  set("legal.gemi", "123456789012");
  set("legal.registeredAddress", "Τσιμισκή 120, 546 21 Θεσσαλονίκη");
  set("legal.privacyEmail", "privacy@iatreio-mavridi.gr");
  set("legal.privacyText", pair("Σεβόμαστε τα προσωπικά σας δεδομένα.\n\nΔεν τα μοιραζόμαστε με τρίτους.", "We respect your personal data.\n\nWe do not share it with third parties."));
  set("legal.termsText", pair("Οι όροι χρήσης του ιστότοπου.", "The terms of use of the site."));
  set("legal.cookiesText", pair("Χρησιμοποιούμε μόνο τα απαραίτητα cookies.", "We only use necessary cookies."));
  set("legal.updated", "2026-01-05");

  set("announcement.message", pair("Το ιατρείο θα είναι κλειστό τον Αύγουστο.", "The office is closed in August."));
  set("announcement.linkLabel", pair("Περισσότερα", "More"));
  set("announcement.linkUrl", "https://www.example.com/august");
  set("announcement.tone", "info");
  set("announcement.until", "2026-12-31");

  // Emptied keys (present with nothing): a round trip keeps them as they are, they do not turn into absent keys or a value.
  set("about.credentials.2.title", pair("", ""));
  set("about.credentials.2.year", "");

  set("site.languages", "el-en");
  set("site.listName", "Ιατρείο Μαυρίδη (δείγμα)");
  set("site.folder", "dr-mavridi");

  set("handover.domain", "iatreio-mavridi.gr");
  set("handover.cloudflareAccountId", "0123456789abcdef0123456789abcdef");
  set("handover.accounts.cloudflare.login", "info@iatreio-mavridi.gr");
  set("handover.accounts.cloudflare.recovery", "κινητό ιατρού· χαρτί στο ιατρείο");
  set("handover.accounts.google.login", "info@iatreio-mavridi.gr");
  set("handover.accounts.registrar.login", "papaki.gr · info@iatreio-mavridi.gr");
  set("handover.accounts.google.recovery", "κινητό ιατρού");
  set("handover.accounts.brevo.login", "newsletter@iatreio-mavridi.gr");
  set("handover.accounts.brevo.recovery", "χαρτί στο ιατρείο");
  set("handover.accounts.registrar.recovery", "κινητό ιατρού· χαρτί στο ιατρείο");

  set("design.style", "gold");
  set("design.palette", "sea");
  set("design.fonts", "navy");
  set("design.home", "split");
  set("design.about", "photo-left");
  set("design.services", "icon-cards");
  set("design.contact", "cards");
  set("design.phoneMenu", "drawer");
  set("design.corners", "soft");
  set("design.buttons", "rounded");
  set("design.menuBar", "floating");
  set("design.motion", "lively");
  set("design.photoFrame", "plain");
  set("design.sectionBackground", "flow");
  set("design.sectionFocus", "fade");
  set("design.enterExtra", "500");
  set("design.seed", "42");
  return values;
}

/** The design choices of the full fixture, as the header holds them. */
const FULL_DESIGN = { style: "gold", palette: "sea", fonts: "navy", home: "split", about: "photo-left", services: "icon-cards", contact: "cards", phoneMenu: "drawer", corners: "soft", buttons: "rounded", menuBar: "floating", motion: "lively", photoFrame: "plain", sectionBackground: "flow", sectionFocus: "fade", enterExtra: "500", seed: 42 } as const;

/** The invented doctor «Δρ. Θεοδώρα Μαυρίδη» with every kind of field filled and five photos (a fresh copy each call). */
export function fullFixture(): QuickstartBundle {
  return {
    document: { header: { kind: QUICKSTART_KIND, templateVersion: TEMPLATE_VERSION, locales: ["el", "en"], labels: "el", design: { ...FULL_DESIGN } }, values: fullValues() },
    photos: fixturePhotos(),
  };
}

/** The smallest valid file: the doctor's name and specialty, nothing else. */
export function minimalFixture(): QuickstartBundle {
  const values = new Map<string, FieldValue>([
    ["doctor.name", pair("Δρ. Θεοδώρα Μαυρίδη", "")],
    ["doctor.specialty", "Dermatology"],
  ]);
  return { document: { header: { kind: QUICKSTART_KIND, templateVersion: TEMPLATE_VERSION, locales: ["el", "en"], labels: "el", design: {} }, values }, photos: new Map() };
}
