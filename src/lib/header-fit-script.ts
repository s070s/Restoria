import { DRAWN_MIN_WIDTH_PX, OVERFLOW_TOLERANCE_PX, XL_QUERY } from "@/lib/header-fit";

/**
 * The centred header's name must never be drawn and then taken away (live test 2026-11-19: at 1900 px a reload first
 * painted the name beside the squeezed menu, a moment later the name vanished). The server HTML is always the full row
 * (shape A of `header-fit.ts`), and `navbar.tsx` can only measure it after hydration. So a tiny script, rendered right
 * after the header, runs while the page is parsed, before the first paint: it measures the row by the same rule as
 * `rowOverflowPx` and, when the name does not fit, adds a style that draws the name as screen-reader text, as shape B
 * does. The navbar removes that style in its layout effect before its own first check, so React decides in the same
 * pre-paint pass and nothing flickers either way.
 */

/** Marks the centred header's row and the name inside it (the classic header carries neither: its output is unchanged). */
export const HEADER_ROW_ATTRIBUTE = "data-header-row";
export const HEADER_NAME_ATTRIBUTE = "data-header-name";
/** Set by the navbar on the row, client-side only, once its own fit has run: the script's late re-measure then stands down. */
export const HEADER_FITTED_ATTRIBUTE = "data-header-fitted";
/** The `<style>` the script adds; the navbar removes it by this id. */
export const HEADER_FIT_STYLE_ID = "header-fit-style";

/** Tailwind's `sr-only`, under a selector that outranks `xl:not-sr-only` (two attribute selectors against one class). */
const NAME_AS_SCREEN_READER_TEXT_CSS =
  `[${HEADER_ROW_ATTRIBUTE}] [${HEADER_NAME_ATTRIBUTE}]{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border-width:0}`;

/**
 * The script's source, one line, no dependency on anything but the browser's `document`, `matchMedia` and
 * `getComputedStyle`. It never throws (a failed measure leaves the page as the server drew it). It measures while the
 * page is parsed and, when the web font is not loaded yet (the first measure used the fallback font), once more when
 * the fonts are ready, unless the navbar has marked its row as fitted by then (`HEADER_FITTED_ATTRIBUTE`).
 */
export const HEADER_FIT_SCRIPT =
  `try{var fit=function(){var row=document.querySelector("[${HEADER_ROW_ATTRIBUTE}]");` +
  `if(!row||row.hasAttribute("${HEADER_FITTED_ATTRIBUTE}")||!matchMedia("${XL_QUERY}").matches||document.getElementById("${HEADER_FIT_STYLE_ID}"))return;` +
  `var last=row.lastElementChild,brand=row.querySelector("a[href]");if(!last||!brand)return;` +
  `var contentRight=row.getBoundingClientRect().right-(parseFloat(getComputedStyle(row).paddingRight)||0),` +
  `overflow=Math.max(0,last.getBoundingClientRect().right-contentRight,brand.scrollWidth-brand.clientWidth),` +
  `boxes=Array.prototype.filter.call(row.children,function(child){return child.getBoundingClientRect().width>${DRAWN_MIN_WIDTH_PX}}).map(function(child){return child.getBoundingClientRect()});` +
  `for(var index=1;index<boxes.length;index++)overflow=Math.max(overflow,boxes[index-1].right-boxes[index].left);` +
  `if(overflow>${OVERFLOW_TOLERANCE_PX}){var style=document.createElement("style");style.id="${HEADER_FIT_STYLE_ID}";` +
  `style.textContent=${JSON.stringify(NAME_AS_SCREEN_READER_TEXT_CSS)};document.head.appendChild(style)}};` +
  `fit();if(document.fonts&&document.fonts.status!=="loaded")document.fonts.ready.then(function(){try{fit()}catch(error){}})}catch(error){}`;
