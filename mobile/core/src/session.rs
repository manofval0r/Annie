//! Signing in with Google, and staying signed in.
//!
//! The browser does the Google part. This module starts it, turns the link that comes back into
//! tokens, and renews the access token when the server says it has expired.

use std::sync::{Arc, Mutex, MutexGuard};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD as B64};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::http::{Http, Response, UreqHttp};

const CALLBACK: &str = "annie://auth/callback?";

/// Where the sign-in is kept between launches. The app encrypts it with a key held by Android.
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

#[derive(Debug, PartialEq, thiserror::Error, uniffi::Error)]
pub enum AnnieError {
    #[error("sign-in was cancelled")]
    Cancelled,
    #[error("sign-in did not finish")]
    SignInFailed,
    #[error("signed out")]
    SignedOut,
    #[error("no connection")]
    Offline,
    #[error("the server had a problem ({status})")]
    Server { status: u16 },
}

/// What survives a restart. The access token doesn't: it lasts 15 minutes and is easy to renew.
#[derive(Default, Serialize, Deserialize)]
struct Saved {
    /// Proof that this app started the sign-in that comes back. Kept because Android may close
    /// the app while the browser is open.
    verifier: Option<String>,
    refresh_token: Option<String>,
    user: Option<User>,
}

#[derive(Deserialize)]
struct Tokens {
    access_token: String,
    refresh_token: String,
    user: User,
}

struct State {
    saved: Saved,
    access_token: Option<String>,
}

#[derive(uniffi::Object)]
pub struct Session {
    base_url: String,
    http: Box<dyn Http>,
    store: Arc<dyn SecureStore>,
    /// Held only for a moment, never during a request, so the screen can always ask who is signed in.
    state: Mutex<State>,
    /// Held while tokens are being requested, so requests that fail together share one renewal.
    renewing: Mutex<()>,
}

#[uniffi::export]
impl Session {
    #[uniffi::constructor]
    pub fn new(base_url: String, store: Arc<dyn SecureStore>) -> Arc<Self> {
        Arc::new(Self::with_http(base_url, store, Box::new(UreqHttp::new())))
    }

    /// Who is signed in on this phone, without using the network.
    pub fn current_user(&self) -> Option<User> {
        self.lock().saved.user.clone()
    }

    /// Starts a sign-in and returns the page to open in the browser.
    pub fn begin_sign_in(&self) -> String {
        let mut bytes = [0u8; 32];
        getrandom::fill(&mut bytes).expect("the system random source works");
        let verifier = B64.encode(bytes);
        let challenge = B64.encode(Sha256::digest(&verifier));
        let mut state = self.lock();
        state.saved.verifier = Some(verifier);
        self.persist(&state);
        format!("{}/auth/google?client=android&code_challenge={challenge}", self.base_url)
    }

    /// Finishes a sign-in from the `annie://auth/callback` link. Call off the main thread.
    pub fn finish_sign_in(&self, callback: String) -> Result<User, AnnieError> {
        let _turn = self.renewing.lock().unwrap_or_else(|e| e.into_inner());
        // No sign-in in progress means someone else opened this link: leave everything as it is.
        let verifier = self.lock().saved.verifier.clone().ok_or(AnnieError::SignInFailed)?;
        let query = callback.strip_prefix(CALLBACK).unwrap_or_default();
        let param = |key: &str| query.split('&').find_map(|p| p.strip_prefix(key)?.strip_prefix('='));

        let result = match (param("code"), param("error")) {
            (Some(code), _) => self.request_tokens(
                &serde_json::json!({ "grant_type": "authorization_code", "code": code, "code_verifier": verifier }),
            ),
            (None, Some("cancelled")) => Err(AnnieError::Cancelled),
            _ => Err(AnnieError::SignInFailed),
        };

        let mut state = self.lock();
        // Signed out, or started again, while the answer was on its way.
        if state.saved.verifier.as_ref() != Some(&verifier) {
            return Err(AnnieError::SignInFailed);
        }
        match result {
            Ok(tokens) => Ok(self.accept(&mut state, tokens)),
            // The code may never have reached the server, so the same link can be tried again.
            Err(AnnieError::Offline) => Err(AnnieError::Offline),
            Err(e) => {
                state.saved.verifier = None;
                self.persist(&state);
                Err(if e == AnnieError::SignedOut { AnnieError::SignInFailed } else { e })
            }
        }
    }

    /// Asks the server who is signed in. Call off the main thread.
    pub fn refresh_user(&self) -> Result<User, AnnieError> {
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Me {
            user_id: String,
            name: Option<String>,
            email: Option<String>,
        }
        let me: Me = parse(&self.get("/api/me")?)?;
        let user = User { id: me.user_id, name: me.name, email: me.email.unwrap_or_default() };
        let mut state = self.lock();
        // Signed out while the answer was on its way.
        if state.saved.refresh_token.is_none() {
            return Err(AnnieError::SignedOut);
        }
        state.saved.user = Some(user.clone());
        self.persist(&state);
        Ok(user)
    }

    /// Signs out here at once, then tells the server. Call off the main thread.
    pub fn sign_out(&self) {
        let token = {
            let mut state = self.lock();
            state.access_token = None;
            let token = std::mem::take(&mut state.saved).refresh_token;
            self.store.save(None);
            token
        };
        if let Some(token) = token {
            // If this doesn't arrive, the server ends the session on its own after 60 unused days.
            let _ = self.http.post(&self.url("/auth/token/revoke"), None, &serde_json::json!({ "refresh_token": token }).to_string());
        }
    }
}

impl Session {
    pub(crate) fn with_http(base_url: String, store: Arc<dyn SecureStore>, http: Box<dyn Http>) -> Self {
        // Unreadable data (a lost key, an older format) means signing in again, not a crash.
        let saved = store.load().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
        Self { base_url, http, store, state: Mutex::new(State { saved, access_token: None }), renewing: Mutex::new(()) }
    }

    /// A signed-in GET. Renews the access token once if the server no longer accepts it.
    fn get(&self, path: &str) -> Result<Response, AnnieError> {
        let url = self.url(path);
        let token = self.access_token(None)?;
        let mut res = self.http.get(&url, Some(&token))?;
        if res.status == 401 {
            let token = self.access_token(Some(&token))?;
            res = self.http.get(&url, Some(&token))?;
        }
        Ok(res)
    }

    /// The current access token, renewed if there is none or it is the `rejected` one.
    fn access_token(&self, rejected: Option<&str>) -> Result<String, AnnieError> {
        let _turn = self.renewing.lock().unwrap_or_else(|e| e.into_inner());
        let refresh = {
            let state = self.lock();
            if let Some(token) = state.access_token.as_deref().filter(|t| Some(*t) != rejected) {
                return Ok(token.to_string());
            }
            state.saved.refresh_token.clone().ok_or(AnnieError::SignedOut)?
        };
        let result = self.request_tokens(&serde_json::json!({ "grant_type": "refresh_token", "refresh_token": refresh }));

        let mut state = self.lock();
        // Signed out while the answer was on its way: don't bring the sign-in back.
        if state.saved.refresh_token.as_ref() != Some(&refresh) {
            return Err(AnnieError::SignedOut);
        }
        match result {
            Ok(tokens) => {
                let access = tokens.access_token.clone();
                self.accept(&mut state, tokens);
                Ok(access)
            }
            Err(AnnieError::SignedOut) => {
                state.saved = Saved::default();
                state.access_token = None;
                self.store.save(None);
                Err(AnnieError::SignedOut)
            }
            // Offline or a server fault says nothing about the sign-in, so keep it.
            Err(e) => Err(e),
        }
    }

    fn request_tokens(&self, body: &serde_json::Value) -> Result<Tokens, AnnieError> {
        let res = self.http.post(&self.url("/auth/token"), None, &body.to_string())?;
        if res.status == 400 { Err(AnnieError::SignedOut) } else { parse(&res) }
    }

    fn accept(&self, state: &mut State, tokens: Tokens) -> User {
        state.access_token = Some(tokens.access_token);
        state.saved = Saved { verifier: None, refresh_token: Some(tokens.refresh_token), user: Some(tokens.user.clone()) };
        self.persist(state);
        tokens.user
    }

    fn persist(&self, state: &State) {
        self.store.save(Some(serde_json::to_string(&state.saved).expect("plain data serializes")));
    }

    fn url(&self, path: &str) -> String {
        format!("{}{path}", self.base_url)
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }
}

fn parse<T: for<'a> Deserialize<'a>>(res: &Response) -> Result<T, AnnieError> {
    match res.status {
        200 => serde_json::from_str(&res.body).map_err(|_| AnnieError::Server { status: 200 }),
        status => Err(AnnieError::Server { status }),
    }
}

#[cfg(test)]
#[path = "session_tests.rs"]
mod tests;
