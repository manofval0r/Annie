//! The small part of Markdown Annie's replies use, as blocks and spans ready to draw.

use crate::ui::web_link;

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum BlockKind {
    Text,
    Heading,
    /// `marker` is what stands in front: a dot or a number.
    Item,
    Code,
    /// Something she is quoting.
    Quote,
    /// `rows` holds it, the headings first.
    Table,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Cell {
    pub spans: Vec<Span>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct TableRow {
    pub cells: Vec<Cell>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Block {
    pub kind: BlockKind,
    pub marker: String,
    pub spans: Vec<Span>,
    /// A heading's size, 1 the largest. How deep an item is nested, 0 at the edge.
    pub level: u8,
    pub rows: Vec<TableRow>,
}

#[derive(Debug, Clone, PartialEq, Default, uniffi::Record)]
pub struct Span {
    pub text: String,
    pub bold: bool,
    pub italic: bool,
    pub code: bool,
    pub link: Option<String>,
}

/// Works on half-finished text too, because replies are drawn while they arrive.
/// Lists follow the same rules as the web (web/src/components/mdList.ts).
#[uniffi::export]
pub fn format_text(text: &str) -> Vec<Block> {
    let block = |kind, marker: String, spans, level| Block { kind, marker, spans, level, rows: vec![] };
    let code_block = |lines: Vec<&str>| block(BlockKind::Code, String::new(), vec![Span { text: lines.join("\n"), code: true, ..Span::default() }], 0);
    let mut blocks: Vec<Block> = vec![];
    let mut code: Option<Vec<&str>> = None;
    // Whether the next plain line continues the block above.
    let mut open = false;
    // The list being read: for each depth, its indent and the last number in it.
    let mut list: Vec<(usize, Option<u32>)> = vec![];
    let lines: Vec<&str> = text.lines().collect();
    let mut i = 0;
    while i < lines.len() {
        let line = lines[i];
        let trimmed = line.trim();
        i += 1;
        if trimmed.starts_with("```") {
            match code.take() {
                Some(lines) => blocks.push(code_block(lines)),
                None => code = Some(vec![]),
            }
            open = false;
            continue;
        }
        if let Some(lines) = &mut code {
            lines.push(line);
            continue;
        }
        if trimmed.is_empty() {
            open = false;
            continue;
        }
        if trimmed.contains('|') && lines.get(i).is_some_and(|l| is_separator(l.trim())) {
            let mut rows = vec![table_cells(trimmed)];
            i += 1;
            while let Some(l) = lines.get(i).map(|l| l.trim()).filter(|l| l.contains('|')) {
                rows.push(table_cells(l));
                i += 1;
            }
            let width = rows[0].cells.len();
            rows.iter_mut().for_each(|r| r.cells.resize(width, Cell { spans: vec![] }));
            blocks.push(Block { rows, ..block(BlockKind::Table, String::new(), vec![], 0) });
            (open, list) = (false, vec![]);
            continue;
        }
        if is_rule(trimmed) {
            (open, list) = (false, vec![]);
            continue;
        }
        let indent = line.chars().take_while(|c| c.is_whitespace()).map(|c| if c == '\t' { 4 } else { 1 }).sum::<usize>();
        let (kind, marker, rest, size) = classify(trimmed);
        if kind == BlockKind::Item {
            while list.len() > 1 && indent < list[list.len() - 1].0 {
                list.pop();
            }
            if list.last().is_none_or(|(at, _)| indent > at + 1) {
                list.push((indent, None));
            }
            let level = (list.len() - 1).min(5) as u8;
            let last = &mut list.last_mut().expect("just pushed").1;
            let number = marker.trim_end_matches(['.', ')']).parse::<u32>().ok();
            // "1. 1. 1." is a way of writing 1, 2, 3.
            *last = number.map(|n| match *last { Some(l) if n <= l => l + 1, _ => n });
            let marker = last.map_or("•".into(), |n| format!("{n}."));
            blocks.push(block(kind, marker, spans(rest), level));
            open = true;
            continue;
        }
        let rest = if kind == BlockKind::Text && rest.starts_with('|') { &table_row(rest) } else { rest };
        // Plain text goes on with the line above; set under an item, it stays with that item even after a gap.
        let joins = match blocks.last() {
            Some(b) if kind == BlockKind::Text => (open && b.kind != BlockKind::Heading) || (b.kind == BlockKind::Item && !list.is_empty() && indent >= 2),
            Some(b) if kind == BlockKind::Quote => open && b.kind == BlockKind::Quote,
            _ => false,
        };
        if let Some(last) = blocks.last_mut().filter(|_| joins) {
            last.spans.push(Span { text: "\n".into(), ..Span::default() });
            last.spans.extend(spans(rest));
        } else {
            list.clear();
            blocks.push(block(kind, marker, spans(rest), size));
        }
        open = kind != BlockKind::Heading;
    }
    blocks.extend(code.map(code_block));
    blocks
}

/// The line under a table's headings: `|---|:-:|`.
fn is_separator(line: &str) -> bool {
    let cells: Vec<&str> = line.trim_matches('|').split('|').map(str::trim).collect();
    line.contains('|') && cells.iter().all(|c| c.contains('-') && c.chars().all(|c| c == '-' || c == ':'))
}

fn table_cells(line: &str) -> TableRow {
    let line = line.strip_prefix('|').unwrap_or(line);
    let line = line.strip_suffix('|').unwrap_or(line);
    // `\|` is a bar inside a cell. A model writes <br> for a new line in one.
    let cell = |c: &str| Cell { spans: spans(&c.replace('\u{0}', "|").replace("<br>", "\n").replace("<br/>", "\n").replace("<br />", "\n")) };
    TableRow { cells: line.replace("\\|", "\u{0}").split('|').map(|c| cell(c.trim())).collect() }
}

/// `---`, or the line under a table's headings.
fn is_rule(line: &str) -> bool {
    line.len() >= 3 && line.contains("--") && line.chars().all(|c| "-|: ".contains(c))
}

fn table_row(line: &str) -> String {
    line.trim_matches('|').split('|').map(str::trim).filter(|c| !c.is_empty()).collect::<Vec<_>>().join(" · ")
}

/// What a line is, its marker, its text, and a heading's size.
fn classify(line: &str) -> (BlockKind, String, &str, u8) {
    let hashes = line.bytes().take_while(|b| *b == b'#').count();
    if let Some(rest) = line[hashes..].strip_prefix(' ').filter(|_| (1..=6).contains(&hashes)) {
        return (BlockKind::Heading, String::new(), rest.trim(), hashes as u8);
    }
    for bullet in ["- ", "* ", "• "] {
        if let Some(rest) = line.strip_prefix(bullet) {
            return (BlockKind::Item, "•".into(), rest.trim(), 0);
        }
    }
    let digits = line.bytes().take_while(u8::is_ascii_digit).count();
    if (1..=3).contains(&digits) {
        if let Some(rest) = line[digits..].strip_prefix(". ").or_else(|| line[digits..].strip_prefix(") ")) {
            return (BlockKind::Item, format!("{}.", &line[..digits]), rest.trim(), 0);
        }
    }
    if let Some(rest) = line.strip_prefix('>') {
        return (BlockKind::Quote, String::new(), rest.trim(), 0);
    }
    (BlockKind::Text, String::new(), line, 0)
}

fn spans(text: &str) -> Vec<Span> {
    let mut out: Vec<Span> = vec![];
    let mut push = |span: Span| {
        if span.text.is_empty() {
            return;
        }
        match out.last_mut().filter(|last| Span { text: span.text.clone(), ..(*last).clone() } == span) {
            Some(last) => last.text.push_str(&span.text),
            None => out.push(span),
        }
    };
    let mut rest = text;
    let mut before: Option<char> = None;
    while let Some(c) = rest.chars().next() {
        let between = |open: &str, close: &str| {
            let inner = rest.strip_prefix(open)?;
            let end = inner.find(close).filter(|end| *end > 0)?;
            Some((&inner[..end], &inner[end + close.len()..]))
        };
        if let Some((inner, after)) = between("`", "`") {
            push(Span { text: inner.into(), code: true, ..Span::default() });
            rest = after;
        } else if let Some((inner, after)) = bold(rest) {
            for s in spans(inner) {
                push(Span { bold: true, ..s });
            }
            rest = after;
        } else if let Some((inner, after)) = between("*", "*").filter(|(inner, _)| !inner.starts_with([' ', '*']) && !inner.ends_with(' ')) {
            for s in spans(inner) {
                push(Span { italic: true, ..s });
            }
            rest = after;
        } else if let Some((inner, after)) = between("_", "_").filter(|(inner, after)| {
            // snake_case is a name, not emphasis.
            !before.is_some_and(char::is_alphanumeric) && !after.starts_with(char::is_alphanumeric) && !inner.starts_with([' ', '_']) && !inner.ends_with(' ')
        }) {
            for s in spans(inner) {
                push(Span { italic: true, ..s });
            }
            rest = after;
        } else if let Some((label, url, after)) = link(rest) {
            for s in spans(label) {
                push(Span { link: web_link(url), ..s });
            }
            rest = after;
        } else if let Some((url, after)) = bare_link(rest) {
            push(Span { text: url.into(), link: web_link(url), ..Span::default() });
            rest = after;
        } else {
            push(Span { text: c.into(), ..Span::default() });
            rest = &rest[c.len_utf8()..];
        }
        before = text[..text.len() - rest.len()].chars().next_back();
    }
    out
}

/// `**bold**`, which may end in italics: `**very *much***`.
fn bold(text: &str) -> Option<(&str, &str)> {
    let inner = text.strip_prefix("**")?;
    let mut end = inner.find("**").filter(|end| *end > 0)?;
    while inner[end..].starts_with("***") {
        end += 1;
    }
    Some((&inner[..end], &inner[end + 2..]))
}

/// `[label](url)`
fn link(text: &str) -> Option<(&str, &str, &str)> {
    let (label, after) = text.strip_prefix('[')?.split_once("](")?;
    // An address may hold a pair of brackets of its own.
    let mut depth = 0;
    let end = after.find(|c| { if c == '(' { depth += 1 } else if c == ')' { depth -= 1 }; depth < 0 })?;
    let (url, after) = (&after[..end], &after[end + 1..]);
    (!label.is_empty() && !label.contains(['[', '\n'])).then_some((label, url, after))
}

fn bare_link(text: &str) -> Option<(&str, &str)> {
    if !text.starts_with("https://") {
        return None;
    }
    let end = text.find(|c: char| c.is_whitespace() || "<>\"`*)]".contains(c)).unwrap_or(text.len());
    let url = text[..end].trim_end_matches(['.', ',', ';', ':', '!', '?']);
    Some((url, &text[url.len()..]))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Blocks as text, with **bold**, _italic_, `code` and <links> marked.
    fn plain(text: &str) -> Vec<String> {
        let show = |s: &Span| match s {
            Span { link: Some(url), .. } => format!("{}<{url}>", s.text),
            Span { code: true, .. } => format!("`{}`", s.text),
            Span { bold: true, .. } => format!("**{}**", s.text),
            Span { italic: true, .. } => format!("_{}_", s.text),
            _ => s.text.clone(),
        };
        format_text(text).iter().map(|b| {
            if b.kind == BlockKind::Table {
                let row = |r: &TableRow| r.cells.iter().map(|c| c.spans.iter().map(show).collect::<String>()).collect::<Vec<_>>().join(" | ");
                return b.rows.iter().map(row).collect::<Vec<_>>().join("\n");
            }
            let head = match b.kind {
                BlockKind::Heading => "# ".into(),
                BlockKind::Item => format!("{}{} ", "  ".repeat(b.level.into()), b.marker),
                BlockKind::Quote => "> ".into(),
                _ => String::new(),
            };
            head + &b.spans.iter().map(show).collect::<String>()
        }).collect()
    }

    #[test]
    fn draws_what_annie_writes() {
        assert_eq!(
            plain("## Today\nIt's **dry** and *warm*.\nBring `cash`.\n\n- [Map](https://a.b/c)\n2. Second\n---\nBye"),
            ["# Today", "It's **dry** and _warm_.\nBring `cash`.", "• Map<https://a.b/c>", "2. Second", "Bye"],
        );
    }

    #[test]
    fn unfinished_or_odd_marks_stay_readable() {
        for text in ["**bo", "a * b * c", "2 * 3", "`", "[x](", "[]()", "**", "****", "#hash", "1.5 km", "snake_case_name"] {
            assert_eq!(plain(text), [text], "{text}");
        }
        assert_eq!(plain("```\nlet a = **1**;"), ["`let a = **1**;`"]);
        assert!(plain("").is_empty());
    }

    #[test]
    fn links_are_only_links_when_safe() {
        assert_eq!(plain("[tap](javascript:alert(1))"), ["tap"]);
        assert_eq!(plain("See https://a.b/c?d=1."), ["See https://a.b/c?d=1<https://a.b/c?d=1>."]);
        assert_eq!(plain("(https://a.b)"), ["(https://a.b<https://a.b>)"]);
    }

    #[test]
    fn tables_keep_their_cells() {
        assert_eq!(plain("| City | Temp |\n|---|:-:|\n| **Lagos** | 31 |\n| Jos |\n\nWarm."), ["City | Temp\n**Lagos** | 31\nJos | ", "Warm."]);
        // Still arriving: no line under the headings yet.
        assert_eq!(plain("| City | Temp |"), ["City · Temp"]);
        assert_eq!(plain("a | b"), ["a | b"]);
    }

    #[test]
    fn lists_count_on_and_nest() {
        assert_eq!(plain("1. **Suya**\n   - Lekki\n   - VI\n\n2. Jollof\n\n3. Boli"), ["1. **Suya**", "  • Lekki", "  • VI", "2. Jollof", "3. Boli"]);
        assert_eq!(plain("1. a\n1. b\n1. c"), ["1. a", "2. b", "3. c"]);
        assert_eq!(plain("4) d\n5) e"), ["4. d", "5. e"]);
        assert_eq!(plain("- a\n  - b\n    1. c\n  - d\n- e"), ["• a", "  • b", "    1. c", "  • d", "• e"]);
        assert_eq!(plain("1. Pack\nShoes and a coat.\n\n2. Go\n\nDone.\n\n1. Again"), ["1. Pack\nShoes and a coat.", "2. Go", "Done.", "1. Again"]);
        assert_eq!(plain("- a\n\n  more on a\n- b"), ["• a\nmore on a", "• b"]);
    }

    #[test]
    fn marks_inside_marks() {
        assert_eq!(plain("**[Map](https://a.b/c_(d))** _soon_ snake_case_name"), ["Map<https://a.b/c_(d)> _soon_ snake_case_name"]);
        assert_eq!(plain("***both***").len(), 1);
        let both = &format_text("***both***")[0].spans;
        assert!(both.len() == 1 && both[0].bold && both[0].italic && both[0].text == "both", "{both:?}");
        assert_eq!(plain("> one\n> two"), ["> one\ntwo"]);
    }

    #[test]
    fn other_alphabets_and_emoji_are_safe() {
        assert_eq!(plain("**Ẹ káàárọ̀** 🌦️ *日本*"), ["**Ẹ káàárọ̀** 🌦️ _日本_"]);
    }
}
