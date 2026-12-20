/**
 * Back/Forward must land on the place the visitor left. Next 16 does not stop the root's smooth scroll during Back or
 * Forward, and the browser's restore glide is cut short when the page draws, so the page ended near the top
 * (AUD-04-c-001). On a `popstate` the script sets `scroll-behavior: auto` on `<html>` for a second, then gives it
 * back. Next writes a state object for its own entries; a fragment jump's entry has a `null` state, so in-page jumps
 * keep gliding.
 */
export const BACK_SCROLL_AUTO_MS = 1000;

/** The script's source, one line; it never throws. */
export const BACK_SCROLL_SCRIPT =
  `try{var timer=0;addEventListener("popstate",function(event){if(event.state===null)return;var html=document.documentElement;html.style.scrollBehavior="auto";clearTimeout(timer);timer=setTimeout(function(){html.style.scrollBehavior=""},${BACK_SCROLL_AUTO_MS})},true)}catch(error){}`;
