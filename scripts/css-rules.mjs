/**
 * A built stylesheet as an ordered list of rules (RS-UPG-GUARD, FR-002): the part of the pinned-pages check that tells a new
 * look's added rules from a changed present look. Plain node on purpose (no TypeScript imports, no dependency, no CSS
 * library), like `compare-out.mjs`.
 *
 * Each rule says where it stands (`context`: the group at-rules and the enclosing style rules, outermost first), what it
 * selects (`selector`: the prelude, whitespace collapsed) and what it sets (`declarations`, as written). Group at-rules
 * (`@media`, `@supports`, `@layer NAME {}`, `@container`, `@scope`, `@starting-style`, `@document`) are opened and their rules
 * listed with the at-rule in `context`; opaque at-rules (`@keyframes`, `@font-face`, `@property`, …) are one rule whose single
 * declaration is the block's inner text; a statement at-rule (`@layer a, b;`, `@import …;`) is one rule without declarations.
 * Inside a style rule a nested block (`&:hover {}`, `@media (hover: hover) {}`) is a rule of its own, the style rule being part
 * of its `context`; a style rule with no direct declaration is not listed.
 *
 * Never throws: a missing `}` closes every open block at the end of the text, a stray `}` is skipped.
 */

/**
 * @typedef {{ context: string[]; selector: string; declarations: string[]; kind: "style" | "at-statement" | "at-opaque" }} CssRule
 */

/** At-rules whose block is kept as one text: its inside is not a list of rules or declarations a check could compare apart. */
const OPAQUE_AT_RULES = new Set(["@keyframes", "@-webkit-keyframes", "@font-face", "@property", "@page", "@counter-style", "@font-feature-values"]);

/** A custom property's value may hold braces (`--x:{a:b}`): they are part of the value, not structure. */
const CUSTOM_PROPERTY_HEAD = /^\s*--[^\s:;{}]*\s*:/;

/**
 * The end of the text that stands for itself at `index` (a backslash and its next character, a quoted string, a `url(…)`),
 * where braces, semicolons, colons and comment marks are not structure; -1 when `index` starts none.
 * @param {string} text @param {number} index @returns {number}
 */
function verbatimEnd(text, index) {
  const char = text[index];
  if (char === "\\") return Math.min(index + 2, text.length);
  if (char === '"' || char === "'") {
    let cursor = index + 1;
    while (cursor < text.length && text[cursor] !== char) cursor += text[cursor] === "\\" ? 2 : 1;
    return Math.min(cursor + 1, text.length);
  }
  const startsUrl = text.slice(index, index + 4).toLowerCase() === "url(" && !/[\w-]/.test(text[index - 1] ?? "");
  if (!startsUrl) return -1;
  let cursor = index + 4;
  while (cursor < text.length && text[cursor] !== ")") {
    const end = verbatimEnd(text, cursor);
    cursor = end >= 0 ? end : cursor + 1;
  }
  return Math.min(cursor + 1, text.length);
}

/** @param {string} text @returns {string} the text without its comments (a comment mark inside a string or a url stays) */
function stripComments(text) {
  let result = "";
  let cursor = 0;
  while (cursor < text.length) {
    const end = verbatimEnd(text, cursor);
    if (end >= 0) {
      result += text.slice(cursor, end);
      cursor = end;
    } else if (text[cursor] === "/" && text[cursor + 1] === "*") {
      const close = text.indexOf("*/", cursor + 2);
      cursor = close < 0 ? text.length : close + 2;
    } else {
      result += text[cursor];
      cursor += 1;
    }
  }
  return result;
}

/** @param {string} text @returns {string} every run of whitespace outside strings and urls as one space, trimmed */
function collapseWhitespace(text) {
  let result = "";
  let cursor = 0;
  while (cursor < text.length) {
    const end = verbatimEnd(text, cursor);
    if (end >= 0) {
      result += text.slice(cursor, end);
      cursor = end;
    } else if (/\s/.test(text[cursor])) {
      result += " ";
      while (cursor < text.length && /\s/.test(text[cursor])) cursor += 1;
    } else {
      result += text[cursor];
      cursor += 1;
    }
  }
  return result.trim();
}

/**
 * @param {string} text the stylesheet
 * @returns {CssRule[]} its rules in source order
 */
export function parseCssRules(text) {
  const source = stripComments(String(text));
  /** @type {CssRule[]} */
  const rules = [];
  let position = 0;

  /** Moves past the matching `}` of a block whose `{` was read; returns the block's inner text. */
  function readBlock() {
    const start = position;
    let depth = 1;
    while (position < source.length) {
      const end = verbatimEnd(source, position);
      if (end >= 0) {
        position = end;
        continue;
      }
      if (source[position] === "{") depth += 1;
      if (source[position] === "}") {
        depth -= 1;
        if (depth === 0) break;
      }
      position += 1;
    }
    const inner = source.slice(start, position);
    position = Math.min(position + 1, source.length);
    return inner;
  }

  /** Reads up to the next top-level `;`, `{` or `}` (all three consumed); the terminator is "" at the end of the text. */
  function readItem() {
    const start = position;
    let nesting = 0;
    let head = "";
    while (position < source.length) {
      const end = verbatimEnd(source, position);
      if (end >= 0) {
        position = end;
        continue;
      }
      const char = source[position];
      if (char === "(" || char === "[") nesting += 1;
      if ((char === ")" || char === "]") && nesting > 0) nesting -= 1;
      if (nesting === 0 && (char === ";" || char === "}")) {
        head = source.slice(start, position);
        position += 1;
        return { head, terminator: char };
      }
      if (nesting === 0 && char === "{") {
        const before = source.slice(start, position);
        if (!CUSTOM_PROPERTY_HEAD.test(before)) {
          position += 1;
          return { head: before, terminator: "{" };
        }
        position += 1;
        readBlock();
        continue;
      }
      position += 1;
    }
    return { head: source.slice(start), terminator: "" };
  }

  /**
   * The body of a style rule (or of a nested block): its direct declarations make one rule, nested blocks are rules after it.
   * @param {string} selector @param {string[]} context
   */
  function readStyleBody(selector, context) {
    /** @type {CssRule} */
    const rule = { context, selector, declarations: [], kind: "style" };
    const slot = rules.length;
    rules.push(rule);
    const owner = [...context, selector];
    for (;;) {
      const { head, terminator } = readItem();
      if (terminator === "{") {
        const prelude = collapseWhitespace(head);
        if (isOpaque(prelude)) rules.push(opaqueRule(prelude, owner));
        else readStyleBody(prelude, owner);
        continue;
      }
      const declaration = head.trim();
      if (declaration) rule.declarations.push(declaration);
      if (terminator !== ";") break;
    }
    if (rule.declarations.length === 0) rules.splice(slot, 1);
  }

  /** @param {string} prelude */
  function isOpaque(prelude) {
    return OPAQUE_AT_RULES.has((/^@[\w-]+/.exec(prelude)?.[0] ?? "").toLowerCase());
  }

  /** The block just opened as one rule. @param {string} prelude @param {string[]} context @returns {CssRule} */
  function opaqueRule(prelude, context) {
    return { context, selector: prelude, declarations: [collapseWhitespace(readBlock())], kind: "at-opaque" };
  }

  /**
   * Rules side by side (the top level, or the inside of a group at-rule), up to the `}` that closes the group.
   * @param {string[]} context @param {boolean} topLevel
   */
  function readGroup(context, topLevel) {
    for (;;) {
      const { head, terminator } = readItem();
      const prelude = collapseWhitespace(head);
      if (terminator === "{") {
        if (!prelude.startsWith("@")) readStyleBody(prelude, context);
        else if (isOpaque(prelude)) rules.push(opaqueRule(prelude, context));
        else readGroup([...context, prelude], false);
      } else if (terminator === ";" && prelude.startsWith("@")) {
        rules.push({ context, selector: prelude, declarations: [], kind: "at-statement" });
      } else if (terminator === "" || (terminator === "}" && !topLevel)) {
        return;
      }
    }
  }

  readGroup([], true);
  return rules;
}
