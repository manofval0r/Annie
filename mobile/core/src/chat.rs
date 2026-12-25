//! The conversation, and the screens beside it.
//!
//! A message is saved before it is sent and keeps one ID however often it is tried, so nothing
//! written offline is lost and nothing is done twice.

use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::commands::{self, CommandList};
use crate::markdown::{Block, format_text};
use crate::session::{AnnieError, Session, lock, parse};
use crate::ui::{self, Card, FieldKind, Form, Outcome, Read, Section};

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Message {
    pub id: String,
    pub mine: bool,
    pub text: String,
    /// `text` ready to draw. Empty for the person's own messages, which are shown as typed.
    pub blocks: Vec<Block>,
    pub at: String,
    pub card: Option<Card>,
    /// Things to say next.
    pub chips: Vec<String>,
    /// Written, but not yet received by the server.
    pub waiting: bool,
    /// The subject this belongs to, as the server grouped it. Empty for older messages.
    pub group_id: String,
    pub group_name: String,
    /// Greetings and thanks. Left out of the dial and the group headings.
    pub small_talk: bool,
}

/// A photo, PDF or text file to send with a message.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Upload {
    pub name: String,
    pub data: Vec<u8>,
}

/// The server reads at most this many files in one message.
const MAX_FILES: usize = 4;

fn multipart(boundary: &str, text: &str, files: &[Upload]) -> Vec<u8> {
    let mut out = Vec::new();
    let mut part = |headers: String, data: &[u8]| {
        out.extend_from_slice(format!("--{boundary}\r\n{headers}\r\n\r\n").as_bytes());
        out.extend_from_slice(data);
        out.extend_from_slice(b"\r\n");
    };
    part("Content-Disposition: form-data; name=\"message\"".into(), text.as_bytes());
    for f in files.iter().take(MAX_FILES) {
        // A name is only a label. Quotes and line breaks in it would end the header early.
        let name: String = f.name.chars().map(|c| if c.is_control() || c == '"' || c == '\\' { '_' } else { c }).take(120).collect();
        part(format!("Content-Disposition: form-data; name=\"file\"; filename=\"{name}\"\r\nContent-Type: application/octet-stream"), &f.data);
    }
    out.extend_from_slice(format!("--{boundary}--\r\n").as_bytes());
    out
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum StepState {
    Done,
    Doing,
    Waiting,
}

/// One part of a long job.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Step {
    pub label: String,
    pub state: StepState,
}

fn step(v: &Value) -> Option<Step> {
    let state = match v["state"].as_str()? {
        "done" => StepState::Done,
        "doing" => StepState::Doing,
        "waiting" => StepState::Waiting,
        _ => return None,
    };
    v.filled("label").map(|label| Step { label, state })
}

/// What happens while Annie works on a reply. Called from a background thread.
#[uniffi::export(with_foreign)]
pub trait Progress: Send + Sync {
    /// This run can now be stopped.
    fn started(&self, run_id: String);
    fn step(&self, text: String);
    /// Where a long job stands, all of it each time. Shown as a list while there is no reply yet.
    fn steps(&self, steps: Vec<Step>);
    /// More of the reply.
    fn text(&self, more: String);
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum Screen {
    Autopilot,
    Integrations,
    Spending,
    Activity,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct ScreenData {
    pub sections: Vec<Section>,
    /// Saved earlier, because there is no connection now.
    pub old: bool,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
pub(crate) struct Saved {
    messages: Vec<Stored>,
    queue: Vec<Queued>,
    screens: HashMap<String, Value>,
    /// Goes up when the person using the phone changes.
    #[serde(skip)]
    pub(crate) owner: u64,
}

#[derive(Clone, Serialize, Deserialize)]
struct Stored {
    id: String,
    mine: bool,
    text: String,
    at: String,
    #[serde(default)]
    card: Value,
    #[serde(default)]
    chips: Vec<String>,
    #[serde(default)]
    group_id: String,
    #[serde(default)]
    group_name: String,
    #[serde(default)]
    small_talk: bool,
}

#[derive(Clone, Serialize, Deserialize)]
struct Queued {
    id: String,
    text: String,
    at: String,
    time_zone: String,
}

impl Stored {
    fn show(&self) -> Message {
        Message {
            id: self.id.clone(),
            mine: self.mine,
            text: self.text.clone(),
            blocks: if self.mine { vec![] } else { format_text(&self.text) },
            at: self.at.clone(),
            card: ui::card(&self.card),
            chips: self.chips.clone(),
            waiting: false,
            group_id: self.group_id.clone(),
            group_name: self.group_name.clone(),
            small_talk: self.small_talk,
        }
    }
}

#[uniffi::export]
impl Session {
    /// The conversation as this phone knows it, without using the network.
    pub fn messages(&self) -> Vec<Message> {
        let chat = lock(&self.chat);
        let waiting = chat.queue.iter().map(|q| Message {
            id: q.id.clone(),
            mine: true,
            text: q.text.clone(),
            blocks: vec![],
            at: q.at.clone(),
            card: None,
            chips: vec![],
            waiting: true,
            group_id: String::new(),
            group_name: String::new(),
            small_talk: false,
        });
        chat.messages.iter().map(Stored::show).chain(waiting).collect()
    }

    /// Fetches the conversation, including what was said on the web or Telegram.
    /// Call off the main thread.
    pub fn refresh_messages(&self) -> Result<(), AnnieError> {
        let owner = self.owner();
        let body: Value = parse(&self.request("GET", "/api/messages", None)?)?;
        self.keep(owner, |chat| {
            let fresh = body.list("messages").iter().map(|m| {
            let id = m.text("id");
            // The server doesn't keep suggestions, so hold on to ours.
            let chips = chat.messages.iter().find(|old| old.id == id).map(|old| old.chips.clone()).unwrap_or_default();
            Stored {
                mine: m["role"] == "user",
                text: m.text("text"),
                at: m.text("ts"),
                card: m["uiCard"].clone(),
                chips,
                id,
                group_id: m.text("groupId"),
                group_name: m.text("groupName"),
                small_talk: m["smallTalk"].as_bool().unwrap_or(false),
            }
            });
            chat.messages = fresh.collect();
        });
        Ok(())
    }

    /// Saves a message to be sent. `deliver` sends it. `at` is now, as an ISO time.
    ///
    /// A yes or no to an approval is refused here: it must be sent with `decide` or not at all.
    pub fn write(&self, text: String, at: String, time_zone: String) -> Result<(), AnnieError> {
        if ui::is_decision(&text) {
            return Err(AnnieError::Refused { reason: "Answer this from its card.".into() });
        }
        let mut chat = lock(&self.chat);
        chat.queue.push(Queued { id: new_id(), text, at, time_zone });
        self.persist_chat(&chat);
        Ok(())
    }

    /// Takes back a message that hasn't been sent.
    pub fn unwrite(&self, id: String) {
        let mut chat = lock(&self.chat);
        chat.queue.retain(|q| q.id != id);
        self.persist_chat(&chat);
    }

    /// Sends everything written so far, oldest first. Stops at the first problem; a message that
    /// never reached the server stays saved. Call off the main thread.
    pub fn deliver(&self, progress: &dyn Progress) -> Result<(), AnnieError> {
        let _turn = lock(&self.sending);
        loop {
            let Some(next) = lock(&self.chat).queue.first().cloned() else { return Ok(()) };
            let result = self.exchange(&next, progress);
            // The server never handled it, or the connection dropped. Keep it, and stop here.
            if matches!(result, Err(AnnieError::Offline | AnnieError::SignedOut | AnnieError::Server { .. })) {
                return result;
            }
            let mut chat = lock(&self.chat);
            chat.queue.retain(|q| q.id != next.id);
            self.persist_chat(&chat);
            drop(chat);
            result?;
        }
    }

    /// Sends a message with up to four files, right now. Needs a connection: files are never saved for later.
    /// Returns anything the server could not read, in words to show. Call off the main thread.
    pub fn send_files(&self, text: String, files: Vec<Upload>, at: String, time_zone: String) -> Result<Vec<String>, AnnieError> {
        let _turn = lock(&self.sending);
        let owner = self.owner();
        let boundary = format!("annie{}", &new_id()[4..]);
        let body = multipart(&boundary, &text, &files);
        let reply: Value = parse(&self.upload("/api/attachments", &format!("multipart/form-data; boundary={boundary}"), &body)?)?;
        let q = Queued { id: new_id(), text, at, time_zone };
        self.remember(owner, &q, Some(&reply));
        Ok(reply.list("attachmentErrors").iter().filter_map(|e| Some(e.as_str()?.to_string())).collect())
    }

    /// Sends a yes or no to an approval right now. It is never saved for later.
    /// Call off the main thread.
    pub fn decide(&self, text: String, at: String, time_zone: String, progress: &dyn Progress) -> Result<(), AnnieError> {
        let _turn = lock(&self.sending);
        self.exchange(&Queued { id: new_id(), text, at, time_zone }, progress)
    }

    /// Stops a run. Anything Annie has already done stays done. Call off the main thread.
    pub fn stop(&self, run_id: String) -> Result<(), AnnieError> {
        parse::<Value>(&self.request("POST", &format!("/kill/{run_id}"), Some("{}"))?).map(|_| ())
    }

    /// Erases the conversation here and on the server. Call off the main thread.
    pub fn clear_messages(&self) -> Result<(), AnnieError> {
        parse::<Value>(&self.request("DELETE", "/api/messages", None)?)?;
        let mut chat = lock(&self.chat);
        chat.messages.clear();
        self.persist_chat(&chat);
        Ok(())
    }

    /// Call off the main thread.
    pub fn screen(&self, screen: Screen, time_zone: String) -> Result<ScreenData, AnnieError> {
        let key = format!("{screen:?}");
        let owner = self.owner();
        match self.fetch(screen, &time_zone) {
            Ok(data) => {
                let sections = draw(screen, &data);
                self.keep(owner, |chat| {
                    chat.screens.insert(key, data);
                });
                Ok(ScreenData { sections, old: false })
            }
            Err(AnnieError::Offline) => {
                let chat = lock(&self.chat);
                let data = chat.screens.get(&key).ok_or(AnnieError::Offline)?;
                Ok(ScreenData { sections: draw(screen, data), old: true })
            }
            Err(e) => Err(e),
        }
    }

    /// The shortcuts and tags for the input bar: the last list the server sent, or the one built
    /// into the app. Never uses the network, so the menu opens at once.
    pub fn commands(&self) -> CommandList {
        let chat = lock(&self.chat);
        chat.screens.get("Commands").and_then(commands::from_server).unwrap_or_else(commands::built_in)
    }

    /// Fetches this person's shortcuts and tags and keeps them. A reply with no shortcuts is
    /// ignored. Call off the main thread.
    pub fn refresh_commands(&self) -> Result<(), AnnieError> {
        let owner = self.owner();
        let body: Value = parse(&self.request("GET", "/api/commands", None)?)?;
        if commands::from_server(&body).is_some() {
            self.keep(owner, |chat| {
                chat.screens.insert("Commands".into(), body);
            });
        }
        Ok(())
    }

    /// The whole chat as the server writes it, with times. `format` is txt, md or json. Call off the main thread.
    pub fn export_chat(&self, format: String, time_zone: String) -> Result<String, AnnieError> {
        let zone: String = time_zone.bytes().map(|b| if b.is_ascii_alphanumeric() || b"/_-".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect();
        let format = if matches!(format.as_str(), "md" | "json") { format.as_str() } else { "txt" };
        let res = self.request("GET", &format!("/api/chat/export?format={format}&tz={zone}"), None)?;
        match res.status {
            200 => Ok(res.body),
            status => Err(AnnieError::Server { status }),
        }
    }

    /// Does what a button on a screen says. Call off the main thread.
    pub fn call(&self, method: String, path: String, body: Option<String>, done: String) -> Result<Outcome, AnnieError> {
        let res: Value = parse(&self.request(&method, &path, body.as_deref())?)?;
        Ok(ui::outcome(&path, &res, &done))
    }

    /// Sends a filled-in form. `values` are by field key. Call off the main thread.
    pub fn submit(&self, form: Form, values: HashMap<String, String>) -> Result<Outcome, AnnieError> {
        let mut body = serde_json::Map::new();
        for f in &form.fields {
            let value = values.get(&f.key).unwrap_or(&f.value).trim();
            let value = match f.kind {
                FieldKind::Number => match value.replace(',', "").parse::<f64>() {
                    Ok(n) if n.is_finite() => json!(n),
                    _ => return Err(AnnieError::Refused { reason: format!("{} needs a number", f.label) }),
                },
                FieldKind::Switch => json!(value == "true"),
                FieldKind::Text | FieldKind::Secret | FieldKind::Hidden => json!(value),
            };
            body.insert(f.key.clone(), value);
        }
        self.call(form.method, form.path, Some(Value::Object(body).to_string()), form.done)
    }
}

impl Session {
    /// One message and its reply.
    fn exchange(&self, q: &Queued, progress: &dyn Progress) -> Result<(), AnnieError> {
        let body = json!({ "text": q.text, "messageId": q.id, "timestamp": q.at, "timeZone": q.time_zone }).to_string();
        let owner = self.owner();
        let mut event = String::new();
        let mut ending: Option<(String, Value)> = None;
        let res = self.stream("/message?stream=1", &body, &mut |line| {
            if let Some(name) = line.strip_prefix("event:") {
                event = name.trim().to_string();
            } else if let Some(Ok(data)) = line.strip_prefix("data:").map(|d| serde_json::from_str::<Value>(d.trim())) {
                match event.as_str() {
                    "run" => progress.started(data.text("runId")),
                    "step" => progress.step(ui::words(&data.text("intent"))),
                    "progress" => progress.steps(data.list("steps").iter().filter_map(step).take(12).collect()),
                    "delta" => progress.text(data["text"].as_str().unwrap_or_default().to_string()),
                    "done" | "error" => ending = Some((event.clone(), data)),
                    _ => {}
                }
            }
        })?;
        let reply = match ending {
            Some((kind, data)) if kind == "done" => data,
            Some(_) => return Err(AnnieError::Server { status: 500 }),
            // The stream broke off. The server may have finished, so trying again asks with the same ID.
            None if res.status == 200 && res.body.is_empty() => return Err(AnnieError::Offline),
            None => {
                let answer = parse::<Value>(&res);
                // Only a clear "no" ends the message. A server fault leaves it to be sent again.
                if matches!(answer, Err(AnnieError::Refused { .. })) {
                    self.remember(owner, q, None);
                }
                answer?
            }
        };
        if reply["intent"] == "deduped" {
            return self.recover(owner, q);
        }
        self.remember(owner, q, Some(&reply));
        Ok(())
    }

    /// The server had this message already, so its reply is in the history.
    fn recover(&self, owner: u64, q: &Queued) -> Result<(), AnnieError> {
        self.refresh_messages()?;
        let there = lock(&self.chat).messages.iter().rev().take(10).any(|m| m.mine && m.text == q.text);
        if !there {
            let note = "The connection dropped before I could answer. Please ask again if you still need this.";
            self.remember(owner, q, Some(&json!({ "reply": note, "runId": q.id })));
        }
        Ok(())
    }

    fn remember(&self, owner: u64, q: &Queued, reply: Option<&Value>) {
        // The same IDs the server gives them, so the next refresh replaces instead of repeats.
        let run = reply.and_then(|r| r.filled("runId")).unwrap_or_else(|| q.id.clone());
        let mine = Stored { id: format!("u-{run}"), mine: true, text: q.text.clone(), at: q.at.clone(), card: Value::Null, chips: vec![], group_id: String::new(), group_name: String::new(), small_talk: false };
        let theirs = reply.map(|r| Stored {
                id: format!("a-{run}"),
                mine: false,
                text: r.text("reply"),
                at: q.at.clone(),
                card: r["uiCard"].clone(),
                chips: r.list("followUps").iter().filter_map(|c| Some(c.as_str()?.to_string())).collect(),
                group_id: String::new(),
                group_name: String::new(),
                small_talk: false,
        });
        self.keep(owner, |chat| {
            chat.messages.push(mine);
            chat.messages.extend(theirs);
            let extra = chat.messages.len().saturating_sub(200);
            chat.messages.drain(..extra);
        });
    }

    fn owner(&self) -> u64 {
        lock(&self.chat).owner
    }

    /// Saves something fetched for `owner`, unless someone else is using the phone by now.
    fn keep(&self, owner: u64, change: impl FnOnce(&mut Saved)) {
        let mut chat = lock(&self.chat);
        if chat.owner == owner {
            change(&mut chat);
            self.persist_chat(&chat);
        }
    }

    fn fetch(&self, screen: Screen, time_zone: &str) -> Result<Value, AnnieError> {
        let get = |path: &str| parse::<Value>(&self.request("GET", path, None)?);
        match screen {
            Screen::Autopilot => get(&format!("/api/autopilot?tz={}", ui::encode(time_zone))),
            Screen::Spending => get("/api/expenses"),
            Screen::Activity => get("/api/events"),
            Screen::Integrations => {
                // The first one says whether there's a connection at all; a part that fails later is left out.
                let mut all = json!({ "connections": get("/api/connections")? });
                let parts = [
                    ("devices", "/api/devices"),
                    ("places", "/api/places"),
                    ("quiet", "/api/preferences/quiet-hours"),
                    ("mcp", "/api/mcp-clients"),
                    ("caldav", "/api/caldav"),
                    ("peers", "/api/peers"),
                    ("digest", "/api/digest/preferences"),
                ];
                std::thread::scope(|s| {
                    let running = parts.map(|(key, path)| (key, s.spawn(move || get(path))));
                    for (key, part) in running {
                        all[key] = part.join().ok().and_then(Result::ok).unwrap_or_default();
                    }
                });
                Ok(all)
            }
        }
    }
}

fn draw(screen: Screen, data: &Value) -> Vec<Section> {
    match screen {
        Screen::Autopilot => ui::autopilot(data),
        Screen::Integrations => ui::integrations(data),
        Screen::Spending => ui::expenses(data),
        Screen::Activity => ui::activity(data),
    }
}

fn new_id() -> String {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).expect("the system random source works");
    format!("app-{}", bytes.iter().map(|b| format!("{b:02x}")).collect::<String>())
}

#[cfg(test)]
#[path = "chat_tests.rs"]
mod tests;
