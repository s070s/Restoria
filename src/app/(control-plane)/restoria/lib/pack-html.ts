/**
 * The printable form of the handover pack (UXF-21, R-084): a small Markdown-to-HTML step for the pack's own text (headings,
 * paragraphs, lists, quotes, bold, italics, code, links) and the one print stylesheet (A4). Pure, no script: the page is
 * printed from a hidden frame (`components/print-html.ts`).
 *
 * ui-text-keep-file: the pack is a document for the Doctor, in Greek whichever language the editor shows.
 */

/** The print stylesheet. Sizes are in points so the paper decides, never the screen; the least is 11 pt. */
export const PACK_PRINT_CSS =
  "@page{size:A4;margin:16mm}" +
  "body{margin:0 auto;max-width:180mm;font-family:Georgia,'Times New Roman',serif;font-size:12pt;line-height:1.5;color:#000;background:#fff}" +
  "h1{font-size:20pt;margin:0 0 8pt}h2{font-size:15pt;margin:16pt 0 6pt;break-after:avoid}h3{font-size:13pt;margin:12pt 0 4pt;break-after:avoid}" +
  "p,li{orphans:3;widows:3}p{margin:0 0 8pt}ul,ol{margin:0 0 8pt;padding-left:18pt;break-inside:avoid}li{margin-bottom:4pt}" +
  "blockquote{margin:8pt 0;padding:6pt 10pt;border-left:3pt solid #000;break-inside:avoid}" +
  "code{font-family:Consolas,monospace;font-size:11pt}hr{border:0;border-top:1pt solid #000;margin:12pt 0}" +
  ".pack-part + .pack-part{break-before:page}" +
  ".fill{display:inline-block;min-width:60mm;border-bottom:1pt solid #000}" +
  "a{color:#000;text-decoration:underline}" +
  "@media print{a[href]:not(.shown)::after{content:\" (\" attr(href) \")\"}}";

export function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** Bold, italics, code and links of one line of text. A link prints its address after its words, so paper keeps it. */
function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a class="shown" href="$2">$1 ($2)</a>')
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\s][^*]*)\*/g, "<em>$1</em>")
    .replace(/_{3,}/g, '<span class="fill"></span>');
}

const HEADING = /^(#{1,3}) (.+)$/;
const BULLET = /^- (\[[ x]\] )?(.*)$/;
const NUMBERED = /^\d+\. (.*)$/;

/** True when the line continues the item or paragraph above it (an indented line). */
function isContinuation(line: string): boolean {
  return /^\s+\S/.test(line);
}

/** The Markdown the pack uses, as HTML. A line that fits no rule is a paragraph line. */
export function markdownToHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let index = 0;
  /** Collects the item at `index` with its indented continuation lines. */
  const takeItem = (first: string): string => {
    const parts = [first];
    while (index + 1 < lines.length && isContinuation(lines[index + 1])) parts.push(lines[++index].trim());
    return parts.join(" ");
  };
  while (index < lines.length) {
    const line = lines[index];
    const heading = HEADING.exec(line);
    if (line.trim() === "") {
      index += 1;
    } else if (heading) {
      const level = heading[1].length;
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      index += 1;
    } else if (/^-{3,}$/.test(line.trim())) {
      html.push("<hr>");
      index += 1;
    } else if (BULLET.test(line) || NUMBERED.test(line)) {
      const ordered = NUMBERED.test(line);
      const items: string[] = [];
      while (index < lines.length && (ordered ? NUMBERED : BULLET).test(lines[index])) {
        const matched = (ordered ? NUMBERED : BULLET).exec(lines[index])!;
        const box = !ordered && matched[1] ? (matched[1] === "[x] " ? "☑ " : "☐ ") : "";
        const text = ordered ? matched[1] : matched[2];
        items.push(`<li>${box}${inline(takeItem(text))}</li>`);
        index += 1;
      }
      html.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
    } else if (line.startsWith(">")) {
      const quoted: string[] = [];
      while (index < lines.length && lines[index].startsWith(">")) quoted.push(lines[index++].replace(/^>\s?/, ""));
      html.push(`<blockquote><p>${inline(quoted.join(" "))}</p></blockquote>`);
    } else {
      const paragraph: string[] = [];
      while (index < lines.length && lines[index].trim() !== "" && !HEADING.test(lines[index]) && !BULLET.test(lines[index]) && !NUMBERED.test(lines[index]) && !lines[index].startsWith(">")) {
        paragraph.push(lines[index++].trim());
      }
      html.push(`<p>${inline(paragraph.join(" "))}</p>`);
    }
  }
  return html.join("\n");
}
