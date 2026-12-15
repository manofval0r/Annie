use std::collections::VecDeque;

use super::*;

#[derive(Default)]
struct MemoryStore(Mutex<Option<String>>);
impl SecureStore for MemoryStore {
    fn load(&self) -> Option<String> {
        self.0.lock().unwrap().clone()
    }
    fn save(&self, value: Option<String>) {
        *self.0.lock().unwrap() = value;
    }
}

type Reply = Result<(u16, &'static str), AnnieError>;

/// Answers in order and remembers what was asked as `METHOD path bearer body`.
#[derive(Clone, Default)]
struct FakeHttp {
    replies: Arc<Mutex<VecDeque<Reply>>>,
    seen: Arc<Mutex<Vec<String>>>,
}
impl FakeHttp {
    fn answer(&self, line: String) -> Result<Response, AnnieError> {
        self.seen.lock().unwrap().push(line.replace("https://annie.test", ""));
        let reply = self.replies.lock().unwrap().pop_front().expect("an unexpected request");
        reply.map(|(status, body)| Response { status, body: body.into() })
    }
}
impl Http for FakeHttp {
    fn get(&self, url: &str, bearer: Option<&str>) -> Result<Response, AnnieError> {
        self.answer(format!("GET {url} {}", bearer.unwrap_or("-")))
    }
    fn post(&self, url: &str, bearer: Option<&str>, json: &str) -> Result<Response, AnnieError> {
        self.answer(format!("POST {url} {} {json}", bearer.unwrap_or("-")))
    }
}

const FIRST: &str = r#"{"access_token":"at1","token_type":"Bearer","expires_in":900,"refresh_token":"rt1","user":{"id":"usr-ada","name":"Ada","email":"ada@example.com"}}"#;
const SECOND: &str = r#"{"access_token":"at2","token_type":"Bearer","expires_in":900,"refresh_token":"rt2","user":{"id":"usr-ada","name":"Ada","email":"ada@example.com"}}"#;
const ME: &str = r#"{"userId":"usr-ada","authenticated":true,"name":"Ada L","email":"ada@example.com"}"#;
const EXPIRED: Reply = Ok((401, r#"{"error":"invalid_token"}"#));
const REFUSED: Reply = Ok((400, r#"{"error":"invalid_grant"}"#));

struct Phone {
    http: FakeHttp,
    store: Arc<MemoryStore>,
    session: Session,
}

fn phone(replies: Vec<Reply>) -> Phone {
    open(Arc::default(), replies)
}

/// Opens the app on whatever the store holds, as a restart would.
fn open(store: Arc<MemoryStore>, replies: Vec<Reply>) -> Phone {
    let http = FakeHttp { replies: Arc::new(Mutex::new(replies.into())), ..Default::default() };
    let session = Session::with_http("https://annie.test".into(), store.clone(), Box::new(http.clone()));
    Phone { http, store, session }
}

fn signed_in(mut replies: Vec<Reply>) -> Phone {
    replies.insert(0, Ok((200, FIRST)));
    let p = phone(replies);
    p.session.begin_sign_in();
    p.session.finish_sign_in("annie://auth/callback?code=c1".into()).unwrap();
    p.http.seen.lock().unwrap().clear();
    p
}

fn seen(p: &Phone) -> Vec<String> {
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
    assert_eq!(p.session.current_user(), Some(user));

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
    let after = open(before.store.clone(), vec![Ok((200, FIRST))]);
    assert!(after.session.finish_sign_in("annie://auth/callback?code=c1".into()).is_ok());
}

#[test]
fn ignores_a_link_it_did_not_ask_for() {
    let p = signed_in(vec![]);
    let link = "annie://auth/callback?code=someone-elses";
    assert_eq!(p.session.finish_sign_in(link.into()), Err(AnnieError::SignInFailed));
    assert!(p.session.current_user().is_some());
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
        assert_eq!(p.session.current_user(), None);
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
    let p = open(store, vec![Ok((200, SECOND)), Ok((200, ME))]);
    assert_eq!(p.session.current_user().unwrap().name.as_deref(), Some("Ada"));
    assert_eq!(p.session.refresh_user().unwrap().name.as_deref(), Some("Ada L"));
    let seen = seen(&p);
    assert!(seen[0].contains("\"refresh_token\":\"rt1\""), "{seen:?}");
    assert_eq!(seen[1], "GET /api/me at2");
    assert!(p.store.load().unwrap().contains("rt2"));
}

#[test]
fn renews_once_when_the_token_has_expired() {
    let p = signed_in(vec![EXPIRED, Ok((200, SECOND)), Ok((200, ME))]);
    assert!(p.session.refresh_user().is_ok());
    let seen = seen(&p);
    assert_eq!((seen[0].as_str(), seen[2].as_str()), ("GET /api/me at1", "GET /api/me at2"));
}

#[test]
fn does_not_loop_when_the_new_token_is_refused_too() {
    let p = signed_in(vec![EXPIRED, Ok((200, SECOND)), EXPIRED]);
    assert_eq!(p.session.refresh_user(), Err(AnnieError::Server { status: 401 }));
}

#[test]
fn being_offline_does_not_sign_anyone_out() {
    for fault in [Err(AnnieError::Offline), Ok((503, "busy"))] {
        let p = open(signed_in(vec![]).store, vec![fault]);
        assert!(p.session.refresh_user().is_err());
        assert!(p.session.current_user().is_some());
        assert!(p.store.load().unwrap().contains("rt1"));
    }
}

#[test]
fn a_session_ended_by_the_server_is_erased() {
    let p = open(signed_in(vec![]).store, vec![REFUSED]);
    assert_eq!(p.session.refresh_user(), Err(AnnieError::SignedOut));
    assert_eq!(p.session.current_user(), None);
    assert_eq!(p.store.load(), None);
}

#[test]
fn signing_out_works_offline_and_tells_the_server() {
    let p = signed_in(vec![Err(AnnieError::Offline)]);
    p.session.sign_out();
    assert_eq!(p.store.load(), None);
    assert_eq!(p.session.current_user(), None);
    assert_eq!(seen(&p), [r#"POST /auth/token/revoke - {"refresh_token":"rt1"}"#]);
    assert_eq!(p.session.refresh_user(), Err(AnnieError::SignedOut));
}

#[test]
fn unreadable_saved_data_means_signing_in_again() {
    let store = Arc::new(MemoryStore(Mutex::new(Some("not json".into()))));
    assert_eq!(open(store, vec![]).session.current_user(), None);
}

/// A server whose answer to the first request waits until the test lets it go.
struct SlowHttp {
    asked: std::sync::mpsc::Sender<()>,
    go: Mutex<std::sync::mpsc::Receiver<()>>,
}
impl Http for SlowHttp {
    fn get(&self, _: &str, _: Option<&str>) -> Result<Response, AnnieError> {
        Ok(Response { status: 200, body: ME.into() })
    }
    fn post(&self, url: &str, _: Option<&str>, _: &str) -> Result<Response, AnnieError> {
        if url.ends_with("/auth/token") {
            self.asked.send(()).unwrap();
            self.go.lock().unwrap().recv().unwrap();
        }
        Ok(Response { status: 200, body: SECOND.into() })
    }
}

#[test]
fn the_screen_never_waits_for_the_network_and_signing_out_wins() {
    let store = signed_in(vec![]).store;
    let (asked_tx, asked) = std::sync::mpsc::channel();
    let (go_tx, go) = std::sync::mpsc::channel();
    let http = SlowHttp { asked: asked_tx, go: Mutex::new(go) };
    let session = Session::with_http("https://annie.test".into(), store.clone(), Box::new(http));
    std::thread::scope(|s| {
        let renewal = s.spawn(|| session.refresh_user());
        asked.recv().unwrap();
        assert!(session.current_user().is_some());
        session.sign_out();
        go_tx.send(()).unwrap();
        assert_eq!(renewal.join().unwrap(), Err(AnnieError::SignedOut));
    });
    assert_eq!(session.current_user(), None);
    assert_eq!(store.load(), None);
}
