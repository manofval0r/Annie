//! The small part of Markdown Annie's replies use, as blocks and spans ready to draw.

use crate::ui::web_link;

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum BlockKind {
    Text,
    Heading,
    /// `marker` is what stands in front: a dot or a number.
    Item,
    Code,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Block {
    pub kind: BlockKind,
    pub marker: String,
    pub spans: Vec<Span>,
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
#[uniffi::export]
pub fn format_text(text: &str) -> Vec<Block> {
    let mut blocks: Vec<Block> = vec![];
    let mut code: Option<Vec<&str>> = None;
    // Whether the next plain line continues the paragraph above.
    let mut open = false;
    let code_block = |lines: Vec<&str>| Block {
        kind: BlockKind::Code,
        marker: String::new(),
        spans: vec![Span { text: lines.join("\n"), code: true, ..Span::default() }],
    };
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("```") {
            match code.take() {
                Some(lines) => blocks.push(code_block(lines)),
                None => code = Some(vec![]),
            }
            open = false;
        } else if let Some(lines) = &mut code {
            lines.push(line);
        } else if trimmed.is_empty() || is_rule(trimmed) {
            open = false;
        } else {
            let (kind, marker, rest) = classify(trimmed);
            let rest = if kind == BlockKind::Text && rest.starts_with('|') { &table_row(rest) } else { rest };
            match blocks.last_mut().filter(|_| open && kind == BlockKind::Text) {
                Some(last) => {
                    last.spans.push(Span { text: "\n".into(), ..Span::default() });
                    last.spans.extend(spans(rest));
                }
                None => blocks.push(Block { kind, marker, spans: spans(rest) }),
            }
            open = kind == BlockKind::Text;
        }
    }
    blocks.extend(code.map(code_block));
    blocks
}

/// `---`, or the line under a table's headings.
fn is_rule(line: &str) -> bool {
    line.len() >= 3 && line.contains("--") && line.chars().all(|c| "-|: ".contains(c))
}

fn table_row(line: &str) -> String {
    line.trim_matches('|').split('|').map(str::trim).filter(|c| !c.is_empty()).collect::<Vec<_>>().join(" · ")
}

fn classify(line: &str) -> (BlockKind, String, &str) {
    let hashes = line.bytes().take_while(|b| *b == b'#').count();
    if let Some(rest) = line[hashes..].strip_prefix(' ').filter(|_| (1..=6).contains(&hashes)) {
        return (BlockKind::Heading, String::new(), rest.trim());
    }
    for bullet in ["- ", "* ", "• "] {
        if let Some(rest) = line.strip_prefix(bullet) {
            return (BlockKind::Item, "•".into(), rest.trim());
        }
    }
    if let Some((number, rest)) = line.split_once(". ") {
        if (1..=3).contains(&number.len()) && number.bytes().all(|b| b.is_ascii_digit()) {
            return (BlockKind::Item, format!("{number}."), rest.trim());
        }
    }
    (BlockKind::Text, String::new(), line.strip_prefix("> ").unwrap_or(line))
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
    while let Some(c) = rest.chars().next() {
        let between = |open: &str, close: &str| {
            let inner = rest.strip_prefix(open)?;
            let end = inner.find(close).filter(|end| *end > 0)?;
            Some((&inner[..end], &inner[end + close.len()..]))
        };
        if let Some((inner, after)) = between("`", "`") {
            push(Span { text: inner.into(), code: true, ..Span::default() });
            rest = after;
        } else if let Some((inner, after)) = between("**", "**") {
            for s in spans(inner) {
                push(Span { bold: true, ..s });
            }
            rest = after;
        } else if let Some((inner, after)) = between("*", "*").filter(|(inner, _)| !inner.starts_with([' ', '*']) && !inner.ends_with(' ')) {
            for s in spans(inner) {
                push(Span { italic: true, ..s });
            }
            rest = after;
        } else if let Some((label, url, after)) = link(rest) {
            push(Span { text: label.replace("**", ""), link: web_link(url), ..Span::default() });
            rest = after;
        } else if let Some((url, after)) = bare_link(rest) {
            push(Span { text: url.into(), link: web_link(url), ..Span::default() });
            rest = after;
        } else {
            push(Span { text: c.into(), ..Span::default() });
            rest = &rest[c.len_utf8()..];
        }
    }
    out
}

/// `[label](url)`
fn link(text: &str) -> Option<(&str, &str, &str)> {
    let (label, after) = text.strip_prefix('[')?.split_once("](")?;
    let (url, after) = after.split_once(')')?;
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
            let head = match b.kind {
                BlockKind::Heading => "# ".into(),
                BlockKind::Item => format!("{} ", b.marker),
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
        assert_eq!(plain("[tap](javascript:alert(1))"), ["tap)"]);
        assert_eq!(plain("See https://a.b/c?d=1."), ["See https://a.b/c?d=1<https://a.b/c?d=1>."]);
        assert_eq!(plain("(https://a.b)"), ["(https://a.b<https://a.b>)"]);
    }

    #[test]
    fn tables_become_lines() {
        assert_eq!(plain("| City | Temp |\n|---|:-:|\n| Lagos | 31 |"), ["City · Temp", "Lagos · 31"]);
    }

    #[test]
    fn other_alphabets_and_emoji_are_safe() {
        assert_eq!(plain("**Ẹ káàárọ̀** 🌦️ *日本*"), ["**Ẹ káàárọ̀** 🌦️ _日本_"]);
    }
}
