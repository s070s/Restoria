/**
 * The Google map iframe the `map-embed` section and the contact details' split layout both put behind their
 * click-to-load `ConsentEmbed` card (plan 17 §3, plan 34 D4), and that `LazyIframe` mounts on demand when the card
 * is switched off, so its attributes have one source: `title`,
 * `loading="lazy"`, Google's own `referrerPolicy`, and no `sandbox` (a wrong token set can break the keyless
 * embed). A plain function, not a component: each section keeps `ConsentEmbed` and this iframe in its own element
 * tree, which the map tests read without rendering.
 */
export function mapIframe({ src, title, heightClass }: { src: string; title: string; heightClass: string }) {
  return <iframe src={src} title={title} className={`${heightClass} w-full`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />;
}
