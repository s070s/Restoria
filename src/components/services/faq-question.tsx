import { AccordionItem } from "@/components/shared/accordion-item";
import { RichText } from "@/components/shared/rich-text";
import type { FaqEntry } from "@/lib/faq";
import type { HeadingTag } from "@/lib/heading-level";
import { FAQ_ANSWER_PARAGRAPH_CLASS, FAQ_ANSWER_SUBHEADING_CLASS } from "@/lib/parts/recipes";

/* Its own file, so a service page does not load the part renderer the FAQ section draws with. */

/** One question of a service page (`ServiceDetail`), under its «Συχνές ερωτήσεις» `<h2>`: a native `<details>`, so
 * it opens without JavaScript and every answer is in the page's HTML, drawn like the FAQ section's questions.
 * `subheadingAs` is the level of a sub-heading inside an answer: one under the heading the questions sit under. */
export function FaqQuestion({ entry, subheadingAs = "h3", easy }: { entry: FaqEntry; subheadingAs?: HeadingTag; easy?: { show: string; hide: string } }) {
  return (
    <AccordionItem summary={entry.q} {...(easy ? { easy } : {})}>
      <RichText paragraphs={entry.paragraphs} paragraphClassName={FAQ_ANSWER_PARAGRAPH_CLASS} subheadingClassName={FAQ_ANSWER_SUBHEADING_CLASS} subheadingAs={subheadingAs} />
    </AccordionItem>
  );
}
