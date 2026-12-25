//! The Devices screen: what is signed in or linked, and the button that ends each.

use crate::{Action, AnnieError, Button, Session, Style};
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
    /// Unlink or sign out, with the question to ask first. None for the one asking.
    #[serde(skip)]
    pub remove: Option<Button>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct DeviceList {
    pub devices: Vec<Device>,
    /// Offered when another phone or browser is signed in.
    pub sign_out_others: Option<Button>,
}

impl Default for Device {
    fn default() -> Self {
        Self { id: String::new(), channel: String::new(), name: String::new(), kind: "chat".into(), handle: String::new(), verified_at: String::new(), last_active_at: String::new(), place: None, current: false, remove: None }
    }
}

fn button(label: &str, method: &str, path: String, done: &str, confirm: &str) -> Button {
    let action = Action::Call { method: method.into(), path, body: None, done: done.into() };
    Button { label: label.into(), style: Style::Danger, action, confirm: Some(confirm.into()) }
}

fn signed_in(d: &Device) -> bool {
    d.channel == "app" || d.channel == "web"
}

/// Entries without a usable id cannot be acted on, so they are left out.
fn read(body: &str) -> Option<DeviceList> {
    let v: Value = serde_json::from_str(body).ok()?;
    let mut devices: Vec<Device> = v["devices"]
        .as_array()?
        .iter()
        .filter_map(|d| serde_json::from_value::<Device>(d.clone()).ok())
        .filter(|d| !d.id.is_empty() && d.id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'))
        .collect();
    for d in &mut devices {
        let path = format!("/api/devices/{}", d.id);
        d.remove = if d.current {
            None
        } else if signed_in(d) {
            Some(button("Sign out", "DELETE", path, "Signed out", "Sign this device out? It will need to sign in again."))
        } else {
            Some(button("Unlink", "DELETE", path, "Unlinked", "Unlink this chat? It will stop getting your reminders."))
        };
    }
    let sign_out_others = devices.iter().any(|d| signed_in(d) && !d.current).then(|| {
        button("Sign out everywhere else", "POST", "/api/devices/sign-out-others".into(), "Signed out everywhere else", "Sign out every other phone and browser?")
    });
    Some(DeviceList { devices, sign_out_others })
}

#[uniffi::export]
impl Session {
    /// Call off the main thread.
    pub fn devices(&self) -> Result<DeviceList, AnnieError> {
        let res = self.request("GET", "/api/devices?sessions=1", None)?;
        match read(&res.body) {
            Some(list) if res.status == 200 => Ok(list),
            _ => Err(AnnieError::Server { status: res.status }),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_list_and_offers_the_right_way_to_end_each() {
        let list = read(r#"{"devices":[{"id":"p-1","channel":"app","kind":"phone","current":true},{"id":"w-1","channel":"web","name":"Chrome on Windows","kind":"browser","place":"Lagos, Nigeria"},{"id":"c1","channel":"telegram","place":null},{"id":"../x","channel":"web"},{"channel":"web"}]}"#).unwrap();
        assert_eq!(list.devices.len(), 3);
        assert_eq!(list.devices[0].remove, None);
        assert_eq!(list.devices[1].place.as_deref(), Some("Lagos, Nigeria"));
        assert_eq!(list.devices[1].remove.as_ref().unwrap().label, "Sign out");
        assert_eq!(list.devices[2].remove.as_ref().unwrap().label, "Unlink");
        assert_eq!(list.devices[2].kind, "chat");
        assert!(list.sign_out_others.is_some());
        assert_eq!(read(r#"{"devices":[{"id":"p-1","channel":"app","current":true}]}"#).unwrap().sign_out_others, None);
        assert_eq!(read("not json"), None);
    }
}
