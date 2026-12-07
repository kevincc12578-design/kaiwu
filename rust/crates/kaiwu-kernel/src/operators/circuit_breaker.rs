use kaiwu_contracts::{
    EUContractGraph, EngineeringVerdict, RuleEvaluationResult, RuleVerdict, ScopedProofWitness,
    canonical_json, hash_canonical_value,
};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{
    KernelError,
    error::{CIRCUIT_BREAKER_MAX_ROUNDS, CIRCUIT_BREAKER_REPEATED_SIGNATURE, REVISION_CONFLICT},
    model::{unique, utf16_sort},
};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatchAttempt {
    pub round: usize,
    pub revision: String,
    pub failure_signature: Option<String>,
    pub passed: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PatchAttemptAction {
    PassCommit,
    ContinuePatch,
    HaltAndRollback,
}

#[derive(Debug, Clone)]
pub struct PatchCircuitBreaker {
    pub project_id: String,
    pub max_rounds: usize,
    pub max_repeated_signature: usize,
    pub last_passed_revision: Option<String>,
    pub last_passed_contract: Option<EUContractGraph>,
    pub attempts: Vec<PatchAttempt>,
    pub halt_reason: Option<&'static str>,
    base_revision: Option<String>,
}

impl PatchCircuitBreaker {
    pub fn new(base: &EUContractGraph) -> Self {
        Self::with_limits(&base.project_id, Some(base), 3, 2)
    }

    pub fn with_limits(
        project_id: &str,
        last_passed: Option<&EUContractGraph>,
        max_rounds: usize,
        max_repeated_signature: usize,
    ) -> Self {
        Self {
            project_id: project_id.into(),
            max_rounds: max_rounds.max(1),
            max_repeated_signature: max_repeated_signature.max(1),
            last_passed_revision: last_passed.map(|contract| contract.revision.clone()),
            last_passed_contract: last_passed.cloned(),
            attempts: Vec::new(),
            halt_reason: None,
            base_revision: last_passed.map(|contract| contract.revision.clone()),
        }
    }

    pub fn halted(&self) -> bool {
        self.halt_reason.is_some()
    }

    pub fn reset(&mut self, base: &EUContractGraph) {
        *self = Self::with_limits(
            &base.project_id,
            Some(base),
            self.max_rounds,
            self.max_repeated_signature,
        );
    }

    pub(crate) fn check_base(&mut self, base: &EUContractGraph) -> Result<(), KernelError> {
        if self.project_id != base.project_id {
            return Err(KernelError::new(
                REVISION_CONFLICT,
                "The patch circuit belongs to another project.",
            ));
        }
        if self.base_revision.as_ref() != Some(&base.revision) {
            self.reset(base);
        }
        if let Some(reason) = self.halt_reason {
            return Err(KernelError::new(reason, "The patch circuit halted. Verify the current revision before patching again.")
                .with_details(json!({ "rollbackRevision": self.last_passed_revision, "circuitBreakerHalted": true })));
        }
        Ok(())
    }

    pub(crate) fn record_patch_error(
        &mut self,
        base: &EUContractGraph,
        error: KernelError,
    ) -> KernelError {
        let signature = compute_failure_signature(&[], std::slice::from_ref(&error.code));
        self.record_failure(&base.revision, signature);
        let Some(reason) = self.halt_reason else {
            return error;
        };
        KernelError::new(
            reason,
            "The patch circuit halted and retained the current revision.",
        )
        .with_details(json!({ "failure": error.code, "details": error.details,
                "rollbackRevision": self.last_passed_revision, "circuitBreakerHalted": true }))
    }

    pub fn record_verification_attempt(
        &mut self,
        contract: &EUContractGraph,
        witness: &ScopedProofWitness,
        extra_error_codes: &[String],
    ) -> Result<PatchAttemptAction, KernelError> {
        if self.project_id != contract.project_id
            || witness.project_id != contract.project_id
            || witness.snapshot_revision != contract.revision
        {
            return Err(KernelError::new(
                REVISION_CONFLICT,
                "The verification attempt belongs to another project or revision.",
            ));
        }
        if self.halted() {
            return Ok(PatchAttemptAction::HaltAndRollback);
        }
        if witness.engineering == Some(EngineeringVerdict::Pass) && extra_error_codes.is_empty() {
            self.attempts.push(PatchAttempt {
                round: self.attempts.len() + 1,
                revision: contract.revision.clone(),
                failure_signature: None,
                passed: true,
            });
            self.last_passed_revision = Some(contract.revision.clone());
            self.last_passed_contract = Some(contract.clone());
            return Ok(PatchAttemptAction::PassCommit);
        }
        let signature = compute_failure_signature(&witness.rule_results, extra_error_codes);
        self.record_failure(&contract.revision, signature);
        Ok(if self.halted() {
            PatchAttemptAction::HaltAndRollback
        } else {
            PatchAttemptAction::ContinuePatch
        })
    }

    fn record_failure(&mut self, revision: &str, signature: String) {
        self.attempts.push(PatchAttempt {
            round: self.attempts.len() + 1,
            revision: revision.into(),
            failure_signature: Some(signature),
            passed: false,
        });
        let last = self
            .attempts
            .last()
            .and_then(|attempt| attempt.failure_signature.as_deref());
        let repeated = self.max_repeated_signature.max(1);
        if self.attempts.len() >= repeated
            && self
                .attempts
                .iter()
                .rev()
                .take(repeated)
                .all(|attempt| attempt.failure_signature.as_deref() == last)
        {
            self.halt_reason = Some(CIRCUIT_BREAKER_REPEATED_SIGNATURE);
        } else if self.attempts.len() >= self.max_rounds.max(1) {
            self.halt_reason = Some(CIRCUIT_BREAKER_MAX_ROUNDS);
        }
    }
}

pub fn compute_failure_signature(
    results: &[RuleEvaluationResult],
    extra_error_codes: &[String],
) -> String {
    let mut rules: Vec<_> = results
        .iter()
        .filter(|rule| matches!(rule.verdict, RuleVerdict::Fail | RuleVerdict::Unknown))
        .map(|rule| {
            let mut ids = unique(rule.violated_node_ids.clone());
            utf16_sort(&mut ids);
            canonical_json(
                &json!({ "ruleId": rule.rule_id, "verdict": rule.verdict, "violatedNodeIds": ids }),
            )
        })
        .collect();
    utf16_sort(&mut rules);
    let mut codes = unique(extra_error_codes.iter().cloned());
    utf16_sort(&mut codes);
    hash_canonical_value(&json!({ "rules": rules, "extraErrorCodes": codes }))
}
