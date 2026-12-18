//! The Devices screen: what is signed in or linked, and how to sign it out.

use crate::{AnnieError, Session};
use serde_json::Value;

/// A signed-in phone or browser, or a linked chat.
#[derive(Debug, Clone, PartialEq, serde::Deserialize, uniffi::Record)]
#[serde(rename_all = "camelCase", default)]
pub struct Device {
    pub id: String,
    /// "app", "web", "telegram", "whatsapp", "imessage", "discord" or "extension".
    pub channel: String,
    pub name: String,
    /// "chat", "phone", "computer" or "browser".
    pub kind: String,
    pub handle: String,
    /// ISO times.
    pub verified_at: String,
    pub last_active_at: String,
    /// City and country, when known.
    pub place: Option<String>,
    /// The one asking.
    pub current: bool,
}

impl Default for Device {
    fn default() -> Self {
        Self { id: String::new(), channel: String::new(), name: String::new(), kind: "chat".into(), handle: String::new(), verified_at: String::new(), last_active_at: String::new(), place: None, current: false }
    }
}

/// Entries without an id cannot be acted on, so they are left out.
fn read(body: &str) -> Option<Vec<Device>> {
    let v: Value = serde_json::from_str(body).ok()?;
    let list = v["devices"].as_array()?;
    Some(list.iter().filter_map(|d| serde_json::from_value::<Device>(d.clone()).ok()).filter(|d| !d.id.is_empty()).collect())
}

#[uniffi::export]
impl Session {
    /// Call off the main thread, like the two below.
    pub fn devices(&self) -> Result<Vec<Device>, AnnieError> {
        let res = self.request("GET", "/api/devices?sessions=1", None)?;
        match read(&res.body) {
            Some(list) if res.status == 200 => Ok(list),
            _ => Err(AnnieError::Server { status: res.status }),
        }
    }

    /// Unlinks a chat or signs a session out. The server refuses the one asking.
    pub fn sign_out_device(&self, id: String) -> Result<(), AnnieError> {
        if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
            return Err(AnnieError::Server { status: 404 });
        }
        self.done("DELETE", &format!("/api/devices/{id}"))
    }

    pub fn sign_out_other_devices(&self) -> Result<(), AnnieError> {
        self.done("POST", "/api/devices/sign-out-others")
    }
}

impl Session {
    fn done(&self, method: &str, path: &str) -> Result<(), AnnieError> {
        let res = self.request(method, path, None)?;
        if res.status == 200 { Ok(()) } else { Err(AnnieError::Server { status: res.status }) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_sessions_and_chats_and_skips_what_has_no_id() {
        let list = read(r#"{"devices":[{"id":"w-1","channel":"web","name":"Chrome on Windows","kind":"browser","place":"Lagos, Nigeria","current":true},{"id":"c1","channel":"telegram","place":null},{"channel":"web"}]}"#).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].place.as_deref(), Some("Lagos, Nigeria"));
        assert!(list[0].current);
        assert_eq!(list[1].kind, "chat");
        assert_eq!(read("not json"), None);
    }
}
