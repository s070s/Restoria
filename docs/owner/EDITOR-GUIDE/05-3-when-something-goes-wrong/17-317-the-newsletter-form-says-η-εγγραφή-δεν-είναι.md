# 3.17 The newsletter form says «Η εγγραφή δεν είναι διαθέσιμη αυτή τη στιγμή»

A visitor who signs up sees this when the site's Brevo set-up is not finished: the list or the confirmation template
is missing, or the site has no Brevo key yet. Nothing was sent, and the typed address stays in the field.

1. Fill in the site's Brevo details and its key (see 2.15).
2. Sign up once with a test address of your own.

Other answers of the form: «Η εγγραφή δεν ολοκληρώθηκε. Δοκιμάστε ξανά σε λίγο.» means Brevo itself refused or did
not answer: check in Brevo that the key is still active and that the list and the template still exist. «Πολλές
προσπάθειες — δοκιμάστε ξανά σε λίγα λεπτά.» means too many sign-ups came from one connection in a short time; it
clears by itself. «Ο έλεγχος ασφαλείας δεν ολοκληρώθηκε. Δοκιμάστε ξανά.» means the Turnstile check did not pass. The
answers appear in a line under the form (not in a pop-up), so on a phone they never cover the field.
