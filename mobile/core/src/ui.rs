//! What the screens show, as plain data. Every card and list Annie has becomes rows and buttons
//! here, so a new feature on the server needs a few lines of Rust and no new Android screen.

use serde_json::{Value, json};

#[derive(Debug, Clone, PartialEq, uniffi::Enum)]
pub enum Action {
    /// Send this to Annie now.
    Send { text: String },
    /// Put this in the message box for the person to finish.
    Draft { text: String },
    /// Open a web page or another app.
    Open { url: String },
    SignIn,
    /// Change something on the server, then reload the screen.
    Call { method: String, path: String, body: Option<String>, done: String },
    Form { form: Form },
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum Style {
    Primary,
    Plain,
    Danger,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Button {
    pub label: String,
    pub style: Style,
    pub action: Action,
    /// Ask this first.
    pub confirm: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Default, uniffi::Record)]
pub struct Row {
    pub title: String,
    pub detail: String,
    /// An ISO time, shown in the phone's own format and time zone.
    pub at: Option<String>,
    pub buttons: Vec<Button>,
}

#[derive(Debug, Clone, PartialEq, Default, uniffi::Record)]
pub struct Section {
    pub title: String,
    pub note: String,
    pub rows: Vec<Row>,
    pub buttons: Vec<Button>,
}

#[derive(Debug, Clone, PartialEq, Default, uniffi::Record)]
pub struct Card {
    /// What sort of card this is, so the screen can give it the right icon.
    pub kind: String,
    /// A small line under the title: who it is to, or how fresh it is.
    pub meta: String,
    /// A short word on where it stands, shown as a pill.
    pub status: String,
    /// Glance facts, two to a line, above the rows.
    pub tiles: Vec<Row>,
    pub title: String,
    pub note: String,
    /// The one figure worth reading from across the room.
    pub figure: String,
    pub rows: Vec<Row>,
    pub buttons: Vec<Button>,
    /// Waiting for a yes or no. Shown above the message box, and never sent while offline.
    pub approval: bool,
    /// The moment the card is about, as an ISO time. The screen writes it large, in the phone's own format.
    pub at: Option<String>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Form {
    pub title: String,
    pub note: String,
    pub fields: Vec<Field>,
    pub submit: String,
    pub method: String,
    pub path: String,
    pub done: String,
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum FieldKind {
    Text,
    Secret,
    Number,
    Switch,
    /// Sent along, not shown.
    Hidden,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Field {
    pub key: String,
    pub label: String,
    pub value: String,
    pub kind: FieldKind,
}

/// What to say, and sometimes open, after a button worked.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Outcome {
    pub message: String,
    pub open: Option<String>,
}

// ---- small builders ----

fn button(label: &str, action: Action) -> Button {
    Button { label: label.into(), style: Style::Plain, action, confirm: None }
}

impl Button {
    fn primary(mut self) -> Self {
        self.style = Style::Primary;
        self
    }

    fn danger(mut self, confirm: &str) -> Self {
        self.style = Style::Danger;
        self.confirm = Some(confirm.into());
        self
    }
}

fn send(label: &str, text: impl Into<String>) -> Button {
    button(label, Action::Send { text: text.into() })
}

fn draft(label: &str, text: impl Into<String>) -> Button {
    button(label, Action::Draft { text: text.into() })
}

fn open(label: &str, url: &str) -> Option<Button> {
    web_link(url).map(|url| button(label, Action::Open { url }))
}

fn call(label: &str, method: &str, path: impl Into<String>, body: Option<Value>, done: &str) -> Button {
    button(label, Action::Call { method: method.into(), path: path.into(), body: body.map(|b| b.to_string()), done: done.into() })
}

fn delete(label: &str, path: impl Into<String>, done: &str, confirm: &str) -> Button {
    call(label, "DELETE", path, None, done).danger(confirm)
}

fn field(key: &str, label: &str, value: &str, kind: FieldKind) -> Field {
    Field { key: key.into(), label: label.into(), value: value.into(), kind }
}

fn form(label: &str, title: &str, note: &str, fields: Vec<Field>, method: &str, path: &str, done: &str) -> Button {
    let form = Form {
        title: title.into(),
        note: note.into(),
        fields,
        submit: "Save".into(),
        method: method.into(),
        path: path.into(),
        done: done.into(),
    };
    button(label, Action::Form { form })
}

fn row(title: impl Into<String>, detail: impl Into<String>) -> Row {
    Row { title: title.into(), detail: detail.into(), ..Row::default() }
}

/// Links come from web pages and emails, so only ordinary web addresses may open.
pub(crate) fn web_link(url: &str) -> Option<String> {
    let url = url.trim();
    let rest = url.strip_prefix("https://").or_else(|| url.strip_prefix("http://"))?;
    (!rest.is_empty() && !url.contains(char::is_whitespace)).then(|| url.to_string())
}

/// Reading JSON where any field may be missing: text is then empty, and so are lists.
pub(crate) trait Read {
    fn text(&self, key: &str) -> String;
    fn list(&self, key: &str) -> &[Value];
    fn filled(&self, key: &str) -> Option<String>;
}

impl Read for Value {
    fn text(&self, key: &str) -> String {
        match &self[key] {
            Value::String(s) => s.trim().to_string(),
            Value::Number(n) => n.to_string(),
            _ => String::new(),
        }
    }

    fn list(&self, key: &str) -> &[Value] {
        self[key].as_array().map_or(&[], Vec::as_slice)
    }

    fn filled(&self, key: &str) -> Option<String> {
        Some(self.text(key)).filter(|s| !s.is_empty())
    }
}

fn join(parts: &[String]) -> String {
    parts.iter().filter(|p| !p.is_empty()).cloned().collect::<Vec<_>>().join(" · ")
}

fn money(amount: f64, currency: &str) -> String {
    let cents = (amount * 100.0).round() as i64;
    let whole = (cents / 100).abs().to_string();
    let groups: Vec<&str> = whole.as_bytes().rchunks(3).rev().map(|c| std::str::from_utf8(c).unwrap()).collect();
    let sign = if cents < 0 { "-" } else { "" };
    let fraction = if cents % 100 == 0 { String::new() } else { format!(".{:02}", (cents % 100).abs()) };
    format!("{sign}{}{fraction} {currency}", groups.join(","))
}

/// `schedule_reminder` becomes `Schedule reminder`.
pub(crate) fn words(code: &str) -> String {
    let text = code.replace(['_', '-'], " ");
    let mut chars = text.trim().chars();
    chars.next().map_or(String::new(), |c| c.to_uppercase().collect::<String>() + chars.as_str())
}

/// IDs come from the server, but a path is no place to trust that.
pub(crate) fn encode(id: &str) -> String {
    id.bytes()
        .map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") })
        .collect()
}

fn id(v: &Value) -> String {
    encode(&v.text("id"))
}

// ---- cards in chat ----

/// `None` for a card this version doesn't know. The reply's own text still says what happened.
pub(crate) fn card(v: &Value) -> Option<Card> {
    let mut c = Card { kind: v.text("type"), title: v.text("title"), ..Card::default() };
    match v["type"].as_str()? {
        "connect" => {
            c.note = v.text("description");
            let url = v.text("actionUrl");
            let action = if url.starts_with("/auth/google") {
                Some(Action::SignIn)
            } else {
                web_link(&url).map(|url| Action::Open { url })
            };
            c.buttons.extend(action.map(|a| button(&v.text("ctaLabel"), a).primary()));
        }
        "calendar" => {
            c.title = v.text("rangeLabel");
            // Each event keeps its start, so the screen can draw the week.
            c.rows = events(v).into_iter().zip(v.list("events")).map(|(r, e)| Row { at: e.filled("start"), ..r }).collect();
            if c.rows.is_empty() {
                c.note = "Nothing planned.".into();
            }
            c.buttons.push(draft("Add event", "Add to my Google Calendar: "));
        }
        "reminder" => {
            c.title = v.text("title");
            c.note = v.text("when");
            c.at = v.filled("at");
            c.status = "On the lookout".into();
            c.buttons.push(send("Undo", format!("Undo reminder {}", v.text("reminderId"))));
            c.buttons.push(draft("Change", format!("Move \"{}\" to ", v.text("title")).as_str()));
        }
        // The screen draws the box itself. `title` is the site and `meta` what to carry on with afterwards.
        "secure_login" => {
            c.title = v.text("site");
            c.meta = v.text("then");
        }
        // The screen draws the ticks. Each row's one button says it is done.
        "todo" => {
            let list = v.text("list");
            let mut name = list.chars();
            c.title = name.next().map(|f| format!("{}{} list", f.to_uppercase(), name.as_str())).unwrap_or_else(|| "List".into());
            c.meta = v.text("where");
            c.rows = v.list("items").iter().filter_map(Value::as_str).map(|item| Row {
                // The quotes keep "mac and cheese" one thing.
                buttons: vec![send("Done", format!("Tick off \"{}\" from my {list} list", item.replace('"', "")))],
                ..row(item, "")
            }).collect();
        }
        "file" => {
            c.title = v.text("name");
            c.note = "Ready to download. The link works for 7 days.".into();
            c.buttons.extend(open("Open", &v.text("url")));
        }
        "emails" => {
            c.title = email_heading(&v.text("label"), v["unreadCount"].as_u64().unwrap_or_default());
            c.rows = v.list("items").iter().map(email).collect();
        }
        "email_detail" => {
            c.title = v.text("subject");
            c.note = v.text("excerpt");
            c.meta = join(&[v.text("from"), v.text("date")]);
            c.buttons = vec![draft("Reply", format!("Draft a reply to {} about \"{}\" saying ", v.text("from"), v.text("subject")).as_str())];
            c.buttons.extend(v.list("links").iter().filter_map(|l| open("Open link", l.as_str()?)).take(2));
            c.buttons.extend(v.filled("searchPrompt").map(|p| send("Search the web", p)));
        }
        "email_draft" => {
            c.title = "Send this email?".into();
            c.meta = format!("To {}", v.text("to"));
            c.status = "Needs your OK".into();
            c.rows = vec![row(v.text("subject"), v.text("body"))];
            ask(&mut c, &v.text("approvalId"), "Send");
        }
        "briefing" => briefing(&mut c, v),
        "news_prefs" => {
            c.title = "What news do you want?".into();
            c.buttons = v.list("options").iter().map(|o| send(&o.text("label"), o.text("prompt"))).collect();
        }
        "browser" => {
            let url = v.text("url");
            c.note = v.text("summary");
            c.rows = vec![row(v.text("domain"), v.text("handoffReason"))];
            c.rows.extend(v.list("links").iter().take(5).filter_map(|l| {
                let href = web_link(&l.text("href"))?;
                Some(Row { buttons: vec![send("Read", format!("Browse {href}"))], ..row(l.text("text"), "") })
            }));
            if v["takeover"].as_bool().unwrap_or(false) {
                // The link is to Annie's own browser, for this person only.
                c.buttons.extend(open("Open my browser", &url).map(Button::primary));
                c.buttons.push(send("I'm done", "I'm done, carry on"));
            } else {
                c.buttons.extend(open("Open page", &url));
                c.buttons.push(send("Watch for changes", format!("Watch {url} for changes")));
            }
        }
        "a2a" if v["simulated"].as_bool().unwrap_or(false) => {
            c.title = format!("{} (demo)", v.text("venueName"));
            c.note = "Nothing was held or booked. This is a demo, not real availability.".into();
        }
        "a2a" => {
            let venue = v.text("venueName");
            c.figure = v.text("slotLabel");
            c.note = join(&[v.text("seatsOrParty"), v.text("conflictNote")]);
            c.buttons = v.list("slots").iter().filter_map(Value::as_str).map(|s| send(s, format!("Book {venue} at {s}"))).collect();
            let free = v.list("seatGrid").iter().filter(|s| s["status"] == "available").map(|s| s.text("id"));
            c.buttons.extend(free.map(|seat| send(&seat, format!("Hold seat {seat} for {venue}"))));
            c.title = venue;
            if let Some(id) = v.filled("approvalId") {
                ask(&mut c, &id, "Book");
            }
        }
        "watcher" => {
            c.title = format!("Watching {}", v.text("domain"));
            // Without a name of its own, the label is the request or the title again.
            c.note = v.filled("label").filter(|l| !l.starts_with("Watch ") && !l.contains("://")).unwrap_or_default();
            c.rows.extend(v.filled("was").map(|t| row("Was", t)));
            c.rows.extend(v.filled("now").map(|t| row("Now", t)));
            c.rows.extend(v.filled("lastCheckedAt").map(|at| Row { at: Some(at), ..row("Last checked", "") }));
            c.buttons.extend(open("Open page", &v.text("url")));
        }
        "weather" => {
            c.title = v.text("place");
            c.figure = v["tempC"].as_f64().map(|t| format!("{}°C", t.round() as i64)).unwrap_or_default();
            c.note = join(&[
                v["rainProbability"].as_f64().map(|p| format!("{}% chance of rain", p.round() as i64)).unwrap_or_default(),
                v.text("summary"),
            ]);
            c.rows.extend(v["uvIndex"].as_f64().map(|u| row("UV index", format!("{}", u.round() as i64))));
            c.rows.extend(v.filled("airNote").map(|n| row("Air", n)));
        }
        "web_booking" => {
            c.title = v.filled("cinemaName").unwrap_or_else(|| "Booking".into());
            c.figure = v.filled("confirmation").or_else(|| v.filled("amount")).unwrap_or_default();
            c.note = v.text("message");
            c.rows = v.list("steps").iter().map(|s| row(s.text("text"), if s["done"].as_bool().unwrap_or(false) { "Done" } else { "Waiting" })).collect();
            // The person pays on the cinema's own page. Annie never enters card details.
            if v["state"] == "paying" {
                c.buttons.extend(open("Open pay page", &v.text("payUrl")).map(Button::primary));
            }
        }
        "plan" => {
            c.title = v.text("horizonLabel");
            c.rows = v.list("sections").iter().map(|s| {
                let items: Vec<&str> = s.list("items").iter().filter_map(Value::as_str).collect();
                row(s.text("title"), items.join("\n"))
            }).collect();
            c.buttons = v.list("suggestedPrompts").iter().filter_map(Value::as_str).map(|p| send(p, p)).collect();
        }
        "currency" => {
            let (from, to) = (v.text("from"), v.text("to"));
            c.title = format!("{from} to {to}");
            c.meta = v.filled("date").map(|d| format!("Rate from {d}")).unwrap_or_default();
            c.figure = money(v["converted"].as_f64()?, &to);
            c.note = format!("for {}", money(v["amount"].as_f64()?, &from));
            c.rows = vec![row(format!("1 {from} = {} {to}", v.text("rate")), v.text("source"))];
            c.buttons.push(send("Swap", format!("Convert {} {to} to {from}", v.text("amount"))));
            c.buttons.push(draft("Change amount", "Convert "));
        }
        "search" => {
            // The query is the person's own words, so it is not a title.
            c.rows = v.list("results").iter().map(|r| {
                let url = web_link(&r.text("url"));
                let buttons = url.map(|u| vec![open("Open", &u).unwrap(), send("Read for me", format!("Browse {u}"))]);
                Row { buttons: buttons.unwrap_or_default(), ..row(r.text("title"), join(&[r.text("domain"), r.text("snippet")])) }
            }).collect();
        }
        "subscriptions" => {
            c.title = "Subscriptions".into();
            let burn = v["monthlyBurn"].as_object().into_iter().flatten();
            c.figure = burn.filter_map(|(cur, n)| Some(money(n.as_f64()?, cur))).collect::<Vec<_>>().join(" + ");
            if !c.figure.is_empty() {
                c.note = "a month".into();
            }
            c.rows = v.list("items").iter().map(subscription).collect();
        }
        "automation" => {
            c.meta = words(&v.text("kind"));
            c.status = words(&v.text("status"));
            c.rows.extend(v.filled("nextRunAt").map(|at| Row { at: Some(at), ..row("Next run", "") }));
            c.buttons.extend(open("Open map", &v.text("mapsUrl")));
            c.buttons.push(send("All automations", "Show my automations"));
        }
        _ => return None,
    }
    Some(c)
}

fn ask(c: &mut Card, id: &str, yes: &str) {
    c.approval = true;
    c.buttons = yes_or_no(id, yes);
}

fn yes_or_no(id: &str, yes: &str) -> Vec<Button> {
    vec![send(yes, format!("YES {id}")).primary(), send("Don't", format!("NO {id}"))]
}

/// The server acts on these at once, so they must never wait in a queue and go out later.
#[uniffi::export]
pub fn is_decision(text: &str) -> bool {
    let mut parts = text.split_whitespace();
    let answer = parts.next().unwrap_or_default().to_ascii_uppercase();
    matches!(answer.as_str(), "YES" | "NO") && parts.next().is_some_and(|id| id.to_ascii_lowercase().starts_with("apr-"))
}

fn events(v: &Value) -> Vec<Row> {
    v.list("events").iter().map(|e| row(e.text("title"), join(&[e.text("timeLabel"), e.text("location")]))).collect()
}

/// A sender or a folder is worth a heading. Anything else is the person's own words coming back at them.
/// The web does the same (cardWords.ts).
fn email_heading(label: &str, count: u64) -> String {
    let sender = label.strip_prefix("From ").is_some_and(|who| !who.is_empty() && !who.contains(char::is_whitespace));
    match label {
        "Unread" => format!("{count} unread"),
        "Recent" | "Promotions" | "Updates" | "Social" | "Starred" | "Jobs" | "Bills & Orders" => label.into(),
        _ if sender => label.into(),
        _ if count == 1 => "1 email".into(),
        _ => format!("{count} emails"),
    }
}

/// Who, then when, on two lines. The one button opens that very email.
fn email(e: &Value) -> Row {
    let subject = e.text("subject");
    Row {
        buttons: vec![send("Open", format!("Open email: {subject}"))],
        ..row(subject, format!("{}\n{}", e.text("from"), e.text("date")))
    }
}

fn subscription(s: &Value) -> Row {
    let price = s["amount"].as_f64().map(|n| money(n, &s.text("currency"))).unwrap_or_default();
    Row { at: s.filled("nextRenewalAt"), ..row(s.text("vendor"), join(&[price, s.text("cadence")])) }
}

fn briefing(c: &mut Card, v: &Value) {
    c.title = "Today".into();
    c.meta = "Your brief".into();
    let weather = &v["weather"];
    if let Some(temp) = weather["tempC"].as_f64() {
        c.figure = format!("{}°C", temp.round());
        c.note = format!("{}, {}% chance of rain", weather.text("summary"), weather.text("rainProbability"));
    }
    c.rows = events(v);
    if let Some(n) = v["unreadCount"].as_u64() {
        c.tiles.push(row(format!("{n} unread"), "Gmail"));
        c.buttons.push(send("Unread", "Check my unread emails"));
    }
    c.rows.extend(v["holiday"].filled("name").map(|name| row(name, v["holiday"].text("date"))));
    if let Some(n) = v["pendingApprovalsCount"].as_u64().filter(|n| *n > 0) {
        c.rows.push(row(format!("{n} waiting for your OK"), "See Autopilot"));
    }
    if let Some(spent) = v["monthlySpendUsd"].as_f64().filter(|s| *s > 0.0) {
        c.tiles.push(row(money(spent, "USD"), "Spent this month"));
        c.buttons.push(send("Spending", "My expenses this month"));
    }
    c.buttons.insert(0, send("Plan my day", "Plan my day").primary());
}

// ---- Autopilot ----

pub(crate) fn autopilot(v: &Value) -> Vec<Section> {
    let approvals = v.list("pendingApprovals").iter().map(|a| Row {
        at: a.filled("createdAt"),
        buttons: yes_or_no(&a.text("id"), "Approve"),
        ..row(a.text("summary"), "")
    });
    let over = |state: &Value| matches!(state.as_str(), Some("confirmed" | "declined" | "cancelled"));
    let plans = v.list("peerProposals").iter().filter(|p| !over(&p["state"])).map(|p| {
        let mine = if p["role"] == "host" { "hostStatus" } else { "guestStatus" };
        let answer = |label, decision| {
            call(label, "POST", format!("/api/peers/proposals/{}/respond", id(p)), Some(json!({ "decision": decision })), "Answer sent")
        };
        Row {
            at: p.filled("slotStart"),
            buttons: if p[mine] == "pending" { vec![answer("Accept", "approved").primary(), answer("Decline", "declined")] } else { vec![] },
            ..row(p.text("title"), join(&[format!("With {}", p.text("counterpartyName")), p.text("venue")]))
        }
    });
    let reminders = v.list("reminders").iter().filter(|r| r["status"] == "scheduled").map(|r| {
        let title = r.text("title");
        Row {
            at: r.filled("eventAt"),
            buttons: vec![
                draft("Change", format!("Move my reminder \"{title}\" to ")),
                send("Delete", format!("Delete my reminder \"{title}\"")).danger("Delete this reminder?"),
            ],
            ..row(title, r.text("locationLabel"))
        }
    });
    let automations = v.list("automations").iter().map(|a| {
        let path = format!("/api/automations/{}", id(a));
        let paused = a["status"] == "paused";
        let (label, done, state) = if paused { ("Resume", "Running again", "Paused") } else { ("Pause", "Paused", "") };
        Row {
            at: a.filled("nextRunAt").filter(|_| !paused),
            buttons: vec![
                call(label, "POST", format!("{path}/toggle"), None, done),
                call("Run now", "POST", format!("{path}/run"), None, "Done"),
                delete("Delete", path, "Deleted", "Delete this automation?"),
            ],
            ..row(a.text("title"), join(&[state.into(), a.text("lastResult")]))
        }
    });
    let watchers = v.list("watchers").iter().map(|w| {
        let path = format!("/api/watchers/{}", id(w));
        let mut buttons: Vec<Button> = open("Open", &w.text("url")).into_iter().collect();
        buttons.push(call("Check now", "POST", format!("{path}/check"), None, "Checked"));
        buttons.push(delete("Stop", path, "Stopped watching", "Stop watching this page?"));
        Row { at: w.filled("lastCheckedAt"), buttons, ..row(w.text("label"), w.text("lastSnippet")) }
    });
    let sections: Vec<Section> = [
        ("Waiting for your OK", approvals.collect()),
        ("Plans with friends", plans.collect()),
        ("Reminders", reminders.collect()),
        ("Automations", automations.collect()),
        ("Watching", watchers.collect()),
        ("Renewals", v.list("subscriptions").iter().map(subscription).collect::<Vec<Row>>()),
    ]
    .into_iter()
    .filter(|(_, rows)| !rows.is_empty())
    .map(|(title, rows)| Section { title: title.into(), rows, ..Section::default() })
    .collect();
    if !sections.is_empty() {
        return sections;
    }
    vec![Section {
        title: "Nothing running yet".into(),
        note: "Ask Annie to remind you, repeat something, or keep an eye on a page. It shows up here.".into(),
        buttons: vec![
            draft("Set a reminder", "Remind me to "),
            draft("Repeat something", "Every weekday at 8am, "),
            draft("Watch a page", "Watch https:// for changes"),
        ],
        ..Section::default()
    }]
}

// ---- Integrations ----

/// `v` holds the answer of each route by name. A part that failed to load is null.
pub(crate) fn integrations(v: &Value) -> Vec<Section> {
    use FieldKind::{Secret, Text};
    let devices = v["devices"].list("devices").iter().map(|d| Row {
        buttons: vec![delete("Unlink", format!("/api/devices/{}", id(d)), "Unlinked", "Unlink this chat? It will stop getting your reminders.")],
        ..row(words(&d.text("channel")), d.text("handle"))
    });
    let places = v["places"].list("places").iter().map(|p| row(words(&p.text("label")), p.text("address")));
    let friends = v["peers"].list("contacts").iter().map(|p| {
        let name = p.text("friendName");
        Row {
            buttons: vec![
                draft("Make a plan", format!("Find a time with {name} for ")),
                delete("Remove", format!("/api/peers/{}", id(p)), "Removed", "Remove this friend's Annie?"),
            ],
            ..row(name, p.text("peerHandle"))
        }
    });
    let servers = v["mcp"].list("servers").iter().map(|s| Row {
        buttons: vec![delete("Remove", format!("/api/mcp-clients/{}", id(s)), "Removed", "Remove this tool server?")],
        ..row(s.text("name"), match s.list("tools").len() {
            0 => "No tools found".into(),
            1 => "1 tool".into(),
            n => format!("{n} tools"),
        })
    });
    let built_in = BUILT_IN.iter().map(|(name, what, prompt)| Row { buttons: vec![send("Try", *prompt)], ..row(*name, *what) });

    let section = |title: &str, note: &str, rows: Vec<Row>, buttons: Vec<Button>| Section { title: title.into(), note: note.into(), rows, buttons };
    vec![
        section("Services", "", services(v), vec![]),
        section(
            "Linked chats",
            "Talk to Annie from Telegram and see it all here.",
            devices.collect(),
            vec![call("Link Telegram", "POST", "/api/link-code", Some(json!({})), "")],
        ),
        section("Places", "So Annie knows where home, work or school is.", places.collect(), vec![form(
            "Add a place", "Save a place", "",
            vec![field("label", "Name", "home", Text), field("address", "Address or city", "", Text)],
            "PUT", "/api/places", "Saved",
        )]),
        section(
            "Friends' Annies",
            "Two Annies can find a time that suits you both. Neither sees the other's calendar.",
            friends.collect(),
            v["peers"]["profile"]["inviteUrl"].as_str().and_then(|u| open("Show my invite", u)).into_iter().collect(),
        ),
        section("Tool servers (MCP)", "Annie can use any tool a server offers.", servers.collect(), vec![form(
            "Add a server", "Add a tool server", "",
            vec![
                field("name", "Name", "", Text),
                field("endpointUrl", "Address (https)", "", Text),
                field("bearerToken", "Token, if it needs one", "", Secret),
            ],
            "POST", "/api/mcp-clients", "Added",
        )]),
        section("Preferences", "", preferences(v), vec![]),
        section("Already built in", "No setup needed.", built_in.collect(), vec![]),
    ]
}

fn services(v: &Value) -> Vec<Row> {
    use FieldKind::{Hidden, Secret, Text};
    let linked = |p: &str| v["connections"].list("connections").iter().any(|c| c["provider"] == p);
    let google = linked("google_gmail") || linked("google_calendar");
    let mut rows = vec![Row {
        buttons: vec![button(if google { "Reconnect" } else { "Connect" }, Action::SignIn)],
        ..row("Google", if google { "Gmail, Calendar and Search Console are connected" } else { "Gmail, Calendar and Search Console" })
    }];
    for (key, name, what, hint, on) in [
        ("github", "GitHub", "Private repositories. Public ones already work.", "Access token (read only)", linked("github")),
        ("treg", "Treg", "TikTok stats, SEO and other paid data", "Treg token", linked("treg")),
        ("discord_webhook", "Discord", "Posts your alerts to a channel", "Webhook address", v["connections"]["discordConfigured"] == true),
    ] {
        let sign_in = v["connections"].filled("githubSignInUrl").filter(|_| key == "github").and_then(|url| web_link(&url));
        rows.push(if on {
            Row { buttons: vec![delete("Disconnect", format!("/api/credentials/{key}"), "Disconnected", &format!("Disconnect {name}?"))], ..row(name, "Connected") }
        } else if let Some(url) = sign_in {
            Row { buttons: vec![button("Connect", Action::Open { url })], ..row(name, "The repositories you pick, read only") }
        } else {
            let fields = vec![field("token", hint, "", Secret), field("provider", "", key, Hidden)];
            Row { buttons: vec![form("Connect", &format!("Connect {name}"), what, fields, "POST", "/api/credentials", "Connected")], ..row(name, what) }
        });
    }
    rows.push(if v["caldav"]["connected"] == true {
        Row {
            buttons: vec![delete("Disconnect", "/api/caldav", "Disconnected", "Disconnect this calendar?")],
            ..row("Apple or other calendar", v["caldav"]["account"].text("username"))
        }
    } else {
        let fields = vec![
            field("username", "Apple ID or username", "", Text),
            field("appPassword", "App-specific password", "", Secret),
            field("serverUrl", "Server", "https://caldav.icloud.com", Text),
        ];
        let note = "For iCloud, make an app-specific password at account.apple.com. Never use your main password.";
        Row {
            buttons: vec![form("Connect", "Connect a calendar", note, fields, "POST", "/api/caldav", "Calendar connected")],
            ..row("Apple or other calendar", "iCloud, Fastmail, Nextcloud")
        }
    });
    rows
}

fn preferences(v: &Value) -> Vec<Row> {
    use FieldKind::{Number, Switch, Text};
    let on = v["quiet"]["quietEnabled"] == true;
    let hour = |key: &str, or: u64| v["quiet"][key].as_u64().unwrap_or(or);
    let (from, until) = (hour("quietStart", 22), hour("quietEnd", 7));
    let fields = vec![
        field("quietEnabled", "Quiet hours on", if on { "true" } else { "false" }, Switch),
        field("quietStart", "From (0 to 23)", &from.to_string(), Number),
        field("quietEnd", "Until (0 to 23)", &until.to_string(), Number),
        field("timezone", "Time zone", &v["quiet"].text("timezone"), Text),
    ];
    let mut rows = vec![Row {
        buttons: vec![form("Change", "Quiet hours", "Alerts wait until quiet hours end.", fields, "PUT", "/api/preferences/quiet-hours", "Saved")],
        ..row("Quiet hours", if on { format!("{from}:00 to {until}:00") } else { "Off".into() })
    }];
    for (key, name) in [("weather", "Weather"), ("inbox", "Email"), ("schedule", "Schedule"), ("holiday", "Holidays"), ("expenses", "Spending")] {
        let hidden = v["digest"].list("preferences").iter().any(|p| p["section"] == key && p["muted"].as_i64().unwrap_or(0) != 0);
        let (label, action, state) = if hidden { ("Show", "unmute", "Hidden") } else { ("Hide", "mute", "Shown") };
        rows.push(Row {
            buttons: vec![call(label, "POST", "/api/digest/feedback", Some(json!({ "section": key, "action": action })), "Saved")],
            ..row(format!("{name} in your daily brief"), state)
        });
    }
    rows
}

const BUILT_IN: [(&str, &str, &str); 12] = [
    ("Daily brief", "Weather, calendar, email and spending", "Brief me for today"),
    ("Plan my week", "Finds free time and clashes", "Plan my week"),
    ("Web browser", "Opens pages in the cloud and reads them for you", "Browse https://news.ycombinator.com"),
    ("Web search", "Searches and sums up what it finds", "Search the web for free things to do this weekend"),
    ("Page watcher", "Tells you when a page changes", "Watch https://example.com for changes"),
    ("Tables and cinema seats", "Holds them, and books only when you say yes", "Check available seats for Dune tonight"),
    ("Currency", "More than 160 currencies", "Convert $250 to NGN"),
    ("News", "The topics you pick", "Any interesting news?"),
    ("Places and routes", "What's nearby and how long it takes", "Find a pharmacy nearby"),
    ("Subscriptions", "What renews and when", "Show my subscriptions"),
    ("Memory", "Remembers what you tell it", "What do you remember about me?"),
    ("Look things up", "Wikipedia and food labels", "Look up Lisbon"),
];

// ---- Spending and activity ----

pub(crate) fn expenses(v: &Value) -> Vec<Section> {
    use FieldKind::{Number, Text};
    let recent = v.list("recent");
    let currency = recent.first().and_then(|r| r.filled("baseCurrency")).unwrap_or_else(|| "USD".into());
    let total = |v: &Value| money(v["totalBase"].as_f64().unwrap_or_default(), &currency);
    let categories = v.list("byCategory").iter().map(|c| {
        let name = c.text("category");
        let budget = v.list("budgets").iter().find(|b| b.text("category").eq_ignore_ascii_case(&name));
        let limit = budget.and_then(|b| Some(format!("budget {}", money(b["monthlyLimit"].as_f64()?, &b.text("currency")))));
        row(name, join(&[total(c), limit.unwrap_or_default()]))
    });
    let mut out = vec![Section {
        title: total(v),
        note: "spent this month".into(),
        rows: categories.collect(),
        buttons: vec![
            form(
                "Add", "Add spending", "Write it as you would say it, like: Lunch at Nando's $14",
                vec![field("text", "What did you spend?", "", Text)],
                "POST", "/api/expenses", "Added",
            ).primary(),
            form(
                "Set a budget", "Monthly budget", "",
                vec![field("category", "Category", "Food", Text), field("monthlyLimit", "Limit", "", Number), field("currency", "Currency", &currency, Text)],
                "PUT", "/api/expenses/budgets", "Budget saved",
            ),
            call("Find receipts in Gmail", "POST", "/api/expenses/sync-gmail", None, "Receipts checked"),
        ],
    }];
    if !recent.is_empty() {
        let rows = recent.iter().map(|e| Row {
            at: e.filled("occurredAt"),
            ..row(e.text("vendor"), join(&[money(e["amount"].as_f64().unwrap_or_default(), &e.text("currency")), e.text("category")]))
        });
        out.push(Section { title: "Recent".into(), rows: rows.collect(), ..Section::default() });
    }
    out
}

/// The audit log: newest request first, and its steps in the order they happened.
pub(crate) fn activity(v: &Value) -> Vec<Section> {
    let mut runs: Vec<(String, Section)> = vec![];
    for e in v.list("events") {
        let run = e.text("runId");
        let step = Row { at: e.filled("ts"), ..row(words(&e.text("type")), e.text("summary")) };
        match runs.iter_mut().find(|(id, _)| *id == run) {
            Some((_, s)) => s.rows.insert(0, step),
            None => {
                let check = call("Check this record", "GET", format!("/api/runs/{}/verify", encode(&run)), None, "");
                runs.push((run, Section { rows: vec![step], buttons: vec![check], ..Section::default() }));
            }
        }
    }
    if runs.is_empty() {
        let note = "Every step Annie takes for you is recorded here.";
        return vec![Section { title: "No activity yet".into(), note: note.into(), ..Section::default() }];
    }
    runs.into_iter().map(|(_, s)| s).collect()
}

pub(crate) fn outcome(path: &str, body: &Value, done: &str) -> Outcome {
    let say = |message: String| Outcome { message, open: None };
    if let Some(code) = body.filled("linkCode") {
        return Outcome {
            message: format!("Press Start in Telegram, or send {code} to @nianniebot"),
            open: Some(format!("https://t.me/nianniebot?start={code}")),
        };
    }
    if path.ends_with("/verify") {
        return say(match body["valid"].as_bool() {
            Some(true) => format!("Not altered: all {} steps check out", body.text("count")),
            _ => "This record has been altered".into(),
        });
    }
    if let Some(n) = body["added"].as_u64() {
        return say(if n == 1 { "Added 1 receipt".into() } else { format!("Added {n} receipts") });
    }
    say(body.filled("warning").or_else(|| body.filled("summary")).unwrap_or_else(|| done.into()))
}

#[cfg(test)]
#[path = "ui_tests.rs"]
mod tests;
