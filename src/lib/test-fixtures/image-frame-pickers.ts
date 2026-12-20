/**
 * The image pickers that do not offer the frame choice, by editor label path, each with its reason (IMAGE-FRAME-DESIGN
 * §2.1, §12). `field-specs.test.ts` pins that every picker either has `frame` or is listed here, so a new picker must answer.
 */
export const EXCLUDED_PICKERS: Record<string, string> = {
  "sections.doctor-hero.background": "a background behind the text, not a picture: a contained photo would leave bands under the veil",
  "sections.video-list.videos.poster": "the poster sits in the video player's own 16:9 box, and the video plays in the same box",
  "sections.logo-strip.items.logo": "partner logos are already drawn without a frame",
  "sections.parts.list.items.image": "a list's own rows follow the list's image part, which has the choice (one setting for every row)",
  "sections.parts.video.poster": "the poster is drawn by the browser inside the video player",
  "page.seo.ogImage": "a share image is not drawn on a page; each app crops it",
  "identity.logo": "the site logo is already drawn without a frame",
  "sections.concerns.photo": "the side column's one photo fills a fixed rounded frame, the layout's own shape",
  "sections.steps.photo": "the numbered look's one photo fills a fixed rounded frame, the layout's own shape",
  "sections.cta-band.photo": "the photo band's picture fills the whole rounded band, the layout's own shape",
  "sections.services.photo": "the ticked list's one picture fills a fixed rounded frame, the layout's own shape",
  "sections.steps.items.image": "a photo card's picture fills the whole card, the layout's own shape",
  "sections.faq.items.image": "a tinted question's small picture fills a fixed rounded frame, the layout's own shape",
  "sections.expertise.portrait": "the portrait look's one photo fills a fixed rounded frame, the layout's own shape",
  "sections.contact-details.photo": "the contact opening's one photo fills a fixed rounded frame beside the panel",
};
