import { describe, expect, it } from "vitest";
import { parseList, type MdList } from "../../web/src/components/mdList.js";

const show = (lists: MdList[], deep = ""): string[] =>
  lists.flatMap((l) => l.items.flatMap((it) => [`${deep}${l.ordered ? `${it.value}.` : "•"} ${it.lines.join(" / ")}`, ...show(it.children, `${deep}  `)]));
const read = (text: string) => { const r = parseList(text.split("\n"), 0); return { rows: show(r.list), next: r.next }; };

describe("lists in Annie's answers", () => {
  it("keeps counting over blank lines and sub-points", () => {
    expect(read("1. **Suya**\n   - Lekki\n   - VI\n\n2. Jollof\n\n3. Boli").rows).toEqual(["1. **Suya**", "  • Lekki", "  • VI", "2. Jollof", "3. Boli"]);
    expect(read("1. a\n1. b\n1. c").rows).toEqual(["1. a", "2. b", "3. c"]);
    expect(read("4) d\n5) e").rows).toEqual(["4. d", "5. e"]);
  });
  it("keeps the text under an item with it", () => {
    expect(read("1. Pack\nShoes and a coat.\n\n2. Go").rows).toEqual(["1. Pack / Shoes and a coat.", "2. Go"]);
    expect(read("- a\n\n  more on a\n- b").rows).toEqual(["• a / more on a", "• b"]);
  });
  it("ends where something else starts", () => {
    expect(read("- a\n- b\n\nThat is all.")).toEqual({ rows: ["• a", "• b"], next: 2 });
    expect(read("- a\n## Next").next).toBe(1);
  });
  it("nests more than once and comes back", () => {
    expect(read("- a\n  - b\n    1. c\n  - d\n- e").rows).toEqual(["• a", "  • b", "    1. c", "  • d", "• e"]);
  });
});
