//! Finding and downloading a newer version of the app.
//!
//! The checksum guards against a broken download. What makes an update safe to install is Android
//! itself, which refuses anything not signed with the same key as the app already on the phone.

use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use std::time::Duration;

use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::session::AnnieError;

/// Larger than any build should ever be; stops a wrong file from filling the phone.
const MAX_SIZE: u64 = 100 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Deserialize, uniffi::Record)]
#[serde(rename_all = "camelCase")]
pub struct Update {
    pub version_code: i64,
    pub version_name: String,
    /// What changed, in a sentence or two.
    #[serde(default)]
    pub notes: String,
    pub url: String,
    pub sha256: String,
}

/// The newest version if it is newer than `current`. Call off the main thread.
#[uniffi::export]
pub fn find_update(manifest_url: String, current: i64) -> Result<Option<Update>, AnnieError> {
    let mut res = agent().get(&manifest_url).call().map_err(offline)?;
    let update: Update = match res.status().as_u16() {
        200 => {
            let body = res.body_mut().with_config().limit(64 * 1024).read_to_string().map_err(offline)?;
            serde_json::from_str(&body).map_err(|_| AnnieError::Server { status: 200 })?
        }
        // Nothing has been published yet.
        404 => return Ok(None),
        status => return Err(AnnieError::Server { status }),
    };
    Ok(newer(update, current))
}

fn newer(update: Update, current: i64) -> Option<Update> {
    (update.version_code > current && update.url.starts_with("https://")).then_some(update)
}

/// Told how much of an update has arrived, so the app can show it.
#[uniffi::export(with_foreign)]
pub trait DownloadProgress: Send + Sync {
    /// `total` is 0 when the server did not say how big the file is.
    fn bytes(&self, done: u64, total: u64);
}

/// Downloads `update` to `path`, or does nothing if a finished copy is already there.
/// Call off the main thread.
#[uniffi::export]
pub fn download_update(update: Update, path: String, progress: std::sync::Arc<dyn DownloadProgress>) -> Result<(), AnnieError> {
    let path = Path::new(&path);
    if File::open(path).is_ok_and(|mut f| copy(&mut f, &mut std::io::sink(), &mut |_| {}).is_ok_and(|sum| sum == update.sha256)) {
        return Ok(());
    }
    let res = agent().get(&update.url).call().map_err(offline)?;
    if res.status().as_u16() != 200 {
        return Err(AnnieError::Server { status: res.status().as_u16() });
    }
    let total = res.headers().get("content-length").and_then(|v| v.to_str().ok()).and_then(|v| v.parse().ok()).unwrap_or(0);
    save(&mut res.into_body().into_reader(), &update.sha256, path, &mut |done| progress.bytes(done, total))
}

/// Writes beside the final name first, so an interrupted download never looks finished.
fn save(from: &mut dyn Read, sha256: &str, path: &Path, on_bytes: &mut dyn FnMut(u64)) -> Result<(), AnnieError> {
    let partial = path.with_extension("part");
    let result = File::create(&partial).and_then(|mut file| {
        let sum = copy(from, &mut file, on_bytes)?;
        file.sync_all()?;
        Ok(sum)
    });
    let result = match result {
        Ok(sum) if sum == sha256 => fs::rename(&partial, path).map_err(|_| AnnieError::Offline),
        Ok(_) => Err(AnnieError::Refused { reason: "The update was damaged on the way. Annie will try again later.".into() }),
        Err(_) => Err(AnnieError::Offline),
    };
    if result.is_err() {
        let _ = fs::remove_file(&partial);
    }
    result
}

/// Copies and returns the SHA-256 of what was copied.
fn copy(from: &mut dyn Read, to: &mut dyn Write, on_bytes: &mut dyn FnMut(u64)) -> std::io::Result<String> {
    let mut hash = Sha256::new();
    let mut buffer = [0u8; 64 * 1024];
    let mut total = 0;
    loop {
        let n = from.read(&mut buffer)?;
        if n == 0 {
            return Ok(hash.finalize().iter().map(|b| format!("{b:02x}")).collect());
        }
        total += n as u64;
        if total > MAX_SIZE {
            return Err(std::io::ErrorKind::FileTooLarge.into());
        }
        hash.update(&buffer[..n]);
        to.write_all(&buffer[..n])?;
        on_bytes(total);
    }
}

fn offline(_: ureq::Error) -> AnnieError {
    AnnieError::Offline
}

/// Follows redirects, which release pages use, but only to https.
fn agent() -> ureq::Agent {
    crate::http::use_tls();
    ureq::Agent::config_builder()
        .http_status_as_error(false)
        .https_only(true)
        .timeout_connect(Some(Duration::from_secs(15)))
        .timeout_recv_response(Some(Duration::from_secs(30)))
        .timeout_global(Some(Duration::from_secs(30 * 60)))
        .build()
        .into()
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Quiet;
    impl DownloadProgress for Quiet {
        fn bytes(&self, _: u64, _: u64) {}
    }

    fn update(version_code: i64, url: &str) -> Update {
        Update { version_code, version_name: "0.2.0".into(), notes: String::new(), url: url.into(), sha256: String::new() }
    }

    #[test]
    fn offers_only_newer_versions_over_https() {
        assert!(newer(update(2, "https://x/a.apk"), 1).is_some());
        assert!(newer(update(1, "https://x/a.apk"), 1).is_none());
        assert!(newer(update(1, "https://x/a.apk"), 2).is_none());
        assert!(newer(update(2, "http://x/a.apk"), 1).is_none());
    }

    #[test]
    fn keeps_only_a_complete_and_correct_download() {
        let dir = std::env::temp_dir().join(format!("annie-update-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("annie.apk");
        let hello = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824";

        assert!(matches!(save(&mut &b"hell"[..], hello, &path, &mut |_| {}), Err(AnnieError::Refused { .. })));
        assert!(!path.exists() && fs::read_dir(&dir).unwrap().next().is_none(), "nothing left behind");

        let mut seen = vec![];
        save(&mut &b"hello"[..], hello, &path, &mut |n| seen.push(n)).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"hello");
        assert_eq!(seen.last(), Some(&5), "progress ends at the full size");
        assert!(seen.windows(2).all(|w| w[0] <= w[1]), "and never goes backwards");
        // Already there: this address doesn't exist, so a download would fail.
        let done = Update { sha256: hello.into(), ..update(2, "https://annie.invalid/a.apk") };
        assert_eq!(download_update(done, path.to_string_lossy().into(), std::sync::Arc::new(Quiet)), Ok(()));
        fs::remove_dir_all(dir).unwrap();
    }
}
