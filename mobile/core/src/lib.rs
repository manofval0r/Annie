//! Annie's mobile core: everything the app does that is not drawing a screen.

mod chat;
mod commands;
mod devices;
mod http;
mod markdown;
mod plans;
mod session;
mod ui;
mod update;

pub use chat::{Message, Progress, Screen, ScreenData, Step, StepState};
pub use commands::{CommandList, Shortcut, Tag};
pub use devices::{Device, DeviceList};
pub use http::set_device_name;
pub use markdown::{Block, BlockKind, Cell, Span, TableRow, format_text};
pub use session::{Account, AnnieError, SecureStore, Session, User};
pub use update::{Update, download_update, find_update};
pub use ui::{Action, Button, Card, Field, FieldKind, Form, Outcome, Row, Section, Style};

uniffi::setup_scaffolding!();
