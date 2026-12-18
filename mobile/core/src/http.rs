//! The little HTTP the core needs, behind a trait so tests can stand in for the server.

use std::io::{BufRead, BufReader};
use std::time::Duration;

use ureq::http;

use crate::session::AnnieError;

#[derive(Clone, PartialEq)]
pub(crate) enum Auth {
    None,
    Bearer(String),
    /// A guest's session cookie, the same one the web app uses before anyone signs in.
    Cookie(String),
}

pub(crate) struct Request<'a> {
    pub method: &'a str,
    pub url: &'a str,
    pub auth: &'a Auth,
    pub json: Option<&'a str>,
    /// Any other body, with its content type. Used for files.
    pub raw: Option<(&'a str, &'a [u8])>,
}

#[derive(Default)]
pub(crate) struct Response {
    pub status: u16,
    pub body: String,
    /// `name=value` of the session cookie, if the server set one.
    pub cookie: Option<String>,
}

pub(crate) trait Http: Send + Sync {
    fn send(&self, req: &Request) -> Result<Response, AnnieError>;
    /// Hands over an event stream line by line. Any other kind of answer comes back as the body.
    fn stream(&self, req: &Request, on_line: &mut dyn FnMut(&str)) -> Result<Response, AnnieError>;
}

/// Chooses the encryption library for https. Doing it twice is harmless.
pub(crate) fn use_tls() {
    // Deprecated only for lacking post-quantum key exchange. The alternative, aws-lc, needs CMake to build.
    #[cfg(target_os = "android")]
    #[allow(deprecated)]
    let _ = rustls::crypto::ring::default_provider().install_default();
}

static DEVICE_NAME: std::sync::OnceLock<String> = std::sync::OnceLock::new();

/// What this phone is called on the Devices screen, such as "Pixel 8". Sent with every request.
#[uniffi::export]
pub fn set_device_name(name: String) {
    let clean: String = name.chars().filter(|c| c.is_ascii_graphic() || *c == ' ').take(40).collect();
    if !clean.trim().is_empty() {
        let _ = DEVICE_NAME.set(clean.trim().to_string());
    }
}

pub(crate) struct UreqHttp {
    quick: ureq::Agent,
    /// Annie can spend minutes on a reply.
    patient: ureq::Agent,
}

impl UreqHttp {
    pub fn new() -> Self {
        use_tls();
        let agent = |seconds| {
            ureq::Agent::config_builder()
                .http_status_as_error(false)
                .max_redirects(0)
                .timeout_connect(Some(Duration::from_secs(15)))
                .timeout_global(Some(Duration::from_secs(seconds)))
                .build()
                .into()
        };
        Self { quick: agent(60), patient: agent(240) }
    }
}

fn run(agent: &ureq::Agent, req: &Request) -> Result<http::Response<ureq::Body>, AnnieError> {
    let mut builder = http::Request::builder().method(req.method).uri(req.url);
    builder = match req.auth {
        Auth::None => builder,
        Auth::Bearer(token) => builder.header("Authorization", format!("Bearer {token}")),
        Auth::Cookie(cookie) => builder.header("Cookie", cookie),
    };
    if let Some(name) = DEVICE_NAME.get() {
        builder = builder.header("X-Annie-Device", name);
    }
    let result = match (req.json, req.raw) {
        (Some(json), _) => builder
            .header("Content-Type", "application/json")
            .body(json.to_string())
            .map_err(ureq::Error::from)
            .and_then(|r| agent.run(r)),
        (None, Some((kind, bytes))) => builder
            .header("Content-Type", kind)
            .body(bytes.to_vec())
            .map_err(ureq::Error::from)
            .and_then(|r| agent.run(r)),
        (None, None) => builder.body(()).map_err(ureq::Error::from).and_then(|r| agent.run(r)),
    };
    result.map_err(|_| AnnieError::Offline)
}

fn read(mut res: http::Response<ureq::Body>) -> Result<Response, AnnieError> {
    let cookies = res.headers().get_all("set-cookie").iter().filter_map(|c| c.to_str().ok());
    let cookie = cookies.filter(|c| c.starts_with("annie_session=")).filter_map(|c| c.split(';').next()).next().map(str::to_string);
    let status = res.status().as_u16();
    let body = res.body_mut().read_to_string().map_err(|_| AnnieError::Offline)?;
    Ok(Response { status, body, cookie })
}

impl Http for UreqHttp {
    fn send(&self, req: &Request) -> Result<Response, AnnieError> {
        // Files take a while to upload and be read on the server, so they get the patient agent.
        read(run(if req.raw.is_some() { &self.patient } else { &self.quick }, req)?)
    }

    fn stream(&self, req: &Request, on_line: &mut dyn FnMut(&str)) -> Result<Response, AnnieError> {
        let res = run(&self.patient, req)?;
        let kind = res.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or_default();
        if !kind.starts_with("text/event-stream") {
            return read(res);
        }
        let status = res.status().as_u16();
        for line in BufReader::new(res.into_body().into_reader()).lines() {
            on_line(&line.map_err(|_| AnnieError::Offline)?);
        }
        Ok(Response { status, ..Response::default() })
    }
}
