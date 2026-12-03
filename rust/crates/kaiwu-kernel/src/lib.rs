//! Rule adjudication, signed evidence, scoped patching, and revision persistence for Kaiwu v3.6.

pub mod error;
mod model;
pub mod operators;
pub mod rules;
pub mod store;

pub use error::KernelError;
pub use model::{TIER1_REUSABLE_PROBES, visual_contract_hash};
pub use operators::*;
pub use rules::{
    RegisteredRule, active_rule_ids, all_rules, compute_locked_digest, compute_rule_set_rev,
    defensive_microcopy_hits,
};
pub use store::{
    LatestRevision, ProjectSummary, RevisionStore, RevisionWriteGuard, SavedObservation,
};
