use std::sync::Mutex;

use super::*;
use crate::session::tests::{Phone, Reply, open, seen, signed_in};

#[derive(Default)]
struct Log(Mutex<Vec<String>>);
impl Progress for Log {
    fn started(&self, run_id: String) {
        self.0.lock().unwrap().push(format!("run {run_id}"));
    }
    fn step(&self, text: String) {
        self.0.lock().unwrap().push(format!("step {text}"));
    }
    fn steps(&self, steps: Vec<Step>) {
        self.0.lock().unwrap().extend(steps.iter().map(|s| format!("{:?}: {}", s.state, s.label)));
    }
    fn text(&self, more: String) {
        self.0.lock().unwrap().push(more);
    }
}

const AT: &str = "2026-12-15T09:00:00Z";
const REPLY: Reply = Ok((200, "event: run\ndata: {\"runId\":\"r-1\"}\n\nevent: step\ndata: {\"intent\":\"schedule_reminder\"}\n\nevent: delta\ndata: {\"text\":\"Do\"}\n\nevent: delta\ndata: {\"text\":\"ne \"}\n\nevent: done\ndata: {\"runId\":\"r-1\",\"reply\":\"Done.\",\"followUps\":[\"Thanks\"],\"uiCard\":{\"type\":\"watcher\",\"domain\":\"x.com\"}}\n\n"));
const CUT_OFF: Reply = Ok((200, "event: run\ndata: {\"runId\":\"r-1\"}\n\n"));
const DEDUPED: Reply = Ok((200, "event: done\ndata: {\"runId\":\"r-9\",\"intent\":\"deduped\",\"reply\":\"Duplicate message ignored (idempotent).\"}\n\n"));

fn write(p: &Phone, text: &str) {
    p.session.write(text.into(), AT.into(), "Africa/Lagos".into()).unwrap();
}
fn deliver(p: &Phone) -> Result<(), AnnieError> {
    p.session.deliver(&Log::default())
}
fn texts(p: &Phone) -> Vec<String> {
    p.session.messages().iter().map(|m| format!("{}{}", m.text, if m.waiting { " (waiting)" } else { "" })).collect()
}

#[test]
fn a_reply_streams_in_and_stays() {
    let p = signed_in(vec![REPLY]);
    write(&p, "Remind me");
    assert_eq!(texts(&p), ["Remind me (waiting)"]);
    let log = Log::default();
    p.session.deliver(&log).unwrap();
    assert_eq!(*log.0.lock().unwrap(), ["run r-1", "step Schedule reminder", "Do", "ne "]);
    assert_eq!(texts(&p), ["Remind me", "Done."]);

    let after = open(p.store, p.cache, vec![]);
    let last = after.session.messages().pop().unwrap();
    assert_eq!((last.chips, last.card.unwrap().title), (vec!["Thanks".to_string()], "Watching x.com".into()));
}

#[test]
fn a_long_job_says_where_it_stands() {
    let p = signed_in(vec![Ok((200, "event: progress\ndata: {\"steps\":[{\"label\":\"Checking your calendar\",\"state\":\"done\"},{\"label\":\"Searching the web\",\"state\":\"doing\"},{\"label\":\"Odd\",\"state\":\"asleep\"}]}\n\nevent: done\ndata: {\"runId\":\"r-1\",\"reply\":\"Done.\"}\n\n"))]);
    write(&p, "Plan my trip");
    let log = Log::default();
    p.session.deliver(&log).unwrap();
    assert_eq!(*log.0.lock().unwrap(), ["Done: Checking your calendar", "Doing: Searching the web"]);
}

#[test]
fn written_offline_it_waits_through_a_restart_and_keeps_its_id() {
    let p = signed_in(vec![Err(AnnieError::Offline)]);
    write(&p, "First");
    write(&p, "Second");
    assert_eq!(deliver(&p), Err(AnnieError::Offline));
    let tried = seen(&p).pop().unwrap();

    let p = open(p.store, p.cache, vec![Ok((200, crate::session::tests::SECOND)), REPLY, REPLY]);
    assert_eq!(texts(&p), ["First (waiting)", "Second (waiting)"]);
    deliver(&p).unwrap();
    assert_eq!(texts(&p), ["First", "Done.", "Second", "Done."]);
    let id = |line: &str| line.split("\"messageId\":\"").nth(1).unwrap()[..36].to_string();
    assert_eq!(id(&seen(&p)[1]), id(&tried));
    assert_ne!(id(&seen(&p)[1]), id(&seen(&p)[2]));
}

#[test]
fn a_dropped_reply_is_found_in_the_history() {
    let history = r#"{"messages":[{"id":"u-r-1","role":"user","text":"Remind me","ts":"t"},{"id":"a-r-1","role":"annie","text":"Done.","ts":"t"}]}"#;
    let p = signed_in(vec![CUT_OFF, DEDUPED, Ok((200, history))]);
    write(&p, "Remind me");
    assert_eq!(deliver(&p), Err(AnnieError::Offline));
    assert_eq!(texts(&p), ["Remind me (waiting)"]);
    deliver(&p).unwrap();
    assert_eq!(texts(&p), ["Remind me", "Done."]);
}

#[test]
fn a_message_the_server_lost_is_not_lost_here() {
    let p = signed_in(vec![DEDUPED, Ok((200, r#"{"messages":[]}"#))]);
    write(&p, "Remind me");
    deliver(&p).unwrap();
    let all = texts(&p);
    assert_eq!(all[0], "Remind me");
    assert!(all[1].contains("ask again"));
}

#[test]
fn a_server_fault_leaves_the_message_waiting_and_a_refusal_ends_it() {
    for fault in [Ok((503, "busy")), Ok((200, "event: error\ndata: {\"error\":\"boom\"}\n\n"))] {
        let p = signed_in(vec![fault, REPLY]);
        write(&p, "Hello");
        assert!(matches!(deliver(&p), Err(AnnieError::Server { .. })));
        assert_eq!(texts(&p), ["Hello (waiting)"]);
        assert_eq!(deliver(&p), Ok(()));
        assert_eq!(texts(&p), ["Hello", "Done."]);
    }
    let p = signed_in(vec![Ok((400, r#"{"error":"Invalid message payload"}"#))]);
    write(&p, "Hello");
    assert!(matches!(deliver(&p), Err(AnnieError::Refused { .. })));
    assert_eq!(texts(&p), ["Hello"]);
}

#[test]
fn an_approval_is_never_kept_for_later() {
    let p = signed_in(vec![Err(AnnieError::Offline)]);
    assert!(p.session.write("YES apr-1".into(), AT.into(), "UTC".into()).is_err());
    let answer = p.session.decide("YES apr-1".into(), AT.into(), "UTC".into(), &Log::default());
    assert_eq!(answer, Err(AnnieError::Offline));
    assert!(texts(&p).is_empty());
}

#[test]
fn a_waiting_message_can_be_taken_back() {
    let p = signed_in(vec![]);
    write(&p, "Oops");
    p.session.unwrite(p.session.messages()[0].id.clone());
    assert!(texts(&p).is_empty());
}

#[test]
fn refreshing_keeps_suggestions_and_what_is_waiting() {
    let history = r#"{"messages":[{"id":"u-r-1","role":"user","text":"Remind me","ts":"t"},{"id":"a-r-1","role":"annie","text":"Done.","ts":"t"},{"id":"p1","role":"proactive","text":"Leave now","ts":"t"}]}"#;
    let p = signed_in(vec![REPLY, Ok((200, history))]);
    write(&p, "Remind me");
    deliver(&p).unwrap();
    write(&p, "Next");
    p.session.refresh_messages().unwrap();
    assert_eq!(texts(&p), ["Remind me", "Done.", "Leave now", "Next (waiting)"]);
    assert_eq!(p.session.messages()[1].chips, ["Thanks"]);
}

#[test]
fn a_screen_seen_once_still_opens_offline() {
    let p = signed_in(vec![Ok((200, r#"{"reminders":[{"title":"Call mum","status":"scheduled"}]}"#)), Err(AnnieError::Offline), Err(AnnieError::Offline)]);
    let show = |s| p.session.screen(s, "Africa/Lagos".into());
    assert!(!show(Screen::Autopilot).unwrap().old);
    let again = show(Screen::Autopilot).unwrap();
    assert!(again.old);
    assert_eq!(again.sections[0].rows[0].title, "Call mum");
    assert_eq!(show(Screen::Spending), Err(AnnieError::Offline));
    assert_eq!(seen(&p)[0], "GET /api/autopilot?tz=Africa%2FLagos at1");
}

#[test]
fn a_form_sends_numbers_and_switches_as_such_and_shows_refusals() {
    let form = |kind| Form {
        title: String::new(), note: String::new(), submit: String::new(), method: "PUT".into(), path: "/p".into(), done: "Saved".into(),
        fields: vec![ui::Field { key: "a".into(), label: "Limit".into(), value: "x".into(), kind }],
    };
    let fill = |v: &str| HashMap::from([("a".to_string(), v.to_string())]);
    let p = signed_in(vec![Ok((200, "{}")), Ok((200, "{}")), Ok((200, "{}")), Ok((400, r#"{"error":"Could not locate \"Nowhere\""}"#))]);
    p.session.submit(form(FieldKind::Number), fill("1,200")).unwrap();
    p.session.submit(form(FieldKind::Switch), fill("true")).unwrap();
    p.session.submit(form(FieldKind::Hidden), HashMap::new()).unwrap();
    assert_eq!(seen(&p), ["PUT /p at1 {\"a\":1200.0}", "PUT /p at1 {\"a\":true}", "PUT /p at1 {\"a\":\"x\"}"]);
    let refused = p.session.submit(form(FieldKind::Text), fill("Nowhere"));
    assert_eq!(refused, Err(AnnieError::Refused { reason: "Could not locate \"Nowhere\"".into() }));
    assert!(p.session.submit(form(FieldKind::Number), fill("lots")).is_err());
}

#[test]
fn messages_carry_the_subject_group_the_server_gave_them() {
    let history = r#"{"messages":[{"id":"a1","role":"user","text":"Explain godfatherism","ts":"t","groupId":"topic:godfatherism","groupName":"Godfatherism","smallTalk":false},{"id":"a2","role":"user","text":"thanks","ts":"t","groupId":"fixed:small-talk","groupName":"Small talk","smallTalk":true},{"id":"a3","role":"user","text":"old","ts":"t"}]}"#;
    let p = signed_in(vec![Ok((200, history))]);
    p.session.refresh_messages().unwrap();
    let m = p.session.messages();
    assert_eq!((m[0].group_id.as_str(), m[0].group_name.as_str(), m[0].small_talk), ("topic:godfatherism", "Godfatherism", false));
    assert!(m[1].small_talk);
    assert_eq!((m[2].group_id.as_str(), m[2].group_name.as_str()), ("", ""));
}

const FILE_REPLY: Reply = Ok((200, r#"{"runId":"r-7","reply":"That is a receipt.","followUps":["Thanks"],"attachments":[{"name":"r.png","kind":"image"}],"attachmentErrors":["big.txt: too large (the limit is 200 KB for text files)."]}"#));

#[test]
fn files_go_up_with_the_message_and_the_answer_joins_the_chat() {
    let p = signed_in(vec![FILE_REPLY]);
    let files = vec![Upload { name: "r.png".into(), data: vec![0x89, 0x50, 0x4e, 0x47] }];
    let problems = p.session.send_files("What is this?".into(), files, AT.into(), "Africa/Lagos".into()).unwrap();
    assert_eq!(problems, ["big.txt: too large (the limit is 200 KB for text files)."]);
    assert_eq!(texts(&p), ["What is this?", "That is a receipt."]);
    let sent = seen(&p).pop().unwrap();
    assert!(sent.starts_with("POST /api/attachments"), "{sent}");
    assert!(sent.contains("multipart/form-data; boundary="), "{sent}");
    assert!(sent.contains("name=\"message\""), "{sent}");
    assert!(sent.contains("What is this?"), "{sent}");
    assert!(sent.contains("filename=\"r.png\""), "{sent}");
}

#[test]
fn a_file_name_cannot_break_out_of_its_part() {
    let p = signed_in(vec![FILE_REPLY]);
    let files = vec![Upload { name: "a\"\r\nContent-Disposition: x.png".into(), data: vec![1] }];
    p.session.send_files("hi".into(), files, AT.into(), "UTC".into()).unwrap();
    let sent = seen(&p).pop().unwrap();
    assert!(!sent.contains("\r\nContent-Disposition: x.png"), "{sent}");
}

#[test]
fn at_most_four_files_go_and_nothing_goes_offline() {
    let p = signed_in(vec![FILE_REPLY, Err(AnnieError::Offline)]);
    let five: Vec<Upload> = (0..5).map(|i| Upload { name: format!("f{i}.txt"), data: vec![b'a'] }).collect();
    p.session.send_files("hi".into(), five, AT.into(), "UTC".into()).unwrap();
    let sent = seen(&p).pop().unwrap();
    assert_eq!(sent.matches("filename=").count(), 4);
    assert_eq!(p.session.send_files("again".into(), vec![], AT.into(), "UTC".into()), Err(AnnieError::Offline));
    assert_eq!(texts(&p), ["hi", "That is a receipt."], "an offline attempt leaves nothing half-sent in the chat");
}

const LIST: &str = r#"{"commands":[{"command":"brief","description":"Today at a glance","group":"Check","args":null,"pinned":true,"runsNow":true,"screenAction":false,"takes":[]},{"command":"BAD NAME","description":"x"},{"command":"brief","description":"again"}],"tags":[{"tag":"home","description":"Use my saved place: home","group":"Where","pinned":true,"live":false},{"tag":"Bad Tag"},{"tag":"tobi","description":"Ask Tobi's Annie","group":"Friends"}]}"#;

#[test]
fn the_menu_opens_from_the_built_in_list_before_anything_is_fetched() {
    let p = signed_in(vec![]);
    let list = p.session.commands();
    assert_eq!(list.shortcuts.len(), 21);
    let pinned: Vec<_> = list.shortcuts.iter().filter(|s| s.pinned).map(|s| s.command.as_str()).collect();
    assert_eq!(pinned, ["brief", "cal", "mail", "remind", "watch"]);
    assert!(list.shortcuts.iter().find(|s| s.command == "clean").unwrap().screen_action);
    assert!(list.tags.iter().all(|t| t.tag != "lagos" && t.tag != "nutm"));
    assert!(list.tags.iter().any(|t| t.tag == "telegram" && t.live));
    let remind = list.shortcuts.iter().find(|s| s.command == "remind").unwrap();
    assert_eq!(remind.takes, ["when", "send", "repeat", "place", "private"]);
    assert_eq!(remind.will, "Set a reminder");
    let now = list.tags.iter().find(|t| t.tag == "now").unwrap();
    assert!(now.live && now.one_per_family && now.family == "when" && now.excludes.is_empty());
    // The file is UTF-8: a wrong encoding would show as stray letters in the apostrophes.
    let ask = list.shortcuts.iter().find(|s| s.command == "ask-friend").unwrap();
    assert_eq!(ask.description, "Plan with a friend\u{2019}s Annie");
}

#[test]
fn the_servers_list_replaces_it_keeps_through_a_restart_and_skips_bad_names() {
    let p = signed_in(vec![Ok((200, LIST))]);
    p.session.refresh_commands().unwrap();
    let list = p.session.commands();
    assert_eq!(list.shortcuts.len(), 1, "a bad name and a repeat are skipped");
    assert_eq!(list.shortcuts[0].command, "brief");
    assert!(list.shortcuts[0].runs_now);
    let names: Vec<_> = list.tags.iter().map(|t| (t.tag.as_str(), t.group.as_str(), t.live)).collect();
    assert_eq!(names, [("home", "Where", false), ("tobi", "Friends", true)]);

    let after = open(p.store, p.cache, vec![]);
    assert_eq!(after.session.commands().shortcuts.len(), 1);
}

#[test]
fn an_empty_or_broken_reply_never_empties_the_menu() {
    for body in [r#"{"commands":[],"tags":[]}"#, r#"{"oops":true}"#, r#"{"commands":[{"command":"!!"}]}"#] {
        let p = signed_in(vec![Ok((200, LIST)), Ok((200, body))]);
        p.session.refresh_commands().unwrap();
        p.session.refresh_commands().unwrap();
        assert_eq!(p.session.commands().shortcuts.len(), 1, "kept the last good list for {body}");
    }
    let p = signed_in(vec![Ok((200, r#"{"commands":[]}"#))]);
    p.session.refresh_commands().unwrap();
    assert_eq!(p.session.commands().shortcuts.len(), 21, "no good list yet, so the built-in one");
}

#[test]
fn offline_the_last_list_still_opens() {
    let p = signed_in(vec![Ok((200, LIST)), Err(AnnieError::Offline)]);
    p.session.refresh_commands().unwrap();
    assert_eq!(p.session.refresh_commands(), Err(AnnieError::Offline));
    assert_eq!(p.session.commands().shortcuts.len(), 1);
}

#[test]
fn an_older_servers_list_is_ignored() {
    let old = r#"{"commands":[{"command":"brief","description":"x"}],"tags":[{"tag":"urgent"}]}"#;
    let p = signed_in(vec![Ok((200, old))]);
    p.session.refresh_commands().unwrap();
    assert_eq!(p.session.commands().shortcuts.len(), 21);
}
