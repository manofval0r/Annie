use std::collections::VecDeque;

use super::*;

#[derive(Default)]
pub(crate) struct MemoryStore(Mutex<Option<String>>);
impl SecureStore for MemoryStore {
    fn load(&self) -> Option<String> {
        self.0.lock().unwrap().clone()
    }
    fn save(&self, value: Option<String>) {
        *self.0.lock().unwrap() = value;
    }
}

pub(crate) type Reply = Result<(u16, &'static str), AnnieError>;

/// Answers in order and remembers what was asked as `METHOD path token body`.
#[derive(Clone, Default)]
struct FakeHttp {
    replies: Arc<Mutex<VecDeque<Reply>>>,
    seen: Arc<Mutex<Vec<String>>>,
}
impl Http for FakeHttp {
    fn send(&self, req: &Request) -> Result<Response, AnnieError> {
        let who = match req.auth {
            Auth::None => "-",
            Auth::Bearer(t) | Auth::Cookie(t) => t,
        };
        let body = req.json.map(str::to_string).or_else(|| req.raw.map(|(kind, bytes)| format!("{kind} {}", String::from_utf8_lossy(bytes)))).unwrap_or_default();
        let line = format!("{} {} {who} {body}", req.method, req.url);
        self.seen.lock().unwrap().push(line.replace("https://annie.test", "").trim_end().to_string());
        let (status, body) = self.replies.lock().unwrap().pop_front().expect("an unexpected request")?;
        // A guest's answer starts with the cookie the server set.
        let (cookie, body) = body.split_once('|').map_or((None, body), |(c, b)| (Some(c.to_string()), b));
        Ok(Response { status, body: body.into(), cookie })
    }
    fn stream(&self, req: &Request, on_line: &mut dyn FnMut(&str)) -> Result<Response, AnnieError> {
        let res = self.send(req)?;
        if !res.body.starts_with("event:") {
            return Ok(res);
        }
        res.body.lines().for_each(on_line);
        Ok(Response { status: res.status, ..Response::default() })
    }
}

const FIRST: &str = r#"{"access_token":"at1","token_type":"Bearer","expires_in":900,"refresh_token":"rt1","user":{"id":"usr-ada","name":"Ada","email":"ada@example.com"}}"#;
pub(crate) const SECOND: &str = r#"{"access_token":"at2","token_type":"Bearer","expires_in":900,"refresh_token":"rt2","user":{"id":"usr-ada","name":"Ada","email":"ada@example.com"}}"#;
const ME: &str = r#"{"userId":"usr-ada","authenticated":true,"name":"Ada L","email":"ada@example.com"}"#;
const EXPIRED: Reply = Ok((401, r#"{"error":"invalid_token"}"#));
const REFUSED: Reply = Ok((400, r#"{"error":"invalid_grant"}"#));

pub(crate) struct Phone {
    http: FakeHttp,
    pub store: Arc<MemoryStore>,
    pub cache: Arc<MemoryStore>,
    pub session: Session,
}

fn name(account: Account) -> String {
    match account {
        Account::SignedIn { user } => user.name.unwrap_or_default(),
        other => format!("{other:?}"),
    }
}

fn phone(replies: Vec<Reply>) -> Phone {
    open(Arc::default(), Arc::default(), replies)
}

/// Opens the app on whatever the store holds, as a restart would.
pub(crate) fn open(store: Arc<MemoryStore>, cache: Arc<MemoryStore>, replies: Vec<Reply>) -> Phone {
    let http = FakeHttp { replies: Arc::new(Mutex::new(replies.into())), ..Default::default() };
    let session = Session::with_http("https://annie.test".into(), store.clone(), cache.clone(), Box::new(http.clone()));
    Phone { http, store, cache, session }
}

pub(crate) fn signed_in(mut replies: Vec<Reply>) -> Phone {
    replies.insert(0, Ok((200, FIRST)));
    let p = phone(replies);
    p.session.begin_sign_in();
    p.session.finish_sign_in("annie://auth/callback?code=c1".into()).unwrap();
    p.http.seen.lock().unwrap().clear();
    p
}

pub(crate) fn seen(p: &Phone) -> Vec<String> {
    p.http.seen.lock().unwrap().clone()
}

#[test]
fn signs_in_with_the_verifier_behind_the_challenge() {
    let p = phone(vec![Ok((200, FIRST))]);
    let url = p.session.begin_sign_in();
    let challenge = url.strip_prefix("https://annie.test/auth/google?client=android&code_challenge=").unwrap();
    assert_eq!(challenge.len(), 43);

    let user = p.session.finish_sign_in("annie://auth/callback?code=c1".into()).unwrap();
    assert_eq!(user.name.as_deref(), Some("Ada"));
    assert_eq!(p.session.account(), Account::SignedIn { user });

    let sent = seen(&p).remove(0);
    let body: serde_json::Value = serde_json::from_str(sent.strip_prefix("POST /auth/token - ").unwrap()).unwrap();
    assert_eq!(body["code"], "c1");
    assert_eq!(B64.encode(Sha256::digest(body["code_verifier"].as_str().unwrap())), challenge);
}

#[test]
fn every_sign_in_uses_a_new_challenge() {
    let p = phone(vec![]);
    assert_ne!(p.session.begin_sign_in(), p.session.begin_sign_in());
}

#[test]
fn finishes_even_if_android_closed_the_app_meanwhile() {
    let before = phone(vec![]);
    before.session.begin_sign_in();
    let after = open(before.store.clone(), Arc::default(), vec![Ok((200, FIRST))]);
    assert!(after.session.finish_sign_in("annie://auth/callback?code=c1".into()).is_ok());
}

#[test]
fn ignores_a_link_it_did_not_ask_for() {
    let p = signed_in(vec![]);
    let link = "annie://auth/callback?code=someone-elses";
    assert_eq!(p.session.finish_sign_in(link.into()), Err(AnnieError::SignInFailed));
    assert!(matches!(p.session.account(), Account::SignedIn { .. }));
    assert!(seen(&p).is_empty());
}

#[test]
fn says_why_a_sign_in_stopped() {
    for (link, reply, want) in [
        ("annie://auth/callback?error=cancelled", None, AnnieError::Cancelled),
        ("annie://auth/callback?error=failed", None, AnnieError::SignInFailed),
        ("annie://auth/callback", None, AnnieError::SignInFailed),
        ("annie://auth/callback?code=old", Some(REFUSED), AnnieError::SignInFailed),
        ("annie://auth/callback?code=c", Some(Ok((503, "busy"))), AnnieError::Server { status: 503 }),
    ] {
        let p = phone(reply.into_iter().collect());
        p.session.begin_sign_in();
        assert_eq!(p.session.finish_sign_in(link.into()), Err(want));
        assert_eq!(p.session.account(), Account::Nobody);
    }
}

#[test]
fn can_retry_the_same_link_after_losing_the_connection() {
    let p = phone(vec![Err(AnnieError::Offline), Ok((200, FIRST))]);
    p.session.begin_sign_in();
    let link = || "annie://auth/callback?code=c1".to_string();
    assert_eq!(p.session.finish_sign_in(link()), Err(AnnieError::Offline));
    assert!(p.session.finish_sign_in(link()).is_ok());
}

#[test]
fn stays_signed_in_after_a_restart_and_renews_first() {
    let store = signed_in(vec![]).store;
    let p = open(store, Arc::default(), vec![Ok((200, SECOND)), Ok((200, ME))]);
    assert_eq!(name(p.session.account()), "Ada");
    assert_eq!(name(p.session.refresh_account().unwrap()), "Ada L");
    let seen = seen(&p);
    assert!(seen[0].contains("\"refresh_token\":\"rt1\""), "{seen:?}");
    assert_eq!(seen[1], "GET /api/me at2");
    assert!(p.store.load().unwrap().contains("rt2"));
}

#[test]
fn renews_once_when_the_token_has_expired() {
    let p = signed_in(vec![EXPIRED, Ok((200, SECOND)), Ok((200, ME))]);
    assert!(p.session.refresh_account().is_ok());
    let seen = seen(&p);
    assert_eq!((seen[0].as_str(), seen[2].as_str()), ("GET /api/me at1", "GET /api/me at2"));
}

#[test]
fn does_not_loop_when_the_new_token_is_refused_too() {
    let p = signed_in(vec![EXPIRED, Ok((200, SECOND)), EXPIRED]);
    assert_eq!(p.session.refresh_account(), Err(AnnieError::Server { status: 401 }));
}

#[test]
fn being_offline_does_not_sign_anyone_out() {
    for fault in [Err(AnnieError::Offline), Ok((503, "busy"))] {
        let p = open(signed_in(vec![]).store, Arc::default(), vec![fault]);
        assert!(p.session.refresh_account().is_err());
        assert!(matches!(p.session.account(), Account::SignedIn { .. }));
        assert!(p.store.load().unwrap().contains("rt1"));
    }
}

#[test]
fn a_session_ended_by_the_server_is_erased() {
    let p = open(signed_in(vec![]).store, Arc::default(), vec![REFUSED]);
    assert_eq!(p.session.refresh_account(), Err(AnnieError::SignedOut));
    assert_eq!(p.session.account(), Account::Nobody);
    assert_eq!(p.store.load(), None);
}

#[test]
fn signing_out_works_offline_and_tells_the_server() {
    let p = signed_in(vec![Err(AnnieError::Offline)]);
    p.session.sign_out();
    assert_eq!(p.store.load(), None);
    assert_eq!(p.session.account(), Account::Nobody);
    assert_eq!(seen(&p), [r#"POST /auth/token/revoke - {"refresh_token":"rt1"}"#]);
    assert_eq!(p.session.refresh_account(), Err(AnnieError::SignedOut));
}

#[test]
fn unreadable_saved_data_means_signing_in_again() {
    let store = Arc::new(MemoryStore(Mutex::new(Some("not json".into()))));
    assert_eq!(open(store, Arc::default(), vec![]).session.account(), Account::Nobody);
}

/// A server whose answer to a token request waits until the test lets it go.
struct SlowHttp {
    asked: std::sync::mpsc::Sender<()>,
    go: Mutex<std::sync::mpsc::Receiver<()>>,
}
impl Http for SlowHttp {
    fn send(&self, req: &Request) -> Result<Response, AnnieError> {
        if req.url.ends_with("/auth/token") {
            self.asked.send(()).unwrap();
            self.go.lock().unwrap().recv().unwrap();
        }
        Ok(Response { status: 200, body: SECOND.into(), cookie: None })
    }
    fn stream(&self, _: &Request, _: &mut dyn FnMut(&str)) -> Result<Response, AnnieError> {
        unreachable!()
    }
}

#[test]
fn the_screen_never_waits_for_the_network_and_signing_out_wins() {
    let store = signed_in(vec![]).store;
    let (asked_tx, asked) = std::sync::mpsc::channel();
    let (go_tx, go) = std::sync::mpsc::channel();
    let http = SlowHttp { asked: asked_tx, go: Mutex::new(go) };
    let session = Session::with_http("https://annie.test".into(), store.clone(), Arc::new(MemoryStore::default()), Box::new(http));
    std::thread::scope(|s| {
        let renewal = s.spawn(|| session.refresh_account());
        asked.recv().unwrap();
        assert!(matches!(session.account(), Account::SignedIn { .. }));
        session.sign_out();
        go_tx.send(()).unwrap();
        assert_eq!(renewal.join().unwrap(), Err(AnnieError::SignedOut));
    });
    assert_eq!(session.account(), Account::Nobody);
    assert_eq!(store.load(), None);
}

const GUEST: &str = r#"annie_session=g1|{"userId":"guest-1","authenticated":false,"name":"Guest","email":null}"#;

#[test]
fn a_guest_keeps_one_private_space_and_never_touches_tokens() {
    let p = phone(vec![Ok((200, GUEST)), Ok((200, r#"{"messages":[]}"#))]);
    p.session.start_guest().unwrap();
    p.session.refresh_messages().unwrap();
    assert_eq!(seen(&p), ["GET /api/me -", "GET /api/messages annie_session=g1"]);
    assert_eq!(open(p.store, p.cache, vec![]).session.account(), Account::Guest);
}

#[test]
fn a_guest_whose_week_is_up_starts_afresh() {
    let p = phone(vec![Ok((200, GUEST)), Ok((200, r#"annie_session=g2|{"userId":"guest-2","authenticated":false,"name":"Guest","email":null}"#))]);
    p.session.start_guest().unwrap();
    p.session.write("Hello".into(), "t".into(), "UTC".into()).unwrap();
    assert_eq!(p.session.refresh_account().unwrap(), Account::Guest);
    assert!(p.session.messages().is_empty());
    assert!(p.store.load().unwrap().contains("g2"));
}

#[test]
fn signing_in_or_out_never_shows_one_person_anothers_messages() {
    let p = phone(vec![Ok((200, GUEST)), Ok((200, FIRST)), Ok((200, "{}"))]);
    p.session.start_guest().unwrap();
    p.session.write("Guest secret".into(), "t".into(), "UTC".into()).unwrap();
    p.session.begin_sign_in();
    p.session.finish_sign_in("annie://auth/callback?code=c1".into()).unwrap();
    assert!(p.session.messages().is_empty());
    p.session.write("Ada secret".into(), "t".into(), "UTC".into()).unwrap();
    p.session.sign_out();
    assert!(p.session.messages().is_empty());
    assert_eq!(p.cache.load(), None);
}

#[test]
fn registers_the_phone_for_push_as_whoever_is_signed_in() {
    let p = signed_in(vec![Ok((200, "{}")), Ok((503, "{}"))]);
    p.session.register_push("fcm-token".into()).unwrap();
    assert_eq!(seen(&p), vec![r#"POST /api/app/push-token at1 {"token":"fcm-token"}"#]);
    assert!(matches!(p.session.register_push("fcm-token".into()), Err(AnnieError::Server { status: 503 })));
}

#[test]
fn stops_push_for_the_person_before_they_sign_out() {
    let p = signed_in(vec![Ok((200, "{}"))]);
    p.session.unregister_push("fcm-token".into());
    assert_eq!(seen(&p), vec![r#"DELETE /api/app/push-token at1 {"token":"fcm-token"}"#]);
}

#[test]
fn github_is_finished_by_the_account_that_asked() {
    let p = signed_in(vec![Ok((200, r#"{"ok":true,"next":"https://github.com/apps/a/installations/new"}"#))]);
    let next = p.session.finish_connect("annie://auth/callback?service=github&code=c&state=s.x".into()).unwrap();
    assert_eq!(next.as_deref(), Some("https://github.com/apps/a/installations/new"));
    assert!(seen(&p)[0].starts_with("POST /api/github/finish "));
    assert!(seen(&p)[0].contains(r#""state":"s.x""#));
    assert_eq!(p.session.finish_connect("annie://auth/callback?service=github&error=cancelled".into()), Err(AnnieError::Cancelled));
}
