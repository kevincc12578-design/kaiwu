use std::{fs, path::PathBuf};

use kaiwu_contracts::{
    TemplateManifest, WitnessBundle, load_or_create_trust_root, parse_canonical_json,
};
use kaiwu_kernel::{AdmitInput, VerifyWitnessInput, admit, verify_witness_offline};

#[test]
fn verifies_and_readjudicates_all_31_primary_and_31_react_proofs() {
    let templates =
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../apps/workbench/templates/v34");
    let read = |path| parse_canonical_json(&fs::read_to_string(path).unwrap()).unwrap();
    let manifest: TemplateManifest =
        serde_json::from_value(read(templates.join("manifest.json"))).unwrap();
    assert_eq!(manifest.count, 31);
    let directory = std::env::home_dir().unwrap().join(".kaiwu-trust-root/v36");
    // The repository fixtures use this installed trust root. Validate the public key
    // before loading the existing signing material so missing fixtures cannot create a key.
    let public = kaiwu_contracts::load_public_trust_root(Some(&directory)).unwrap();
    assert_eq!(public.key_id, "80da72038b31e779");
    assert!(directory.join("verifier-private.pem").is_file());
    let root = load_or_create_trust_root(Some(&directory)).unwrap();
    let mut count = [0, 0];

    for entry in manifest.templates {
        let id = entry.project_id;
        let bundle: WitnessBundle =
            serde_json::from_value(read(templates.join(&id).join("witness.json"))).unwrap();
        let react = bundle.react.as_ref().and_then(Option::as_ref).unwrap();
        let proofs = [
            (&bundle.witness, &bundle.artifact_hash, &bundle.observation),
            (&react.witness, &react.artifact_hash, &react.observation),
        ];
        for (index, (witness, artifact, observation)) in proofs.into_iter().enumerate() {
            let artifact_hash = artifact.as_deref().unwrap();
            let observation = observation.as_ref().and_then(Option::as_ref).unwrap();
            let report = verify_witness_offline(VerifyWitnessInput {
                witness,
                contract: &bundle.contract,
                artifact_hash,
                public_key_pem: &root.public_key_pem,
                expected_policy_id: witness.policy_id,
                observation: Some(observation),
            });
            assert!(report.ok, "{id} proof {index}: {:?}", report.errors);

            let mut input = AdmitInput::new(&bundle.contract, artifact_hash);
            input.observation = Some(observation);
            input.policy_id = witness.policy_id;
            input.trust_root = Some(&root);
            let fresh = admit(input).unwrap();
            let passed = |proof: &kaiwu_contracts::ScopedProofWitness| {
                proof
                    .rule_results
                    .iter()
                    .filter(|rule| rule.verdict == kaiwu_contracts::RuleVerdict::Pass)
                    .map(|rule| rule.rule_id.clone())
                    .collect::<Vec<_>>()
            };
            assert_eq!(fresh.engineering, witness.engineering, "{id} proof {index}");
            assert_eq!(fresh.admission, witness.admission, "{id} proof {index}");
            assert_eq!(passed(&fresh), passed(witness), "{id} proof {index}");
            assert_eq!(fresh.permissions, witness.permissions, "{id} proof {index}");
            for (expected, actual) in witness.rule_results.iter().zip(&fresh.rule_results) {
                assert_eq!(actual, expected, "{id} proof {index}, {}", expected.rule_id);
            }
            count[index] += 1;
        }
    }
    assert_eq!(count, [31, 31]);
    println!("62/62 signed repository proofs verified and re-adjudicated (31 primary, 31 React)");
}
