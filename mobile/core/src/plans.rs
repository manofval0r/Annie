//! Plan usage, the upgrade waitlist, and the owner's view of it.

use serde::Deserialize;
use serde_json::json;

use crate::session::{parse, AnnieError, Session};

#[derive(Debug, Clone, Deserialize, uniffi::Record)]
pub struct Allowance {
    pub used: u32,
    pub limit: u32,
}

#[derive(Debug, Clone, Deserialize, uniffi::Record)]
pub struct Usage {
    pub plan: String,
    pub owner: bool,
    pub day: Allowance,
    pub week: Allowance,
}

#[derive(Debug, Clone, Deserialize, uniffi::Record)]
pub struct Waiting {
    pub email: String,
    pub plan: String,
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

#[derive(Deserialize)]
struct WaitingList {
    entries: Vec<Waiting>,
}

#[uniffi::export]
impl Session {
    /// How much of the plan is used. Call off the main thread.
    pub fn usage(&self) -> Result<Usage, AnnieError> {
        parse(&self.request("GET", "/api/usage", None)?)
    }

    /// Asks to be told when an upgrade opens. Call off the main thread.
    pub fn join_waitlist(&self, email: String, plan: String) -> Result<(), AnnieError> {
        let body = json!({ "email": email, "plan": plan }).to_string();
        parse::<serde_json::Value>(&self.request("POST", "/api/waitlist", Some(&body))?)?;
        Ok(())
    }

    /// Who is waiting. The server refuses everyone but the owner. Call off the main thread.
    pub fn waitlist(&self) -> Result<Vec<Waiting>, AnnieError> {
        Ok(parse::<WaitingList>(&self.request("GET", "/api/admin/waitlist", None)?)?.entries)
    }
}
