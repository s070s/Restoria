import type { SVGProps } from "react";
import type { MessengerKey } from "@/lib/messengers";
import type { BookingKey, SocialKey } from "@/lib/socials";

/* Brand icons (lucide dropped brand marks, so these are inline). */

/* Every glyph shares one outline wrapper: 24x24, stroke 2, round caps and
   joins, decorative (aria-hidden). */
function Outline({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

function InstagramIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </Outline>
  );
}

function FacebookIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </Outline>
  );
}

function TikTokIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
    </Outline>
  );
}

function LinkedinIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </Outline>
  );
}

/* YouTube, X, Threads and Pinterest: Tabler Icons outline "brand-youtube",
   "brand-x", "brand-threads" and "brand-pinterest" (MIT, (c) Pawel Kuna,
   https://tabler.io/icons). The path data is copied unchanged from the upstream
   SVG files. */
function YoutubeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M2 8a4 4 0 0 1 4 -4h12a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-12a4 4 0 0 1 -4 -4v-8" />
      <path d="M10 9l5 3l-5 3l0 -6" />
    </Outline>
  );
}

export function XIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M4 4l11.733 16h4.267l-11.733 -16l-4.267 0" />
      <path d="M4 20l6.768 -6.768m2.46 -2.46l6.772 -6.772" />
    </Outline>
  );
}

function ThreadsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M19 7.5c-1.333 -3 -3.667 -4.5 -7 -4.5c-5 0 -8 2.5 -8 9s3.5 9 8 9s7 -3 7 -5s-1 -5 -7 -5c-2.5 0 -3 1.25 -3 2.5c0 1.5 1 2.5 2.5 2.5c2.5 0 3.5 -1.5 3.5 -5s-2 -4 -3 -4s-1.833 .333 -2.5 1" />
    </Outline>
  );
}

function PinterestIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M8 20l4 -9" />
      <path d="M10.7 14c.437 1.263 1.43 2 2.55 2c2.071 0 3.75 -1.554 3.75 -4a5 5 0 1 0 -9.7 1.7" />
      <path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0" />
    </Outline>
  );
}

/* WhatsApp glyph: Tabler Icons "brand-whatsapp" (outline, MIT, (c) Pawel Kuna). */
function WhatsappIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9" />
      <path d="M9 10a.5 .5 0 0 0 1 0v-1a.5 .5 0 0 0 -1 0v1a5 5 0 0 0 5 5h1a.5 .5 0 0 0 0 -1h-1a.5 .5 0 0 0 0 1" />
    </Outline>
  );
}

/* Viber glyph: Hugeicons "viber" (MIT, https://hugeicons.com). Tabler has no brand-viber. Drawn at
   stroke 1.5 upstream; Outline raises it to 2 to match the rest of the set. If the handset and arcs
   look like a smudge on a real 24 px render, pass strokeWidth={1.75} on <Outline> before {...props}:
   nothing else changes. */
function ViberIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M21 10.5c0 6.5-3 8-9 8q-.515 0-1-.015l-2.896 2.91a.353.353 0 0 1-.604-.248v-3.121c-3-.834-4.5-2.93-4.5-7.526c0-6.5 3-8 9-8s9 1.5 9 8" />
      <path d="M12.729 13.664c.725.396 1.379.65 1.802.793a.84.84 0 0 0 .863-.215l.606-.606l-1.633-1.089a.46.46 0 0 0-.58.058zm0 0a9.8 9.8 0 0 1-2.243-1.65a9.8 9.8 0 0 1-1.65-2.242m0 0a12 12 0 0 1-.793-1.803a.84.84 0 0 1 .215-.863l.606-.606l1.089 1.633a.46.46 0 0 1-.058.58zm-.297-2.299l.65 1.298m5.838 5.19l-1.298-.65M17 10a4 4 0 0 0-4-4m1 4a1 1 0 0 0-1-1" />
    </Outline>
  );
}

/* DoctorAnytime has no brand glyph in any icon set, so its circle says "book an appointment": Tabler
   Icons "calendar-plus" (outline, MIT, (c) Pawel Kuna). */
export function DoctorAnytimeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M12.5 21h-6.5a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v5" />
      <path d="M16 3v4" />
      <path d="M8 3v4" />
      <path d="M4 11h16" />
      <path d="M16 19h6" />
      <path d="M19 16v6" />
    </Outline>
  );
}

/* Google has no brand glyph in the outline sets used here, so this is a plain "G" in the same outline: an open ring
   (an arc from the upper right, counter-clockwise, to the right edge) and the short bar of the letter. It stands for
   the platform on the reviews' «all reviews on Google» card; it is no logo. */
export function GoogleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Outline {...props}>
      <path d="M18.13 6.86A8 8 0 1 0 20 12h-8" />
    </Outline>
  );
}

/** One glyph per social platform in `SOCIAL_PLATFORMS`; `Record` makes a platform without a glyph a compile error. */
export const SOCIAL_ICONS: Record<SocialKey, typeof InstagramIcon> = {
  linkedin: LinkedinIcon,
  instagram: InstagramIcon,
  facebook: FacebookIcon,
  tiktok: TikTokIcon,
  youtube: YoutubeIcon,
  x: XIcon,
  threads: ThreadsIcon,
  pinterest: PinterestIcon,
};

/** The chat apps of `contact.mobile` (src/lib/messengers.ts); `Record` makes a missing glyph a compile error. */
export const MESSENGER_ICONS: Record<MessengerKey, typeof InstagramIcon> = {
  whatsapp: WhatsappIcon,
  viber: ViberIcon,
};

/** The booking profile the footer row leads with (`presence.doctoranytime`). */
export const BOOKING_ICONS: Record<BookingKey, typeof InstagramIcon> = {
  doctoranytime: DoctorAnytimeIcon,
};
