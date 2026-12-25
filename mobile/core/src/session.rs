//! Who is using the app: nobody yet, a guest, or someone signed in with Google.
//!
//! The browser does the Google part. This module starts it, turns the link that comes back into
//! tokens, and renews the access token when the server says it has expired.

use std::sync::{Arc, Mutex, MutexGuard};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD as B64};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use sha2::{Digest, Sha256};

use crate::chat::Saved as SavedChat;
use crate::http::{Auth, Http, Request, Response, UreqHttp};

const CALLBACK: &str = "annie://auth/callback?";

/// A place to keep text between launches. The app encrypts it with a key held by Android.
#[uniffi::export(with_foreign)]
pub trait SecureStore: Send + Sync {
    fn load(&self) -> Option<String>;
    /// Replaces what was saved. `None` erases it.
    fn save(&self, value: Option<String>);
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, uniffi::Record)]
pub struct User {
    pub id: String,
    pub name: Option<String>,
    pub email: String,
}

#[derive(Debug, Clone, PartialEq, uniffi::Enum)]
pub enum Account {
    Nobody,
    Guest,
    SignedIn { user: User },
}

#[derive(Debug, Clone, PartialEq, thiserror::Error, uniffi::Error)]
pub enum AnnieError {
    #[error("sign-in was cancelled")]
    Cancelled,
    #[error("sign-in did not finish")]
    SignInFailed,
    #[error("signed out")]
    SignedOut,
    #[error("no connection")]
    Offline,
    /// The server said no, and why, in words meant for people.
    #[error("{reason}")]
    Refused { reason: String },
    #[error("the server had a problem ({status})")]
    Server { status: u16 },
}

/// What survives a restart. The access token doesn't: it lasts 15 minutes and is easy to renew.
#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct SavedSession {
    /// Proof that this app started the sign-in that comes back. Kept because Android may close
    /// the app while the browser is open.
    verifier: Option<String>,
    refresh_token: Option<String>,
    user: Option<User>,
    guest_cookie: Option<String>,
}

#[derive(Deserialize)]
struct Tokens {
    access_token: String,
    refresh_token: String,
    user: User,
}

struct State {
    saved: SavedSession,
    access_token: Option<String>,
}

#[derive(uniffi::Object)]
pub struct Session {
    base_url: String,
    http: Box<dyn Http>,
    store: Arc<dyn SecureStore>,
    cache: Arc<dyn SecureStore>,
    /// Held only for a moment, never during a request, so the screen can always ask who is signed in.
    state: Mutex<State>,
    /// Held while tokens are being requested, so requests that fail together share one renewal.
    renewing: Mutex<()>,
    pub(crate) chat: Mutex<SavedChat>,
    /// Held while a message is on its way, so messages arrive in the order they were written.
    pub(crate) sending: Mutex<()>,
}

pub(crate) fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

#[uniffi::export]
impl Session {
    /// `store` keeps the sign-in, `cache` keeps messages and screens for when there's no connection.
    #[uniffi::constructor]
    pub fn new(base_url: String, store: Arc<dyn SecureStore>, cache: Arc<dyn SecureStore>) -> Arc<Self> {
        Arc::new(Self::with_http(base_url, store, cache, Box::new(UreqHttp::new())))
    }

    /// Who is using this phone, without using the network.
    pub fn account(&self) -> Account {
        let state = lock(&self.state);
        match (&state.saved.user, &state.saved.guest_cookie) {
            (Some(user), _) => Account::SignedIn { user: user.clone() },
            (None, Some(_)) => Account::Guest,
            (None, None) => Account::Nobody,
        }
    }

    /// Starts using Annie without signing in. Guests get their own private space, as on the web.
    /// Call off the main thread.
    pub fn start_guest(&self) -> Result<(), AnnieError> {
        let res = self.raw("GET", "/api/me", &Auth::None, None)?;
        let cookie = res.cookie.ok_or(AnnieError::Server { status: res.status })?;
        let mut state = lock(&self.state);
        if state.saved.user.is_none() {
            state.saved.guest_cookie = Some(cookie);
            self.persist(&state);
        }
        Ok(())
    }

    /// Starts a sign-in and returns the page to open in the browser.
    pub fn begin_sign_in(&self) -> String {
        let mut bytes = [0u8; 32];
        getrandom::fill(&mut bytes).expect("the system random source works");
        let verifier = B64.encode(bytes);
        let challenge = B64.encode(Sha256::digest(&verifier));
        let mut state = lock(&self.state);
        state.saved.verifier = Some(verifier);
        self.persist(&state);
        format!("{}/auth/google?client=android&code_challenge={challenge}", self.base_url)
    }

    /// Finishes a sign-in from the `annie://auth/callback` link. Call off the main thread.
    pub fn finish_sign_in(&self, callback: String) -> Result<User, AnnieError> {
        let _turn = lock(&self.renewing);
        // No sign-in in progress means someone else opened this link: leave everything as it is.
        let verifier = lock(&self.state).saved.verifier.clone().ok_or(AnnieError::SignInFailed)?;
        let query = callback.strip_prefix(CALLBACK).unwrap_or_default();
        let param = |key: &str| query.split('&').find_map(|p| p.strip_prefix(key)?.strip_prefix('='));

        let result = match (param("code"), param("error")) {
            (Some(code), _) => self.request_tokens(
                &serde_json::json!({ "grant_type": "authorization_code", "code": code, "code_verifier": verifier }),
            ),
            (None, Some("cancelled")) => Err(AnnieError::Cancelled),
            _ => Err(AnnieError::SignInFailed),
        };

        let mut state = lock(&self.state);
        // Signed out, or started again, while the answer was on its way.
        if state.saved.verifier.as_ref() != Some(&verifier) {
            return Err(AnnieError::SignInFailed);
        }
        match result {
            Ok(tokens) => {
                // What a guest, or another account, saw on this phone stays with them.
                if state.saved.user.as_ref().map(|u| &u.id) != Some(&tokens.user.id) {
                    self.forget_chat();
                }
                Ok(self.accept(&mut state, tokens))
            }
            // The code may never have reached the server, so the same link can be tried again.
            Err(AnnieError::Offline) => Err(AnnieError::Offline),
            Err(e) => {
                state.saved.verifier = None;
                self.persist(&state);
                Err(if e == AnnieError::SignedOut { AnnieError::SignInFailed } else { e })
            }
        }
    }

    /// Finishes connecting GitHub from the link it came back with. Returns GitHub's page for picking
    /// repositories when none are picked yet. Call off the main thread.
    pub fn finish_connect(&self, callback: String) -> Result<Option<String>, AnnieError> {
        let query = callback.strip_prefix(CALLBACK).unwrap_or_default();
        let param = |key: &str| query.split('&').find_map(|p| p.strip_prefix(key)?.strip_prefix('='));
        let (Some(code), Some(state)) = (param("code"), param("state")) else { return Err(AnnieError::Cancelled) };
        // The server only accepts this from the account that started it.
        let body = serde_json::json!({ "code": code, "state": state }).to_string();
        let done: serde_json::Value = parse(&self.request("POST", "/api/github/finish", Some(&body))?)?;
        Ok(done["next"].as_str().and_then(crate::ui::web_link))
    }

    /// Asks the server who is signed in, which also proves the sign-in still works.
    /// Call off the main thread.
    pub fn refresh_account(&self) -> Result<Account, AnnieError> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Me {
            user_id: String,
            name: Option<String>,
            email: Option<String>,
        }
        let res = self.request("GET", "/api/me", None)?;
        let me: Me = parse(&res)?;
        {
            let mut state = lock(&self.state);
            if state.saved.refresh_token.is_some() {
                state.saved.user = Some(User { id: me.user_id, name: me.name, email: me.email.unwrap_or_default() });
                self.persist(&state);
            } else if let Some(cookie) = res.cookie.filter(|_| state.saved.guest_cookie.is_some()) {
                // Guest sessions last a week. The server has just started a new, empty one.
                state.saved.guest_cookie = Some(cookie);
                self.persist(&state);
                drop(state);
                self.forget_chat();
            }
        }
        Ok(self.account())
    }

    /// Tells the server which phone to send this person's notifications to. Safe to repeat.
    /// Call off the main thread, once someone is using the app (guest or signed in).
    pub fn register_push(&self, token: String) -> Result<(), AnnieError> {
        let body = serde_json::json!({ "token": token }).to_string();
        let res = self.request("POST", "/api/app/push-token", Some(&body))?;
        if res.status / 100 == 2 { Ok(()) } else { Err(AnnieError::Server { status: res.status }) }
    }

    /// Stops this phone getting the current person's notifications. Call before signing out, while the
    /// server still knows who is asking. Failing is fine: the next person to register takes the phone over.
    pub fn unregister_push(&self, token: String) {
        let body = serde_json::json!({ "token": token }).to_string();
        let _ = self.request("DELETE", "/api/app/push-token", Some(&body));
    }

    /// Signs out here at once, then tells the server. Call off the main thread.
    pub fn sign_out(&self) {
        let token = {
            let mut state = lock(&self.state);
            state.access_token = None;
            let token = std::mem::take(&mut state.saved).refresh_token;
            self.store.save(None);
            token
        };
        self.forget_chat();
        if let Some(token) = token {
            // If this doesn't arrive, the server ends the session on its own after 60 unused days.
            let body = serde_json::json!({ "refresh_token": token }).to_string();
            let _ = self.raw("POST", "/auth/token/revoke", &Auth::None, Some(&body));
        }
    }
}

impl Session {
    pub(crate) fn with_http(base_url: String, store: Arc<dyn SecureStore>, cache: Arc<dyn SecureStore>, http: Box<dyn Http>) -> Self {
        // Unreadable data (a lost key, an older format) means starting again, not a crash.
        fn read<T: DeserializeOwned + Default>(store: &Arc<dyn SecureStore>) -> T {
            store.load().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
        }
        Self {
            state: Mutex::new(State { saved: read(&store), access_token: None }),
            chat: Mutex::new(read(&cache)),
            renewing: Mutex::new(()),
            sending: Mutex::new(()),
            base_url,
            http,
            store,
            cache,
        }
    }

    /// A request as whoever is using the app.
    pub(crate) fn request(&self, method: &str, path: &str, json: Option<&str>) -> Result<Response, AnnieError> {
        self.with_auth(|auth| self.raw(method, path, auth, json))
    }

    /// Sends a body that is not JSON, such as files. Renews the access token once like any request.
    pub(crate) fn upload(&self, path: &str, kind: &str, body: &[u8]) -> Result<Response, AnnieError> {
        let url = format!("{}{path}", self.base_url);
        self.with_auth(|auth| self.http.send(&Request { method: "POST", url: &url, auth, json: None, raw: Some((kind, body)) }))
    }

    pub(crate) fn stream(&self, path: &str, json: &str, on_line: &mut dyn FnMut(&str)) -> Result<Response, AnnieError> {
        let url = format!("{}{path}", self.base_url);
        self.with_auth(|auth| self.http.stream(&Request { method: "POST", url: &url, auth, json: Some(json), raw: None }, on_line))
    }

    /// Renews the access token once if the server no longer accepts it.
    fn with_auth(&self, mut send: impl FnMut(&Auth) -> Result<Response, AnnieError>) -> Result<Response, AnnieError> {
        let auth = self.auth(None)?;
        let res = send(&auth)?;
        match auth {
            Auth::Bearer(token) if res.status == 401 => send(&self.auth(Some(&token))?),
            _ => Ok(res),
        }
    }

    /// The current access token, renewed if there is none or it is the `rejected` one; or the guest's cookie.
    fn auth(&self, rejected: Option<&str>) -> Result<Auth, AnnieError> {
        let _turn = lock(&self.renewing);
        let refresh = {
            let state = lock(&self.state);
            if let Some(token) = state.access_token.as_deref().filter(|t| Some(*t) != rejected) {
                return Ok(Auth::Bearer(token.to_string()));
            }
            match (&state.saved.refresh_token, &state.saved.guest_cookie) {
                (Some(token), _) => token.clone(),
                (None, Some(cookie)) => return Ok(Auth::Cookie(cookie.clone())),
                (None, None) => return Err(AnnieError::SignedOut),
            }
        };
        let result = self.request_tokens(&serde_json::json!({ "grant_type": "refresh_token", "refresh_token": refresh }));

        let mut state = lock(&self.state);
        // Signed out while the answer was on its way: don't bring the sign-in back.
        if state.saved.refresh_token.as_ref() != Some(&refresh) {
            return Err(AnnieError::SignedOut);
        }
        match result {
            Ok(tokens) => {
                let access = tokens.access_token.clone();
                self.accept(&mut state, tokens);
                Ok(Auth::Bearer(access))
            }
            Err(AnnieError::SignedOut) => {
                state.saved = SavedSession::default();
                state.access_token = None;
                self.store.save(None);
                drop(state);
                self.forget_chat();
                Err(AnnieError::SignedOut)
            }
            // Offline or a server fault says nothing about the sign-in, so keep it.
            Err(e) => Err(e),
        }
    }

    fn request_tokens(&self, body: &serde_json::Value) -> Result<Tokens, AnnieError> {
        let res = self.raw("POST", "/auth/token", &Auth::None, Some(&body.to_string()))?;
        if res.status == 400 { Err(AnnieError::SignedOut) } else { parse(&res) }
    }

    fn accept(&self, state: &mut State, tokens: Tokens) -> User {
        state.access_token = Some(tokens.access_token);
        state.saved = SavedSession { refresh_token: Some(tokens.refresh_token), user: Some(tokens.user.clone()), ..SavedSession::default() };
        self.persist(state);
        tokens.user
    }

    fn persist(&self, state: &State) {
        self.store.save(Some(serde_json::to_string(&state.saved).expect("plain data serializes")));
    }

    pub(crate) fn persist_chat(&self, chat: &SavedChat) {
        self.cache.save(Some(serde_json::to_string(chat).expect("plain data serializes")));
    }

    fn forget_chat(&self) {
        let mut chat = lock(&self.chat);
        let owner = chat.owner + 1;
        *chat = SavedChat::default();
        chat.owner = owner;
        self.cache.save(None);
    }

    fn raw(&self, method: &str, path: &str, auth: &Auth, json: Option<&str>) -> Result<Response, AnnieError> {
        self.http.send(&Request { method, url: &format!("{}{path}", self.base_url), auth, json, raw: None })
    }
}

/// Reads a good answer, or turns a bad one into an error that says why.
pub(crate) fn parse<T: DeserializeOwned>(res: &Response) -> Result<T, AnnieError> {
    #[derive(Deserialize)]
    struct Problem {
        error: String,
    }
    match res.status {
        200 => serde_json::from_str(&res.body).map_err(|_| AnnieError::Server { status: 200 }),
        status @ (401 | 500..) => Err(AnnieError::Server { status }),
        status => Err(serde_json::from_str::<Problem>(&res.body)
            .map_or(AnnieError::Server { status }, |p| AnnieError::Refused { reason: p.error })),
    }
}

#[cfg(test)]
#[path = "session_tests.rs"]
pub(crate) mod tests;
