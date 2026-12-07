//! Kaiwu v3.6 core contracts, canonical JSON hashing, Ed25519 trust root, and semantic auditing.

mod contract;
mod epistemic;
mod error;
mod eu_level;
mod hash;
mod policy;
mod protocol;
mod registry;
mod semantics;
mod signing;
mod witness;

pub use contract::*;
pub use epistemic::*;
pub use error::*;
pub use eu_level::*;
pub use hash::*;
pub use policy::*;
pub use protocol::*;
pub use registry::*;
pub use semantics::*;
pub use signing::*;
pub use witness::*;

use serde::{Deserialize, Deserializer};

/// Additional wire fields are retained when typed data is read and written back.
pub type Extensions = serde_json::Map<String, serde_json::Value>;

// Serde otherwise treats an omitted field and an explicit null as the same value.
fn present_nullable<'de, T, D>(deserializer: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    Option::deserialize(deserializer).map(Some)
}
