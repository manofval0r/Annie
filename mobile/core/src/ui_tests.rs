use super::*;

fn sent(b: &Button) -> &str {
    match &b.action {
        Action::Send { text } | Action::Draft { text } => text,
        other => panic!("expected text, got {other:?}"),
    }
}

#[test]
fn every_card_the_server_sends_is_drawn() {
    for (kind, extra) in [
        ("connect", json!({})), ("todo", json!({ "list": "shopping" })), ("calendar", json!({})), ("emails", json!({})), ("briefing", json!({})), ("news_prefs", json!({})),
        ("browser", json!({})), ("a2a", json!({})), ("watcher", json!({})), ("plan", json!({})), ("search", json!({})),
        ("currency", json!({ "amount": 1, "converted": 2 })), ("email_detail", json!({})), ("email_draft", json!({})),
        ("subscriptions", json!({})), ("automation", json!({})), ("weather", json!({})), ("web_booking", json!({})),
    ] {
        let mut v = extra;
        v["type"] = kind.into();
        assert!(card(&v).is_some(), "{kind} with nothing else in it");
    }
    assert_eq!(card(&json!({ "type": "hologram" })), None);
    assert_eq!(card(&json!(null)), None);
}

#[test]
fn an_email_draft_asks_before_sending() {
    let c = card(&json!({ "type": "email_draft", "approvalId": "apr-1a2b3c", "to": "bo@example.com", "subject": "Lease", "body": "Hi" })).unwrap();
    assert!(c.approval);
    assert_eq!(c.title, "Send this email?");
    assert_eq!((c.meta.as_str(), c.status.as_str()), ("To bo@example.com", "Needs your OK"));
    assert_eq!(c.buttons.iter().map(sent).collect::<Vec<_>>(), ["YES apr-1a2b3c", "NO apr-1a2b3c"]);
    assert!(c.buttons.iter().all(|b| is_decision(sent(b))));
}

#[test]
fn a_booking_offers_free_seats_until_one_is_held() {
    let mut v = json!({ "type": "a2a", "venueName": "Nova", "slotLabel": "8pm", "seatGrid": [
        { "id": "E1", "status": "taken" }, { "id": "E2", "status": "available" },
    ] });
    let c = card(&v).unwrap();
    assert_eq!(c.buttons.iter().map(sent).collect::<Vec<_>>(), ["Hold seat E2 for Nova"]);
    assert!(!c.approval);
    v["approvalId"] = "apr-9".into();
    assert!(card(&v).unwrap().approval);
}

#[test]
fn only_real_decisions_count_as_decisions() {
    assert!(is_decision("YES apr-1a2b3c"));
    assert!(is_decision(" no  APR-1a2b3c "));
    for text in ["yes", "Yes please", "No thanks apr-1", "YES disconnect", ""] {
        assert!(!is_decision(text), "{text}");
    }
}

#[test]
fn links_from_the_web_cannot_open_anything_else() {
    for bad in ["javascript:alert(1)", "intent://x#Intent;end", "file:///data", "tel:123", "https://", "https://a b", "annie://auth/callback?code=x"] {
        assert_eq!(open("Open", bad), None, "{bad}");
    }
    assert!(open("Open", " https://example.com/a?b=c ").is_some());
    let c = card(&json!({ "type": "connect", "ctaLabel": "Go", "actionUrl": "javascript:alert(1)" })).unwrap();
    assert!(c.buttons.is_empty());
    let c = card(&json!({ "type": "connect", "ctaLabel": "Connect", "actionUrl": "/auth/google?returnTo=chat" })).unwrap();
    assert_eq!(c.buttons[0].action, Action::SignIn);
}

#[test]
fn money_reads_like_money() {
    for (amount, want) in [(0.0, "0 NGN"), (5.5, "5.50 NGN"), (1234567.891, "1,234,567.89 NGN"), (-1200.0, "-1,200 NGN"), (999.999, "1,000 NGN"), (-0.5, "-0.50 NGN")] {
        assert_eq!(money(amount, "NGN"), want);
    }
}

#[test]
fn autopilot_puts_decisions_first_and_hides_finished_things() {
    let sections = autopilot(&json!({
        "reminders": [
            { "id": "r1", "title": "Call mum", "eventAt": "2026-12-16T17:00:00Z", "status": "scheduled" },
            { "id": "r2", "title": "Old", "status": "sent" },
        ],
        "pendingApprovals": [{ "id": "apr-1", "summary": "Send email to Bo: Lease" }],
        "peerProposals": [{ "id": "p1", "title": "Lunch", "state": "confirmed" }],
        "automations": [{ "id": "a/1", "title": "Rent", "status": "paused", "nextRunAt": "2026-12-20T08:00:00Z" }],
    }));
    let titles: Vec<&str> = sections.iter().map(|s| s.title.as_str()).collect();
    assert_eq!(titles, ["Waiting for your OK", "Reminders", "Automations"]);
    assert_eq!(sections[1].rows.len(), 1);

    let rent = &sections[2].rows[0];
    assert_eq!((rent.detail.as_str(), &rent.at), ("Paused", &None));
    assert_eq!(rent.buttons[0].label, "Resume");
    assert!(matches!(&rent.buttons[2], Button { confirm: Some(_), action: Action::Call { path, .. }, .. } if path == "/api/automations/a%2F1"));
}

#[test]
fn a_plan_can_only_be_answered_by_the_side_still_deciding() {
    let plan = |role: &str, guest: &str| {
        let v = json!({ "peerProposals": [{ "id": "p", "title": "Lunch", "role": role, "hostStatus": "approved", "guestStatus": guest, "state": "pending_guest" }] });
        autopilot(&v)[0].rows[0].buttons.len()
    };
    assert_eq!(plan("guest", "pending"), 2);
    assert_eq!(plan("host", "pending"), 0);
    assert_eq!(plan("guest", "approved"), 0);
}

#[test]
fn an_empty_autopilot_shows_how_to_start() {
    assert_eq!(autopilot(&json!({}))[0].buttons.len(), 3);
}

#[test]
fn integrations_survive_parts_that_failed_to_load() {
    let sections = integrations(&json!({}));
    assert_eq!(sections.len(), 7);
    assert_eq!(sections[0].rows[0].buttons[0].label, "Connect");
}

#[test]
fn integrations_show_what_is_connected() {
    let sections = integrations(&json!({
        "connections": { "connections": [{ "provider": "google_gmail" }, { "provider": "github" }], "discordConfigured": true },
        "digest": { "preferences": [{ "section": "holiday", "muted": 1 }] },
        "quiet": { "quietEnabled": true, "quietStart": 0, "quietEnd": 7, "timezone": "Africa/Lagos" },
    }));
    let labels: Vec<&str> = sections[0].rows.iter().map(|r| r.buttons[0].label.as_str()).collect();
    assert_eq!(labels, ["Reconnect", "Disconnect", "Connect", "Disconnect", "Connect"]);
    let prefs = &sections[5].rows;
    assert_eq!(prefs[0].detail, "0:00 to 7:00");
    assert_eq!((prefs[4].detail.as_str(), prefs[4].buttons[0].label.as_str()), ("Hidden", "Show"));
}

#[test]
fn activity_groups_steps_by_request_in_order() {
    let sections = activity(&json!({ "events": [
        { "runId": "r2", "type": "reply", "summary": "Done" },
        { "runId": "r1", "type": "reply", "summary": "Hi" },
        { "runId": "r2", "type": "ingress", "summary": "Got it" },
    ] }));
    assert_eq!(sections.len(), 2);
    assert_eq!(sections[0].rows.iter().map(|r| r.title.as_str()).collect::<Vec<_>>(), ["Ingress", "Reply"]);
}

#[test]
fn outcomes_say_what_happened() {
    let link = outcome("/api/link-code", &json!({ "linkCode": "LINK-123456" }), "");
    assert_eq!(link.open.as_deref(), Some("https://t.me/nianniebot?start=LINK-123456"));
    assert_eq!(outcome("/api/runs/r/verify", &json!({ "valid": true, "count": 4 }), "").message, "Not altered: all 4 steps check out");
    assert_eq!(outcome("/api/runs/r/verify", &json!({ "valid": false }), "").message, "This record has been altered");
    assert_eq!(outcome("/api/expenses/sync-gmail", &json!({ "added": 1 }), "").message, "Added 1 receipt");
    assert_eq!(outcome("/api/places", &json!({ "ok": true }), "Saved").message, "Saved");
}

#[test]
fn weather_is_a_figure_with_the_rain_chance() {
    let c = card(&json!({ "type": "weather", "place": "Lagos", "tempC": 31, "rainProbability": 60, "summary": "likely rain", "uvIndex": 8, "airNote": "Poor air" })).unwrap();
    assert_eq!(c.title, "Lagos");
    assert_eq!(c.figure, "31°C");
    assert!(c.note.contains("60% chance of rain"));
    assert!(c.rows.iter().any(|r| r.title == "UV index" && r.detail == "8"));
    assert!(c.rows.iter().any(|r| r.title == "Air" && r.detail == "Poor air"));
    let bare = card(&json!({ "type": "weather", "place": "Kano", "tempC": 22, "rainProbability": 0, "summary": "mostly dry" })).unwrap();
    assert!(bare.rows.is_empty());
}

#[test]
fn a_website_booking_shows_its_steps_and_only_offers_the_pay_page_to_the_person() {
    let v = json!({ "type": "web_booking", "cinemaName": "Genesis Cinemas", "state": "paying", "amount": "₦7,000",
        "message": "I got to the pay page and stopped.", "payUrl": "https://genesis.example/pay",
        "steps": [{ "text": "Opened genesis.example", "done": true }, { "text": "Waiting for your OK to pay", "done": false }] });
    let c = card(&v).unwrap();
    assert_eq!(c.title, "Genesis Cinemas");
    assert_eq!(c.figure, "₦7,000");
    assert_eq!(c.rows.len(), 2);
    assert_eq!(c.rows[0].detail, "Done");
    assert_eq!(c.rows[1].detail, "Waiting");
    assert!(c.buttons.iter().any(|b| matches!(&b.action, Action::Open { url } if url == "https://genesis.example/pay")));
    assert!(!c.approval, "paying is the person's own act, never an approval Annie acts on");
    let javascript = json!({ "type": "web_booking", "state": "paying", "payUrl": "javascript:alert(1)", "steps": [] });
    assert!(card(&javascript).unwrap().buttons.is_empty());
    let booked = card(&json!({ "type": "web_booking", "state": "booked", "confirmation": "GEN48213", "steps": [] })).unwrap();
    assert_eq!(booked.figure, "GEN48213");
}

#[test]
fn a_demo_booking_says_nothing_was_booked_and_offers_no_seats() {
    let c = card(&json!({ "type": "a2a", "simulated": true, "venueName": "Grand Cinema", "slotLabel": "8pm",
        "slots": ["8pm"], "seatGrid": [{ "id": "E2", "status": "available" }] })).unwrap();
    assert!(c.note.contains("Nothing was held or booked"));
    assert!(c.buttons.is_empty());
    assert!(!c.approval);
}

#[test]
fn a_watched_page_shows_was_and_now_and_when_it_was_checked() {
    let c = card(&json!({ "type": "watcher", "domain": "shop.example", "label": "Shoes", "url": "https://shop.example/x",
        "changed": true, "was": "Price: 12,000", "now": "Price: 10,500", "lastCheckedAt": "2026-12-17T10:00:00Z" })).unwrap();
    assert!(c.rows.iter().any(|r| r.title == "Was" && r.detail == "Price: 12,000"));
    assert!(c.rows.iter().any(|r| r.title == "Now" && r.detail == "Price: 10,500"));
    let checked = c.rows.iter().find(|r| r.title == "Last checked").unwrap();
    assert_eq!(checked.at.as_deref(), Some("2026-12-17T10:00:00Z"));
}

#[test]
fn a_card_carries_its_kind_and_the_brief_puts_counts_in_tiles() {
    let c = card(&json!({ "type": "briefing", "unreadCount": 5, "monthlySpendUsd": 42.5 })).unwrap();
    assert_eq!(c.kind, "briefing");
    assert_eq!(c.tiles.len(), 2);
    assert_eq!(c.tiles[0].title, "5 unread");
    assert_eq!(c.buttons[0].label, "Plan my day");
}

#[test]
fn a_conversion_reads_from_one_currency_to_the_other() {
    let c = card(&json!({ "type": "currency", "from": "USD", "to": "NGN", "amount": 100, "converted": 154000, "rate": 1540 })).unwrap();
    assert_eq!(c.title, "USD to NGN");
    assert!(c.note.starts_with("for "));
}

#[test]
fn a_browser_handed_over_offers_the_way_back_and_never_watches_the_private_link() {
    let c = card(&json!({ "type": "browser", "takeover": true, "url": "https://anny-bre.pages.dev/api/browser/ab", "domain": "flix.test" })).unwrap();
    assert_eq!(c.buttons.iter().map(|b| b.label.as_str()).collect::<Vec<_>>(), ["Open my browser", "I'm done"]);
}

#[test]
fn a_tick_keeps_an_item_whole() {
    let c = card(&json!({ "type": "todo", "list": "shopping", "items": ["mac and cheese", "a 6\" pan"], "where": "Google Tasks" })).unwrap();
    assert_eq!((c.title.as_str(), c.meta.as_str(), c.rows.len()), ("Shopping list", "Google Tasks", 2));
    let said = |i: usize| match &c.rows[i].buttons[0].action { Action::Send { text } => text.clone(), a => panic!("{a:?}") };
    assert_eq!(said(0), "Tick off \"mac and cheese\" from my shopping list");
    assert_eq!(said(1), "Tick off \"a 6 pan\" from my shopping list");
}

#[test]
fn slim_cards_never_repeat_the_question() {
    let item = json!({ "id": "1", "subject": "Lease", "from": "Bo", "date": "Mon", "snippet": "Hi" });
    let emails = |label: &str, n: u64| card(&json!({ "type": "emails", "label": label, "unreadCount": n, "items": [item] })).unwrap();
    assert_eq!(emails("Unread", 6).title, "6 unread");
    assert_eq!(emails("", 3).title, "3 emails"); // an agent's finds, read or not
    assert_eq!(emails("From Bo", 2).title, "From Bo");
    assert_eq!(emails("Promotions", 2).title, "Promotions");
    assert_eq!(emails("my design interview", 2).title, "2 emails");
    let first = &emails("", 1).rows[0];
    assert_eq!(first.detail, "Bo\nMon");
    assert!(matches!(&first.buttons[0].action, Action::Send { text } if text == "Open email: Lease"));
    let watching = |label: &str| card(&json!({ "type": "watcher", "domain": "jumia.com", "label": label })).unwrap().note;
    assert_eq!((watching("Watch jumia.com").as_str(), watching("https://jumia.com/ps5 for a drop").as_str(), watching("PS5").as_str()), ("", "", "PS5"));
    let search = card(&json!({ "type": "search", "query": "best suya", "results": [] })).unwrap();
    assert!(!format!("{search:?}").contains("best suya"));
}

#[test]
fn github_opens_its_own_page_once_the_server_has_one() {
    let shown = |v: serde_json::Value| integrations(&v)[0].rows[1].buttons[0].action.clone();
    let url = "https://github.com/login/oauth/authorize?state=s";
    assert_eq!(shown(json!({ "connections": { "connections": [], "githubSignInUrl": url } })), Action::Open { url: url.into() });
    assert!(!matches!(shown(json!({ "connections": { "connections": [] } })), Action::Open { .. }));
}
