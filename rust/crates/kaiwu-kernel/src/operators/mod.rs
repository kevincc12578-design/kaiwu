pub mod admit;
pub mod assumptions;
pub mod circuit_breaker;
pub mod lift;
pub mod locked_geometry;
pub mod patch;
pub mod style_guard;
mod tier0;
pub mod verify_witness;
pub mod visual_review;

pub use admit::{AdmitInput, admit};
pub use assumptions::{AssumptionAction, manage_assumptions};
pub use circuit_breaker::{
    PatchAttempt, PatchAttemptAction, PatchCircuitBreaker, compute_failure_signature,
};
pub use lift::{LiftOutput, lift_contract};
pub use locked_geometry::{
    LockedDrift, LockedDriftCode, LockedDriftResult, compare_locked_geometry,
    evaluate_locked_geometry_drift, locked_geometry,
};
pub use patch::{PatchOutput, SCOPED_CSS_EVIDENCE_ID, SCOPED_CSS_SOURCE_REF, apply_patch};
pub use style_guard::audit_and_scope_style_patch;
pub use verify_witness::{
    VerifyWitnessFailure, VerifyWitnessInput, VerifyWitnessReport, verify_witness_offline,
};
pub use visual_review::signoff_visual_review;
