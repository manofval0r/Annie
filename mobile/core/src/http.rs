//! The little HTTP the core needs, behind a trait so tests can stand in for the server.

use std::time::Duration;

use crate::session::AnnieError;

pub(crate) struct Response {
    pub status: u16,
    pub body: String,
}

pub(crate) trait Http: Send + Sync {
    fn get(&self, url: &str, bearer: Option<&str>) -> Result<Response, AnnieError>;
    fn post(&self, url: &str, bearer: Option<&str>, json: &str) -> Result<Response, AnnieError>;
}

pub(crate) struct UreqHttp(ureq::Agent);

impl UreqHttp {
    pub fn new() -> Self {
        // Deprecated only for lacking post-quantum key exchange. The alternative, aws-lc, needs CMake to build.
        #[cfg(target_os = "android")]
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
        let config = ureq::Agent::config_builder()
            .http_status_as_error(false)
            .max_redirects(0)
            .timeout_connect(Some(Duration::from_secs(15)))
            .timeout_global(Some(Duration::from_secs(60)))
            .build();
        Self(config.into())
    }
}

fn read(result: Result<ureq::http::Response<ureq::Body>, ureq::Error>) -> Result<Response, AnnieError> {
    let mut res = result.map_err(|_| AnnieError::Offline)?;
    let status = res.status().as_u16();
    let body = res.body_mut().read_to_string().map_err(|_| AnnieError::Offline)?;
    Ok(Response { status, body })
}

impl Http for UreqHttp {
    fn get(&self, url: &str, bearer: Option<&str>) -> Result<Response, AnnieError> {
        let mut req = self.0.get(url);
        if let Some(token) = bearer {
            req = req.header("Authorization", format!("Bearer {token}"));
        }
        read(req.call())
    }

    fn post(&self, url: &str, bearer: Option<&str>, json: &str) -> Result<Response, AnnieError> {
        let mut req = self.0.post(url).header("Content-Type", "application/json");
        if let Some(token) = bearer {
            req = req.header("Authorization", format!("Bearer {token}"));
        }
        read(req.send(json))
    }
}
