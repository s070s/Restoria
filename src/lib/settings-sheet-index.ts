/**
 * Which card of «Ρυθμίσεις ιστότοπου» the index marks (UXF-14): the one at the top of the sheet's visible area.
 * Pure, so the rule is tested without a browser; the sheet feeds it the cards' measured tops.
 */

/** A card and where its top edge is, in the same pixels as the sheet's top line (viewport coordinates). */
interface CardTop<Id extends string = string> {
  id: Id;
  top: number;
}

/** A card whose top is this close to the line (a sub-pixel rounding of a scroll) counts as sitting on it. */
const ON_THE_LINE_PIXELS = 8;

/**
 * The card at the sheet's top line `sheetTop`: of the cards whose top has reached the line (or is within a few pixels of
 * it), the one nearest to it; a long open card thus stays marked while its body fills the view, and the card a jump
 * scrolled to wins over the one above it, whose tail may still show. With no card at the line yet, the first below it.
 * Null for no cards.
 */
export function activeCardAtTop<Id extends string>(cards: readonly CardTop<Id>[], sheetTop: number): Id | null {
  let reached: CardTop<Id> | null = null;
  let firstBelow: CardTop<Id> | null = null;
  for (const card of cards) {
    if (card.top <= sheetTop + ON_THE_LINE_PIXELS) {
      if (!reached || card.top > reached.top) reached = card;
    } else if (!firstBelow || card.top < firstBelow.top) {
      firstBelow = card;
    }
  }
  return (reached ?? firstBelow)?.id ?? null;
}
