import type { Content } from "@/lib/schema";

/**
 * «Παραλήπτης φόρμας» (`integrations.formDelivery.recipient`, RS-UX-FIX-06): where the contact form's messages go.
 * The field is optional and absent in older documents, so an emptied editor field removes the key instead of
 * storing an empty text (which the e-mail rule of the schema would refuse).
 */
export function withFormRecipient(content: Content, text: string): Content {
  const { recipient: _removed, ...rest } = content.integrations.formDelivery;
  const formDelivery = text === "" ? rest : { ...rest, recipient: text };
  return { ...content, integrations: { ...content.integrations, formDelivery } };
}

/**
 * The delivery switch (`integrations.formDelivery.enabled`) without touching «Παραλήπτης φόρμας», which lives in the
 * same object and sits right under the switch in the Φόρμες tab (UXF-34 review MAJ1).
 */
export function withFormDelivery(content: Content, enabled: boolean): Content {
  return { ...content, integrations: { ...content.integrations, formDelivery: { ...content.integrations.formDelivery, enabled } } };
}

/** What the delivery switch hands to `setContent`: the document with only `enabled` changed (UXF-34 re-review L-B). */
export function formDeliveryUpdater(enabled: boolean): (content: Content) => Content {
  return (content) => withFormDelivery(content, enabled);
}

/**
 * An address a publish can write into `wrangler.jsonc` as the form's destination. The value lands inside a JSON
 * string in the patched file, so anything that could not sit there as a plain address (whitespace, a quote, a
 * backslash, a second `@`) is refused. One rule for the publish (`withFormDestination`) and for the editor's status
 * line (`formDeliveryStatus`), so the line never says a form sends where the publish would refuse (UXF-34 review M1).
 */
export const PLAIN_ADDRESS_PATTERN = /^[^\s@"\\]+@[^\s@"\\]+\.[^\s@"\\]+$/;

export function isPlainFormAddress(text: string): boolean {
  return PLAIN_ADDRESS_PATTERN.test(text);
}
