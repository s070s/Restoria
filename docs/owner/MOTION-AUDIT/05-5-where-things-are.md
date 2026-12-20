# 5. Where things are

- Editor: Style («Στυλ») → Motion («Κίνηση»). Sections («Ενότητες») → ⋮⋮ → No motion («Χωρίς κίνηση») is in the menu of each section.
- Data: `theme.motion.level` (`off`, `calm`, `lively`) and, per section, `motion: "off"` (see `docs/developer/CONTENT-SCHEMA/`).
- Code: `src/lib/motion.ts` (levels and values), `src/app/globals.css` (the movement, at the end of the file), `src/components/shared/reveal.tsx` (the scroll entrance).
- Tests: `src/lib/motion.test.ts`, `src/lib/reveal.test.ts`, `src/lib/motion-css.test.ts`, and the editor run's step `scripts/e2e-steps/drk1112-motion.mjs`.
