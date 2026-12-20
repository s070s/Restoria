/** The header's live height: the navbar writes it on `<html>` (`useHeaderHeightVariable`); `globals.css` and the focus rules (`section-look.ts`) read it. A module of its own so the navbar does not pull in the look's stylesheet code. */
export const SITE_HEADER_HEIGHT_VARIABLE = "--site-header-height";
