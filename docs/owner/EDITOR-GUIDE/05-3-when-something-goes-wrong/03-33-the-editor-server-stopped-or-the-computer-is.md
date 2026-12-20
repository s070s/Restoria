# 3.3 The editor server stopped, or the computer is offline

**What you see: The editor is not answering. Your changes are not saved yet. («Ο επεξεργαστής δεν απαντά — οι αλλαγές δεν αποθηκεύτηκαν ακόμη.»)** The server stopped (its
window was closed).

1. Do not close the browser tab.
2. Start the editor again (section 1).
3. Press Ctrl+S, or wait: the next save goes through by itself. The notice counts down to the next try («Νέα προσπάθεια σε … δευτ.») and has Try now («Δοκιμή τώρα»). No message asks you to type a command: where a technician is needed, it says so, and the command waits for the technician inside the closed fold For your technician («Για τον τεχνικό σας»), which starts with Ask your technician to run: («Ζητήστε από τον τεχνικό σας να τρέξει:»).
   If the tab was closed anyway, see Restore changes («Επαναφορά αλλαγών») in 3.1.

**The page waits on «Φόρτωση του ιστότοπου …» (after a few seconds: «Η φόρτωση αργεί περισσότερο από το συνηθισμένο.» with «Δοκιμή ξανά» and the link «Οι ιστότοποί μου») and then says: The editor took too long to answer. Try again; if it happens again, close the editor and open it again from the “Restoria” icon. («Ο επεξεργαστής άργησε πολύ να απαντήσει. Δοκιμάστε ξανά· αν επαναληφθεί, κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».»)** The
editor waited 20 seconds for the site to load. Press «Δοκιμή ξανά», or the link «Οι ιστότοποί μου» (My sites) to go back to the list; the same link is under the sentence when the editor answered with an error. A site the editor cannot read says: This site does not open in this version of Restoria. Its files are not lost. («Αυτός ο ιστότοπος δεν ανοίγει σε αυτή την έκδοση της Restoria. Τα αρχεία του δεν χάθηκαν.»); the technical detail for your technician is under the closed line «Για τον τεχνικό σας». If it fails again, close the editor's window,
start the editor again (section 1) and open the site again. The editor keeps a short log of everything that took a
second or more (`logs\editor-slow.log` in its data folder, `data\logs\` in the program folder); send that file to the
developer. The editor switches off text selection in its black window when it starts, so a click inside it no longer
stops anything. If that could not be switched off, the window says so in one line at the start; then a click that
starts a selection can freeze the editor until you press Esc in that window.

**No internet:** editing and saving work as usual, everything stays on this computer. Backups wait and are sent by
themselves when the connection returns. Publishing, Publish status… («Κατάσταση δημοσίευσης…») and the review counts need the internet.

**Two editor servers** on different ports for the same sites: one refuses with «Ο ιστότοπος αποθηκεύεται αυτή τη
στιγμή από άλλο παράθυρο του επεξεργαστή (άλλη θύρα).» Use one editor only. A second editor also stops at its start when the editor program must be rebuilt (the first start after an update) while another editor is running: close that other editor's window first, then start this one again.
