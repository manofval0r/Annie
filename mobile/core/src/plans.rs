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

#[derive(Debug, Clone, Deserialize, uniffi::Record)]
pub struct Profile {
    /// What the person asked to be called, once they have.
    #[serde(rename = "callMe", default)]
    pub call_me: Option<String>,
    /// A first guess from their Google account.
    #[serde(rename = "suggestedName", default)]
    pub suggested_name: Option<String>,
}

#[derive(Deserialize)]
struct WaitingList {
    entries: Vec<Waiting>,
}

#[uniffi::export]
impl Session {
    /// What Annie calls this person. Call off the main thread.
    pub fn profile(&self) -> Result<Profile, AnnieError> {
        parse(&self.request("GET", "/api/me", None)?)
    }

    /// Call off the main thread.
    pub fn set_name(&self, name: String) -> Result<(), AnnieError> {
        let body = json!({ "name": name }).to_string();
        parse::<serde_json::Value>(&self.request("POST", "/api/me/name", Some(&body))?)?;
        Ok(())
    }

    /// The sites she holds a login for. Never the passwords. Call off the main thread.
    pub fn saved_logins(&self) -> Result<Vec<SavedLogin>, AnnieError> {
        let v: serde_json::Value = parse(&self.request("GET", "/api/logins", None)?)?;
        Ok(v["logins"]
            .as_array()
            .map(|a| a.iter().map(|l| SavedLogin { site: l["site"].as_str().unwrap_or_default().into(), username: l["username"].as_str().unwrap_or_default().into() }).collect())
            .unwrap_or_default())
    }

    /// Hands a login to the vault. The password goes in this one request and is kept nowhere. Call off the main thread.
    pub fn save_login(&self, site: String, username: String, password: String) -> Result<(), AnnieError> {
        let body = json!({ "site": site, "username": username, "password": password }).to_string();
        parse::<serde_json::Value>(&self.request("POST", "/api/logins", Some(&body))?)?;
        Ok(())
    }

    pub fn delete_login(&self, site: String) -> Result<(), AnnieError> {
        let site: String = site.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect();
        parse::<serde_json::Value>(&self.request("DELETE", &format!("/api/logins/{site}"), None)?)?;
        Ok(())
    }

    /// The weather and the next thing in the calendar, for the home screen. Call off the main thread.
    pub fn glance(&self, time_zone: String) -> Result<HomeGlance, AnnieError> {
        let zone: String = time_zone.bytes().map(|b| if b.is_ascii_alphanumeric() || b"/_-".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect();
        Ok(home_glance(&parse(&self.request("GET", &format!("/api/glance?tz={zone}"), None)?)?))
    }

    /// Her city and favourite cinema, in that order; empty when not set. Call off the main thread.
    pub fn about(&self) -> Result<Vec<String>, AnnieError> {
        let v: serde_json::Value = parse(&self.request("GET", "/api/about", None)?)?;
        Ok(["city", "cinema"].iter().map(|k| v[*k].as_str().unwrap_or_default().to_string()).collect())
    }

    pub fn save_about(&self, city: String, cinema: String) -> Result<(), AnnieError> {
        let body = json!({ "city": city, "cinema": cinema }).to_string();
        parse::<serde_json::Value>(&self.request("PUT", "/api/about", Some(&body))?)?;
        Ok(())
    }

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

/// A login she holds for a site, without its password.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct SavedLogin {
    pub site: String,
    pub username: String,
}

/// What the home-screen widgets show. Anything the server did not know is `None`.
#[derive(Debug, Clone, PartialEq, Default, uniffi::Record)]
pub struct HomeGlance {
    pub place: Option<String>,
    pub temp_c: Option<f64>,
    /// clear, cloud or rain.
    pub sky: Option<String>,
    pub title: Option<String>,
    /// ISO times, with their offset.
    pub at: Option<String>,
    pub venue: Option<String>,
    pub leave_by: Option<String>,
}

fn home_glance(v: &serde_json::Value) -> HomeGlance {
    let text = |v: &serde_json::Value| v.as_str().map(str::trim).filter(|s| !s.is_empty()).map(String::from);
    let (w, n) = (&v["weather"], &v["next"]);
    HomeGlance { place: text(&w["place"]), temp_c: w["tempC"].as_f64(), sky: text(&w["sky"]), title: text(&n["title"]), at: text(&n["at"]), venue: text(&n["place"]), leave_by: text(&n["leaveBy"]) }
}

#[cfg(test)]
mod glance_tests {
    use super::*;

    #[test]
    fn says_what_it_knows_and_no_more() {
        let v = json!({ "weather": { "place": "Lagos", "tempC": 31, "sky": "clear" }, "next": { "title": "Dinner", "at": "2026-12-23T19:00:00+01:00", "place": "", "leaveBy": null } });
        let g = home_glance(&v);
        assert_eq!((g.place.as_deref(), g.temp_c, g.title.as_deref(), g.venue, g.leave_by), (Some("Lagos"), Some(31.0), Some("Dinner"), None, None));
        assert_eq!(home_glance(&json!({ "weather": null, "next": null })), HomeGlance::default());
    }
}
