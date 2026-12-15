//! Annie's mobile core: everything the app does that is not drawing a screen.

mod chat;
mod http;
mod session;
mod ui;

pub use chat::{Message, Progress, Screen, ScreenData};
pub use session::{Account, AnnieError, SecureStore, Session, User};
pub use ui::{Action, Button, Card, Field, FieldKind, Form, Outcome, Row, Section, Style};

uniffi::setup_scaffolding!();

/// Proves the Kotlin -> Rust path works: names the core version and, if given, the person.
#[uniffi::export]
pub fn greeting(name: String) -> String {
    let ready = concat!("Annie core ", env!("CARGO_PKG_VERSION"), " ready");
    match name.trim() {
        "" => ready.to_string(),
        name => format!("{ready}, {name}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn greeting_names_core_version_and_person() {
        assert_eq!(greeting("Ada".into()), "Annie core 0.1.0 ready, Ada");
    }

    #[test]
    fn greeting_without_a_name_has_no_trailing_comma() {
        assert_eq!(greeting("  ".into()), "Annie core 0.1.0 ready");
    }
}
