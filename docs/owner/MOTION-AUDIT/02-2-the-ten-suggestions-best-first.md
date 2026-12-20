# 2. The ten suggestions, best first

Doctors' visitors are often worried, often older, and some get dizzy from moving screens. So the rule is: movement must be short, small, happen once, and never stop a person from reading. The first seven are the **calm** set, and calm also has the photo fade and the page fade (9 and 10). **Lively** is the same set with bigger, slower values.

1. **Sections gently appear as you scroll.** Fade plus a 28 px rise, once, over 750 ms, slowing at the end. Cards in the same row come 90 ms apart (at most four).
   - Why: the page feels orderly and unhurried, and the eye is led down the page. Nothing moves twice.
   - Reduced motion: everything is shown at once.
2. **Cards and buttons lift under the mouse or the keyboard.** 4 px plus a deeper soft shadow over 220 ms. Only cards that open something lift; a card nobody can press stays still.
   - Why: it shows what can be pressed without any words, which helps older visitors and people using the keyboard.
   - Reduced motion: the shadow only, no lift.
3. **Smooth scrolling when a link jumps down the page.** Already there; it stays.
   - Why: visitors see where they went and do not feel lost.
   - Reduced motion: an instant jump.
4. **The phone menu fades and slides in a short way.** 200 ms in, 150 ms out (calm slides 16 px; the old one slid 40 px). Not changed by DRK1113.
   - Why: it is clear that the menu opened over the page, without a big sweep.
   - Reduced motion: it appears at once.
5. **A soft welcome at the top of the page.** The specialty and the buttons fade in once (700 ms, 18 px). The name and the photo never do, so the page does not look slower.
   - Why: a calm first impression that still shows the doctor's name instantly.
   - Reduced motion: none.
6. **Questions and service lists open smoothly.** 300 ms. Already there.
   - Why: calmer than a jump, and the reader keeps their place.
   - Reduced motion: instant.
7. **The menu bar gets a light shadow once you scroll.** Shadow only, over the first 48 px of scrolling. Needs no script on the page.
   - Why: it keeps the menu easy to find while you read. Browsers that cannot do it (Firefox today) simply show the bar as before.
   - Reduced motion: the shadow appears with no fade.
8. **Bigger, slower entrances** (48 px over 900 ms, cards 120 ms apart, a 6 px lift over 240 ms, a welcome of 28 px over 850 ms). **Lively.**
   - Livelier, but more movement, so not recommended for patients.
9. **Photos fade in as they scroll into view.** Calm and lively (the fade follows the scrolling).
   - A nice touch with little benefit. Photos that sit inside a frame (for example round or clipped cards) may just appear, because they are already "in view" of their frame.
10. **The page fades in when it opens.** Calm 250 ms, lively 320 ms.
    - Applies each time a page is drawn, on a first visit and on moving to another page.
