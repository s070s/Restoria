/* eslint-disable @next/next/no-img-element -- the frozen old markup drew plain pictures. */
import { useId, type ReactNode } from "react";
import { mapConsentFrame, useConsentLabels, videoConsentFrame, type ConsentLabels } from "@/components/shared/consent-frames";
import { Reveal } from "@/components/shared/reveal";
import { RichText } from "@/components/shared/rich-text";
import { Link } from "@/i18n/navigation";
import { freeformEffectClasses, galleryPicture } from "@/lib/freeform-values";
import { childHeading, type HeadingTag } from "@/lib/heading-level";
import { freeformElementCss } from "@/lib/layout-breakpoints";
import { isSitePath, localizedHref } from "@/lib/localized-href";
import { popupHref } from "@/lib/popup-ids";
import { paragraphsKeepingPlain } from "@/lib/rich-text";
import { isMediaFilePath, isVideoEmbedUrl, safeEmbedSrc, safeHref } from "@/lib/safe-urls";
import { videoEmbedSrc } from "@/lib/video-embed";
import type { FreeformElement } from "@/lib/schema";
import { isRecord } from "@/lib/is-record";
import type { MediaDimensionsFn, MediaUrlFn } from "@/lib/parts/parts-data";

/*
 * The FROZEN old markup of the `freeform` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws it from its preset, and `parts-equivalence.test.ts` keeps comparing it with this copy of what
 * `FreeformSection` drew before (every element kind, device placement, effect and pop-up link). Its class strings are
 * literal on purpose (not the recipes), so a changed recipe shows up as a difference. Test code only; never change it.
 */

/**
 * Lazy, off-main-thread decoding, and the picture's own size when known so its box is reserved before it arrives
 * (audit E-11). `height: auto` from the stylesheet keeps the drawn size exactly what it was.
 */
function imageLoadingAttributes(path: unknown, mediaDimensions: MediaDimensionsFn | undefined) {
  const size = mediaDimensions?.(path) ?? null;
  return { loading: "lazy", decoding: "async", width: size?.width, height: size?.height } as const;
}

/**
 * The production renderer for a "freeform" section/block (plan 15 task 9,
 * plan 14 §4a.2/task 10's original schema comment) — the one section type
 * assembled from the 9 composable elements (SPEC.md §3.2) rather than fixed
 * named props. Every other section type in this registry stays exactly as
 * it was; this is purely additive, never a redesign of `hero`/`services`/
 * `credentials`/etc.
 *
 * `props.elements` has no fixed shape in `schema.ts` (every section's
 * `props` is `Record<string, unknown>` — see `InlineSection`), so this reads
 * it defensively, the same convention `/admin`'s own `animations-behaviors.
 * tsx` and `preview/PreviewApp.tsx` already use for the identical data.
 *
 * DOM-order rule (schema.ts's `ElementLayout` docblock, `plans/00-index.md`
 * §11 item 5): `elements.map` below is the *only* place order is decided,
 * and it always walks the array in its own order — every breakpoint's
 * visual position comes from `freeformElementCss`'s CSS only (`order`/
 * `grid-column`/`grid-row`), which can never reorder markup. Ignores the
 * `as` heading-level prop, the same as `map-embed`/`presence-links`/
 * `cal-booking` already do: a freeform composition has no fixed title
 * field to promote to `<h1>`, so it renders no heading of its own — see
 * this registry's other zero-heading sections for the established
 * precedent (`npm run audit-headings` only flags a *skipped* level, not a
 * section that contributes none).
 */
export function FreeformOracle({
  props,
  mediaUrl,
  mediaDimensions,
  as = "h2",
}: {
  props: Record<string, unknown>;
  mediaUrl: MediaUrlFn;
  /** Optional: without it the images still load lazily, only without a reserved size. */
  mediaDimensions?: MediaDimensionsFn;
  /** The level a heading of this section would have ("h1" first on its page): a text's «Υπότιτλος» goes one under. */
  as?: "h1" | "h2";
}) {
  // The click-to-load cards' wording, read once here (`useConsentLabels`, shared with «Σύνθεση»).
  const consent = useConsentLabels();
  // The per-section prefix of the cells' `data-el` (ENGINE2-02): the one thing the old markup did not have.
  const scope = `freeform${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const elements = Array.isArray(props.elements) ? props.elements.map(normalizeElement) : [];
  if (elements.length === 0) return null;

  return (
    <section className="freeform-section mx-auto grid max-w-6xl grid-cols-12 gap-6 px-4 section-y md:px-6">
      <style>{elements.map((el) => freeformElementCss(`${scope}-${el.id}`, el.layout)).join("\n")}</style>
      {elements.map((el) => {
        const view = (
          <FreeformElementView element={el} consent={consent} mediaUrl={mediaUrl} mediaDimensions={mediaDimensions} subheadingAs={childHeading(as)} />
        );
        const className = freeformEffectClasses(el.layout.animations);
        // «Εμφάνιση κατά την κύλιση»: the site's one scroll animation, `Reveal` (audit 38 FREE-2). Its small client
        // code is loaded only on a page with such an element; every other cell stays plain server markup.
        if (el.layout.animations.scroll === "fade-in") {
          return (
            <Reveal key={el.id} dataEl={`${scope}-${el.id}`} className={className}>
              {view}
            </Reveal>
          );
        }
        return (
          <div key={el.id} data-el={`${scope}-${el.id}`} className={className}>
            {view}
          </div>
        );
      })}
    </section>
  );
}

const NULL_LAYOUT_OVERRIDE = { x: null, y: null, w: null, h: null, order: null, hidden: false } as const;

/** Defensive `unknown` -> `FreeformElement`-shaped read, mirroring
 * `animations-behaviors.tsx`'s own `normalizeElement` (not imported from
 * there — that module is `/admin`-only and pulls in editor-only deps this
 * production component must never bundle). */
function normalizeElement(raw: unknown): FreeformElement {
  const r = isRecord(raw) ? raw : {};
  const layout = isRecord(r.layout) ? r.layout : {};
  const breakpoint = (key: "desktop" | "tablet" | "mobile") => {
    const o = isRecord(layout[key]) ? layout[key] : null;
    if (!o) return null;
    return {
      x: typeof o.x === "number" ? o.x : null,
      y: typeof o.y === "number" ? o.y : null,
      w: typeof o.w === "number" ? o.w : null,
      h: typeof o.h === "number" ? o.h : null,
      order: typeof o.order === "number" ? o.order : null,
      hidden: o.hidden === true,
    };
  };
  const animations = isRecord(layout.animations) ? layout.animations : {};
  return {
    id: typeof r.id === "string" && r.id ? r.id : "el",
    type: typeof r.type === "string" ? (r.type as FreeformElement["type"]) : "text",
    props: isRecord(r.props) ? r.props : {},
    layout: {
      desktop: breakpoint("desktop") ?? NULL_LAYOUT_OVERRIDE,
      tablet: breakpoint("tablet") ?? NULL_LAYOUT_OVERRIDE,
      mobile: breakpoint("mobile") ?? NULL_LAYOUT_OVERRIDE,
      animations: {
        hover: animations.hover === "lift" || animations.hover === "glow" ? animations.hover : "none",
        entrance: animations.entrance === "fade" || animations.entrance === "slide-up" ? animations.entrance : "none",
        scroll: animations.scroll === "fade-in" ? "fade-in" : "none",
      },
    },
    modalBlockId: typeof r.modalBlockId === "string" ? r.modalBlockId : null,
  };
}

/**
 * A button's or link's anchor. A site path goes through the locale-aware `Link`, so `/contact` opens the page in
 * the reader's language (`/el/contact`, `/en/contact`) and a typed `/el/contact` is not prefixed twice
 * (`localizedHref`, audit 38 BUILD-02); an http(s), mailto, tel or `#…` link stays a plain anchor, as before.
 */
function ElementLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  if (!isSitePath(href)) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={localizedHref(href)} className={className}>
      {children}
    </Link>
  );
}

function FreeformElementView({
  element,
  consent,
  mediaUrl,
  mediaDimensions,
  subheadingAs,
}: {
  element: FreeformElement;
  consent: ConsentLabels;
  mediaUrl: MediaUrlFn;
  mediaDimensions?: MediaDimensionsFn;
  subheadingAs: HeadingTag;
}) {
  const { type, props, modalBlockId } = element;
  // Operator-typed, so gated (`safe-urls.ts`): a site path, `#anchor`, http(s), mailto or tel — a
  // `javascript:` or `data:` link draws no button/link at all, like a missing one.
  const href = modalBlockId ? popupHref(modalBlockId) : safeHref(props.href);

  switch (type) {
    case "text":
      return (
        // One level under the section's own (h3 by default), like every other section's text.
        <RichText
          paragraphs={paragraphsKeepingPlain(typeof props.text === "string" ? props.text : "")}
          paragraphClassName="leading-relaxed"
          listClassName="leading-relaxed"
          subheadingAs={subheadingAs}
        />
      );
    case "image": {
      const src = mediaUrl(props.src);
      if (!src) return null;
      const alt = typeof props.alt === "string" ? props.alt : "";
      return <img src={src} alt={alt} {...imageLoadingAttributes(props.src, mediaDimensions)} className="w-full rounded-lg object-cover" />;
    }
    case "button":
      return href ? (
        <ElementLink href={href} className="site-button inline-block rounded-full bg-gold px-6 py-2 font-medium text-background">
          {typeof props.label === "string" ? props.label : ""}
        </ElementLink>
      ) : null;
    case "link":
      return href ? (
        <ElementLink href={href} className="underline underline-offset-4">
          {typeof props.label === "string" ? props.label : ""}
        </ElementLink>
      ) : null;
    case "divider":
      return <hr className="border-border" />;
    case "spacer":
      return <div style={{ height: typeof props.height === "number" ? props.height : 32 }} />;
    case "gallery": {
      // A plain path (stored before the pictures had descriptions) or `{src, alt}` (audit 38 FREE-6).
      const pictures = Array.isArray(props.images) ? props.images.map(galleryPicture).filter((picture) => picture !== null) : [];
      if (pictures.length === 0) return null;
      return (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          {pictures.map((picture, i) => {
            const src = mediaUrl(picture.src);
            if (!src) return null;
            return <img key={i} src={src} alt={picture.alt} {...imageLoadingAttributes(picture.src, mediaDimensions)} className="aspect-square w-full rounded-md object-cover" />;
          })}
        </div>
      );
    }
    case "video": {
      const url = typeof props.url === "string" ? props.url : "";
      if (!url) return null;
      if (isVideoEmbedUrl(url)) {
        // A YouTube/Vimeo URL is framed only when the whole URL passes the embed gate (https, no
        // credentials or port). One that does not draws nothing — and never a `<video>` on it. A page address becomes
        // its player address (audit ENGINE2-01, `videoEmbedSrc`).
        const embed = videoEmbedSrc(url);
        if (!embed) return null;
        return videoConsentFrame({ src: embed, consent });
      }
      // Anything else is an uploaded file: its `content/media/…` path, mapped to a same-origin URL. A value that is
      // no such path (`https://other.site/x.mp4`, `javascript:…`, `clip.mp4`) draws nothing (audit 38 FREE-7).
      if (!isMediaFilePath(url)) return null;
      const src = mediaUrl(url);
      return src ? <video controls src={src} className="w-full rounded-lg" /> : null;
    }
    case "map": {
      // The one hardcoded iframe exception (SPEC.md §3.2.3/§9.2): an
      // operator-pasted Google Maps *Share -> Embed a map* URL, not a
      // generic embed-code field — see plan 15 §3.2's own note. Still gated
      // (`safeEmbedSrc`): only an allow-listed https embed URL draws a map.
      const embedUrl = safeEmbedSrc(props.embedUrl);
      if (!embedUrl) return null;
      return mapConsentFrame({ src: embedUrl, consent });
    }
    default:
      return null;
  }
}
