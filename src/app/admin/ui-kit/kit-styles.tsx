import { UI_KIT_STYLE_HREF, UI_KIT_STYLES } from "./styles";

/** The kit's stylesheet tag; any number of them on a page are kept as one copy (same `href`). */
export function KitStyles() {
  return (
    <style href={UI_KIT_STYLE_HREF} precedence="default">
      {UI_KIT_STYLES}
    </style>
  );
}
