//! The shortcuts (`/`) and tags (`#`) the apps offer when someone types one of those characters.
//!
//! The server sends the list, with this person's places and friends in it. What the phone last
//! received is kept, and a list built into the app is the fallback, so the menu is never empty.

use serde_json::Value;

use crate::ui::Read;

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Shortcut {
    /// Without the slash.
    pub command: String,
    pub description: String,
    /// Today, Get done, Memory or Control Annie.
    pub group: String,
    /// What to type after it, in a few words. Empty when it needs nothing.
    pub args: String,
    pub pinned: bool,
    /// Runs at once when picked.
    pub runs_now: bool,
    /// Done on the screen, never sent as a message.
    pub screen_action: bool,
    /// What it will do, for the line shown before sending.
    pub will: String,
    /// The tag families that do something with this command.
    pub takes: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Tag {
    /// Without the hash.
    pub tag: String,
    pub description: String,
    /// when, send, answer, repeat, place or private.
    pub family: String,
    pub group: String,
    /// Its part of the line shown before sending.
    pub will: String,
    /// Only one tag of this family can be on a message.
    pub one_per_family: bool,
    /// Tags sharing this value exclude each other. Empty when there is none.
    pub excludes: String,
    pub pinned: bool,
    /// False when Annie understands the tag but nothing acts on it yet. The app may hide it.
    pub live: bool,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CommandList {
    pub shortcuts: Vec<Shortcut>,
    pub tags: Vec<Tag>,
}

const BUILT_IN: &str = include_str!("commands.json");

/// The list that ships with the app.
pub(crate) fn built_in() -> CommandList {
    let v: Value = serde_json::from_str(BUILT_IN).expect("the built-in command list is valid JSON");
    from_server(&v).expect("the built-in command list has entries")
}

/// A name the apps can send: lowercase letters, digits, `-` and `_`, starting with a letter.
fn is_name(s: &str) -> bool {
    s.len() <= 32 && s.chars().next().is_some_and(|c| c.is_ascii_lowercase()) && s.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_')
}

/// Reads the server's list. Entries without a usable name are skipped, and a list with no
/// shortcuts at all is refused, so a bad reply can never empty the menu.
pub(crate) fn from_server(v: &Value) -> Option<CommandList> {
    let flag = |x: &Value, k: &str| x[k].as_bool().unwrap_or(false);
    // A server from before tags were enforced sends no `takes`; its list would offer tags that do nothing.
    if !v.list("commands").iter().any(|c| c["takes"].is_array()) {
        return None;
    }
    let mut seen = std::collections::HashSet::new();
    let shortcuts: Vec<Shortcut> = v
        .list("commands")
        .iter()
        .filter_map(|c| {
            let command = c.text("command");
            if !is_name(&command) || !seen.insert(command.clone()) {
                return None;
            }
            Some(Shortcut {
                command,
                description: c.text("description"),
                group: c.text("group"),
                args: c.text("args"),
                pinned: flag(c, "pinned"),
                runs_now: flag(c, "runsNow"),
                screen_action: flag(c, "screenAction"),
                will: c.text("will"),
                takes: c.list("takes").iter().filter_map(|t| t.as_str().map(str::to_string)).collect(),
            })
        })
        .collect();
    if shortcuts.is_empty() {
        return None;
    }
    seen.clear();
    let tags = v
        .list("tags")
        .iter()
        .filter_map(|t| {
            let tag = t.text("tag");
            if !is_name(&tag) || !seen.insert(tag.clone()) {
                return None;
            }
            // A tag from an older server has no `live` field; it is shown rather than hidden.
            Some(Tag {
                tag,
                description: t.text("description"),
                family: t.text("family"),
                group: t.text("group"),
                will: t.text("will"),
                one_per_family: flag(t, "onePerFamily"),
                excludes: t.text("excludes"),
                pinned: flag(t, "pinned"),
                live: t["live"].as_bool().unwrap_or(true),
            })
        })
        .collect();
    Some(CommandList { shortcuts, tags })
}
