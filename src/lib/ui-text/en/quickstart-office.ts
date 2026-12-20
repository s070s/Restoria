/**
 * English for the office formats of the quick-start file (RS-QUICKSTART-FILE, stream B): the sentences the zip
 * reader, the XML door, the photo checks and the Word, ODT, Excel, ODS, xls and PDF codecs give a person.
 * Greek text → English text; see `ui-text/index.ts`.
 */
export const EN = {
  // quickstart-xml-safe.ts
  "Το αρχείο αργεί πολύ να διαβαστεί και σταμάτησε.": "The file takes too long to read and was stopped.",
  "Το αρχείο έχει πολύ βαθιά εμφωλευμένα στοιχεία και δεν ανοίγει.": "The file has elements nested too deeply and is not opened.",
  "Το αρχείο δεν διαβάζεται με ασφάλεια. Ανοίξτε το στο Word ή στο Excel, αποθηκεύστε το ξανά ως .docx ή .xlsx και δοκιμάστε ξανά.":
    "The file cannot be read safely. Open it in Word or Excel, save it again as .docx or .xlsx and try again.",
  "Το αρχείο δεν είναι σωστό XML: {detail}": "The file is not valid XML: {detail}",

  // quickstart-zip.ts
  "Το αρχείο zip είναι κρυπτογραφημένο ή σε μορφή που δεν υποστηρίζεται.": "The zip file is encrypted or in a format that is not supported.",
  "Το αρχείο zip είναι κατεστραμμένο.": "The zip file is damaged.",
  "Το αρχείο zip αποσυμπιέζεται σε υπερβολικό μέγεθος και δεν ανοίγει.": "The zip file expands to an excessive size and is not opened.",
  "Το αρχείο zip έχει υπερβολικά πολλά αρχεία.": "The zip file has too many files.",
  "Το αρχείο zip περιέχει όνομα αρχείου που δεν είναι ασφαλές: {name}": "The zip file contains a file name that is not safe: {name}",
  "Λείπει το μέρος «{name}» του αρχείου.": "The part “{name}” of the file is missing.",

  // quickstart-images.ts
  "Η φωτογραφία {name} είναι πολύ μεγάλη.": "The photo {name} is too large.",
  "Το αρχείο {name} δεν είναι φωτογραφία JPEG, PNG ή WebP.": "The file {name} is not a JPEG, PNG or WebP photo.",
  "Η φωτογραφία {name} δεν διαβάζεται ή έχει υπερβολικά πολλά pixel.": "The photo {name} cannot be read or has too many pixels.",
  "Η φωτογραφία δεν διαβάζεται ή έχει υπερβολικά πολλά pixel.": "The photo cannot be read or has too many pixels.",
  "Η φωτογραφία δεν διαβάζεται.": "The photo cannot be read.",

  // quickstart-ooxml.ts, quickstart-odf.ts
  "Το αρχείο περιέχει μακροεντολές και δεν ανοίγει.": "The file contains macros and is not opened.",
  "Το αρχείο περιέχει υπερβολικά πολύ κείμενο και δεν διαβάζεται.": "The file contains far too much text and is not read.",
  "Το αρχείο δείχνει σε εξωτερική διεύθυνση· δεν ανοίχτηκε.": "The file points to an outside address; it was not opened.",
  "Το αρχείο δεν είναι έγγραφο της μορφής {format}.": "The file is not a {format} document.",
  "Η γραμμή «{label}» αναγνωρίστηκε από την ετικέτα της, όχι από το κλειδί.": "The row “{label}” was recognized by its label, not by its key.",
  "Μια εικόνα του αρχείου δεν αντιστοιχεί σε πεδίο φωτογραφίας ή δεν διαβάζεται.": "An image in the file does not belong to a photo field or cannot be read.",

  // quickstart-xlsx.ts, quickstart-xls.ts, quickstart-ods.ts
  "Το κελί περιέχει τύπο· χρησιμοποιήθηκε η τελευταία τιμή που υπολογίστηκε.": "The cell contains a formula; the last calculated value was used.",
  "Ένα κελί ημερομηνίας μετατράπηκε σε ημερομηνία (ΕΕΕΕ-ΜΜ-ΗΗ).": "A date cell was converted to a date (YYYY-MM-DD).",
  "Το αρχείο έχει περισσότερες από {limit} γραμμές.": "The file has more than {limit} rows.",
  "Το «{label}» έχει πάνω από {maximum} χαρακτήρες και δεν χωράει σε αρχείο .xls· διαλέξτε .xlsx ή .ods.": "“{label}” has more than {maximum} characters and does not fit in an .xls file; choose .xlsx or .ods.",
  "Το αρχείο έχει περισσότερες από {limit} στήλες.": "The file has more than {limit} columns.",
  "Το αρχείο xls είναι κατεστραμμένο ή δεν διαβάζεται.": "The xls file is damaged or cannot be read.",

  // quickstart-pdf.ts
  "Το PDF έχει κλειδωθεί ή τυπωθεί χωρίς πεδία. Συμπληρώστε το αρχικό αρχείο.": "The PDF is locked or was printed without fields. Fill in the original file.",
  "Το αρχείο PDF είναι κατεστραμμένο ή δεν διαβάζεται.": "The PDF file is damaged or cannot be read.",
  "Το PDF έχει περισσότερες από {limit} σελίδες.": "The PDF has more than {limit} pages.",
  "Το PDF έχει περισσότερα από {limit} πεδία.": "The PDF has more than {limit} fields.",
  "Το PDF περιέχει συμπιεσμένα δεδομένα που ξεπερνούν το όριο μεγέθους.": "The PDF contains compressed data that exceeds the size limit.",
  "Η εικόνα του πεδίου {name} δεν μπορεί να διαβαστεί· στείλτε τη φωτογραφία ως αρχείο.": "The image of the field {name} cannot be read; send the photo as a file.",
} satisfies Record<string, string>;
