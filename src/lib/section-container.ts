/**
 * The centred, padded column a section's content sits in (plan 42 phase 5, item 4): 6xl wide, a 4 / 6 side padding.
 * `verticalClasses` go between the two side paddings, exactly where the sections wrote them (the vertical padding by
 * rhythm — `section-y`, `py-12`, `py-16` — and any other class that sat there), so the class text of every section
 * stays the same. They stay plain strings in the section so Tailwind still finds them.
 */
export function sectionContainer(verticalClasses = ""): string {
  const middle = verticalClasses === "" ? "" : ` ${verticalClasses}`;
  return `mx-auto max-w-6xl px-4${middle} md:px-6`;
}
