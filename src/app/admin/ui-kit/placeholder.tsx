import { KitStyles } from "./kit-styles";

/** The shape of what is loading: a list's row, or a card of a grid. */
type PlaceholderShape = "row" | "card";

/**
 * Grey blocks in the place of a list or a card grid that is still loading, never of a button, a field, a menu or a
 * toast. They stay invisible for the first second, so a fast load never flashes them. They are hidden from a screen
 * reader: the caller says its own «Φόρτωση…».
 */
export function PlaceholderBlocks({ count, shape, item = "div" }: { count: number; shape: PlaceholderShape; item?: "div" | "li" }) {
  const Block = item;
  return (
    <>
      <KitStyles />
      {Array.from({ length: count }, (_, index) => (
        <Block key={index} className="kit-placeholder" data-shape={shape} aria-hidden="true">
          <span className="kit-placeholder-bar" />
          <span className="kit-placeholder-bar" />
        </Block>
      ))}
    </>
  );
}
