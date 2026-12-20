# HUMAN-AND-HANDOVER-STEPS — A18. Old loose ends

1. Optional machine translation for Site settings → Identity → Machine translation → Translate empty. Run LibreTranslate on this PC with the command below; without it you type the English texts by hand.

   `docker run -d -p 5000:5000 libretranslate/libretranslate --load-only el,en`

2. Then tell the editor where it is: put this line in the file `Restoria\.env` and restart the editor, so it reads the new setting.

   `LIBRETRANSLATE_URL=http://127.0.0.1:5000`

3. Find the doctors with no website. In the `restoria-ingest` folder, run the command below; it lists them with their ids.

   `npm run worker -- prospects`

4. Make a demo site for one of them. In the same folder, run the command below with the doctor's id and specialty; it writes the quick-start file that the editor loads from New client… («Νέος πελάτης…») → Choose file… («Επιλογή αρχείου…»). The site is hidden and not published.

   `npm run worker -- intake --id <n> --specialty <name>`

5. To write the old-file form instead, add the flag below to the same command; the editor loads it with «Από αρχείο…».

   `--legacy`
