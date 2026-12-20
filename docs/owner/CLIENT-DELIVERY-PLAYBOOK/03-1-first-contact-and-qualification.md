# 1. First contact and qualification

Who: the Owner. A prospect is a local professional (a doctor today) with a weak or no web presence. Qualify on three
questions: is there a web footprint you can seed from (Google, social, platform profiles); does the doctor template fit;
and does a demo-first pitch (build it, then show it) or a discovery-first pitch (talk first, then build) suit him.

The editor's Clients («Πελάτες») screen is the pipeline ([`EDITOR-GUIDE.md` §2.16](../EDITOR-GUIDE/04-2-everyday-work/18-216-clients-πελάτες-prospects-samples-and-emails.md)):
a list with a status (Prospect («Υποψήφιος») … Client («Πελάτης»), then Handed over («Παραδόθηκε»)), tasks, a Site sample («Δείγμα ιστότοπου») (a draft site with
screenshots and an offline HTML file) and one-at-a-time emails. Never bulk emails (Greek law 3471/2006).

Optional: `restoria-ingest` lists the doctors of an area who have no website and writes a demo file for one of them (by default
the quick-start file: New client… («Νέος πελάτης…») → Choose file… («Επιλογή αρχείου…») makes the hidden demo site from it at once; `--legacy` writes the old intake JSON);
New site… («Νέος ιστότοπος…») → From a file… («Από αρχείο…») reads either file (the one file door), fills the sheet and, at «Δημιουργία», makes the Clients («Πελάτες») record with its phone and email and the demo
site (hidden from search engines, not published; [`EDITOR-GUIDE.md`](../EDITOR-GUIDE/04-2-everyday-work/18-216-clients-πελάτες-prospects-samples-and-emails.md#the-old-intake-form-no-longer-a-page)). It fetches no real listings before the lawyer's check
([A19](../HUMAN-AND-HANDOVER-STEPS/02-a-the-owners-setup-once-every-site-depends-on-it/19-a19-lawyer.md)) and the throwaway accounts. Its steps are in
`restoria-ingest\MANUAL.md`.

You should now see: the prospect in Clients («Πελάτες») with a status, and (demo-first) a Site sample («Δείγμα ιστότοπου»).
