/** Lists the way Annie writes them. The app's core (mobile/core/src/markdown.rs) follows the same rules. */
export interface MdItem { value: number; lines: string[]; children: MdList[] }
export interface MdList { ordered: boolean; items: MdItem[] }

const ITEM = /^(\s*)([-*•]|\d{1,3}[.)])\s+(.*)$/;
/** Starts something of its own, so it never belongs to the item above. */
const OTHER = /^(#{1,6}\s|>|\||```|---+$|\*\*\*+$|___+$)/;
const width = (s: string) => s.replace(/\t/g, "    ").length;

export const isItem = (line: string) => ITEM.test(line);

/**
 * Reads one list from `at`, with what is nested in it. Blank lines between items do not end it, so its
 * numbers carry on; the text under an item stays with that item. Returns the line after the list.
 */
export function parseList(lines: string[], at: number): { list: MdList[]; next: number } {
  const top: MdList[] = [];
  const stack: { indent: number; into: MdList[] }[] = [];
  let item: MdItem | null = null;
  let i = at;
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      const after = lines.slice(i + 1).find((l) => l.trim());
      // Goes on after a gap only with another item, or with text set under this one.
      if (after !== undefined && (isItem(after) || (/^(\s{2,}|\t)/.test(after) && !OTHER.test(after.trim())))) continue;
      break;
    }
    const m = ITEM.exec(line);
    if (!m) {
      if (!item || OTHER.test(line.trim())) break;
      item.lines.push(line.trim());
      continue;
    }
    const indent = width(m[1]);
    while (stack.length > 1 && indent < stack[stack.length - 1].indent) stack.pop();
    if (!stack.length) stack.push({ indent, into: top });
    else if (item && indent > stack[stack.length - 1].indent + 1) stack.push({ indent, into: item.children });
    const { into } = stack[stack.length - 1];
    const ordered = /\d/.test(m[2]);
    let list = into[into.length - 1];
    if (!list || list.ordered !== ordered) into.push((list = { ordered, items: [] }));
    const last = list.items[list.items.length - 1]?.value;
    const n = ordered ? parseInt(m[2], 10) : 0;
    // "1. 1. 1." is a way of writing 1, 2, 3.
    item = { value: ordered && last !== undefined && n <= last ? last + 1 : n, lines: [m[3]], children: [] };
    list.items.push(item);
  }
  return { list: top, next: i };
}
