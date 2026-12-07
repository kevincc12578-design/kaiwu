use std::{
    env, fmt, fs,
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use ed25519_dalek::pkcs8::spki::der::pem::LineEnding;
use ed25519_dalek::{
    Signature, Signer, SigningKey, Verifier, VerifyingKey,
    pkcs8::{DecodePrivateKey, DecodePublicKey, EncodePrivateKey, EncodePublicKey, KeypairBytes},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{ContractError, hash_canonical_value, sha256_hex};

const PRIVATE_KEY_FILE: &str = "verifier-private.pem";
const PUBLIC_KEY_FILE: &str = "verifier-public.pem";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AttestationSignature {
    pub key_id: String,
    pub algorithm: String,
    pub payload_hash: String,
    pub signature: String,
    pub signed_at: String,
}

pub struct TrustRootMaterial {
    pub dir: PathBuf,
    pub key_id: String,
    pub public_key_pem: String,
    pub private_key_pem: Option<String>,
}

impl fmt::Debug for TrustRootMaterial {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("TrustRootMaterial")
            .field("dir", &self.dir)
            .field("key_id", &self.key_id)
            .field("has_private_key", &self.private_key_pem.is_some())
            .finish()
    }
}

pub fn resolve_trust_root_dir(override_dir: Option<&Path>) -> PathBuf {
    if let Some(dir) = override_dir {
        return dir.to_path_buf();
    }
    if let Some(dir) = env::var_os("KAIWU_TRUST_ROOT_DIR") {
        return PathBuf::from(dir);
    }
    #[cfg(windows)]
    let home = env::var_os("USERPROFILE").or_else(|| env::var_os("HOME"));
    #[cfg(not(windows))]
    let home = env::var_os("HOME").or_else(|| env::var_os("USERPROFILE"));
    home.map(PathBuf::from)
        .or_else(env::home_dir)
        .unwrap_or_default()
        .join(".kaiwu-trust-root")
        .join("v36")
}

pub fn compute_key_id(public_key_pem: &str) -> String {
    sha256_hex(public_key_pem.as_bytes())[..16].to_owned()
}

pub fn load_or_create_trust_root(
    override_dir: Option<&Path>,
) -> Result<TrustRootMaterial, ContractError> {
    let dir = resolve_trust_root_dir(override_dir);
    let mut builder = fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    builder
        .create(&dir)
        .map_err(|error| io_error(&dir, error))?;
    if !fs::symlink_metadata(&dir)
        .map_err(|error| io_error(&dir, error))?
        .is_dir()
    {
        return Err(root_error(&dir, "expected a real directory"));
    }

    let private_path = dir.join(PRIVATE_KEY_FILE);
    let public_path = dir.join(PUBLIC_KEY_FILE);
    let private_pem = match read_key(&private_path)? {
        Some(pem) => pem,
        None => {
            if read_key(&public_path)?.is_none() {
                let mut seed = [0u8; 32];
                random_fill(&mut seed)?;
                let signing_key = SigningKey::from_bytes(&seed);
                // Node exports PKCS#8 PrivateKeyInfo without an embedded public key.
                let mut keypair = KeypairBytes::from(&signing_key);
                keypair.public_key = None;
                let pem = keypair.to_pkcs8_pem(LineEnding::LF).map_err(key_error)?;
                publish_key(&private_path, &pem, 0o600)?;
            }
            read_key(&private_path)?
                .ok_or_else(|| root_error(&dir, "the public key exists without its private key"))?
        }
    };

    let expected_public = SigningKey::from_pkcs8_pem(&private_pem)
        .map_err(key_error)?
        .verifying_key();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&private_path, fs::Permissions::from_mode(0o600))
            .map_err(|error| io_error(&private_path, error))?;
    }
    if read_key(&public_path)?.is_none() {
        let pem = expected_public
            .to_public_key_pem(LineEnding::LF)
            .map_err(key_error)?;
        publish_key(&public_path, &pem, 0o644)?;
    }

    let mut material = load_public_trust_root(Some(&dir))?;
    let actual_public =
        VerifyingKey::from_public_key_pem(&material.public_key_pem).map_err(key_error)?;
    if actual_public != expected_public {
        return Err(root_error(&dir, "the public and private keys do not match"));
    }
    material.private_key_pem = Some(private_pem);
    Ok(material)
}

pub fn load_public_trust_root(
    override_dir: Option<&Path>,
) -> Result<TrustRootMaterial, ContractError> {
    let dir = resolve_trust_root_dir(override_dir);
    let path = dir.join(PUBLIC_KEY_FILE);
    let public_key_pem = read_key(&path)?.ok_or_else(|| root_error(&path, "missing public key"))?;
    VerifyingKey::from_public_key_pem(&public_key_pem).map_err(key_error)?;
    Ok(TrustRootMaterial {
        dir,
        key_id: compute_key_id(&public_key_pem),
        public_key_pem,
        private_key_pem: None,
    })
}

pub fn sign_payload_value(
    payload: &Value,
    trust_root: &TrustRootMaterial,
    signed_at: &str,
) -> Result<AttestationSignature, ContractError> {
    if signed_at.is_empty() {
        return Err(ContractError::Signature("signedAt must be nonempty"));
    }
    let private_pem = trust_root
        .private_key_pem
        .as_deref()
        .ok_or_else(|| root_error(&trust_root.dir, "missing private key"))?;
    let signing_key = SigningKey::from_pkcs8_pem(private_pem).map_err(key_error)?;
    let public_key =
        VerifyingKey::from_public_key_pem(&trust_root.public_key_pem).map_err(key_error)?;
    if signing_key.verifying_key() != public_key
        || compute_key_id(&trust_root.public_key_pem) != trust_root.key_id
    {
        return Err(root_error(&trust_root.dir, "inconsistent signing material"));
    }
    let payload_hash = hash_canonical_value(payload);
    let signature = signing_key.sign(payload_hash.as_bytes());
    Ok(AttestationSignature {
        key_id: trust_root.key_id.clone(),
        algorithm: "Ed25519".into(),
        payload_hash,
        signature: URL_SAFE_NO_PAD.encode(signature.to_bytes()),
        signed_at: signed_at.into(),
    })
}

pub fn verify_payload_signature(
    payload: &Value,
    attestation: &AttestationSignature,
    public_key_pem: &str,
) -> Result<(), ContractError> {
    if attestation.algorithm != "Ed25519" {
        return Err(ContractError::Signature("algorithm must be Ed25519"));
    }
    if attestation.signed_at.is_empty() {
        return Err(ContractError::Signature("signedAt must be nonempty"));
    }
    if attestation.key_id != compute_key_id(public_key_pem) {
        return Err(ContractError::Signature(
            "keyId differs from the supplied trust root",
        ));
    }
    if attestation.payload_hash != hash_canonical_value(payload) {
        return Err(ContractError::Signature(
            "payloadHash differs from the canonical payload",
        ));
    }
    let encoding_error =
        ContractError::Signature("expected a canonical unpadded base64url signature");
    let bytes = URL_SAFE_NO_PAD
        .decode(&attestation.signature)
        .map_err(|_| {
            ContractError::Signature("expected a canonical unpadded base64url signature")
        })?;
    let bytes: [u8; 64] = bytes.try_into().map_err(|_| {
        ContractError::Signature("expected a canonical unpadded base64url signature")
    })?;
    if URL_SAFE_NO_PAD.encode(bytes) != attestation.signature {
        return Err(encoding_error);
    }
    let verifying_key = VerifyingKey::from_public_key_pem(public_key_pem).map_err(key_error)?;
    verifying_key
        .verify(
            attestation.payload_hash.as_bytes(),
            &Signature::from_bytes(&bytes),
        )
        .map_err(|_| ContractError::Signature("signature did not verify"))
}

fn read_key(path: &Path) -> Result<Option<String>, ContractError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() => fs::read_to_string(path)
            .map(Some)
            .map_err(|error| io_error(path, error)),
        Ok(_) => Err(root_error(path, "expected a regular key file")),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(io_error(path, error)),
    }
}

fn publish_key(path: &Path, pem: &str, mode: u32) -> Result<(), ContractError> {
    let mut nonce = [0u8; 16];
    random_fill(&mut nonce)?;
    let mut name = path.as_os_str().to_os_string();
    name.push(format!(".{}.tmp", hex::encode(nonce)));
    let temp = PathBuf::from(name);
    let mut options = fs::OpenOptions::new();
    options.create_new(true).write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(mode);
    }
    #[cfg(not(unix))]
    let _ = mode;
    let mut file = options
        .open(&temp)
        .map_err(|error| io_error(&temp, error))?;
    let written = file
        .write_all(pem.as_bytes())
        .and_then(|()| file.sync_all());
    drop(file);
    let published = written
        .map_err(|error| io_error(&temp, error))
        .and_then(|()| {
            // A hard link publishes the complete file without replacing a competing initializer.
            match fs::hard_link(&temp, path) {
                Ok(()) => Ok(()),
                Err(error) if error.kind() == ErrorKind::AlreadyExists => Ok(()),
                Err(error) => Err(io_error(path, error)),
            }
        });
    let removed = fs::remove_file(&temp).map_err(|error| io_error(&temp, error));
    published.and(removed)
}

fn random_fill(bytes: &mut [u8]) -> Result<(), ContractError> {
    getrandom::fill(bytes).map_err(|error| ContractError::Random(error.to_string()))
}

fn io_error(path: &Path, source: std::io::Error) -> ContractError {
    ContractError::Io {
        path: path.to_path_buf(),
        source,
    }
}

fn root_error(path: &Path, reason: &'static str) -> ContractError {
    ContractError::TrustRoot {
        path: path.to_path_buf(),
        reason,
    }
}

fn key_error(error: impl fmt::Display) -> ContractError {
    ContractError::Key(error.to_string())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    const NODE_PUBLIC_KEY: &str = "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA6kpsY+KcUgq+9VB7Ey7F+ZVHdq6+vnuSQh7qaRRG0iw=\n-----END PUBLIC KEY-----\n";
    const NODE_SIGNATURE: &str =
        "BcpJ2n1cJcuIXy3SFTZZDsU9UNH5aSBaAk3yT9I5hW-V3RpwfNu7bHjzqJUhpZR-Fkin2MiGjIplqr2zqjmQBQ";

    #[test]
    fn signs_the_same_71_byte_hash_as_node() {
        let private_key = KeypairBytes {
            secret_key: [7; 32],
            public_key: None,
        };
        let material = TrustRootMaterial {
            dir: PathBuf::new(),
            key_id: "5cc558a6d81dbb98".into(),
            public_key_pem: NODE_PUBLIC_KEY.into(),
            private_key_pem: Some(
                private_key
                    .to_pkcs8_pem(LineEnding::LF)
                    .unwrap()
                    .to_string(),
            ),
        };
        let payload = json!({"z": -0.0, "a": 1});
        let signed = sign_payload_value(&payload, &material, "2026-12-02T00:00:00.000Z").unwrap();
        assert_eq!(
            signed.payload_hash,
            "sha256:b55af27c4bd5f02ebeca8f901b84d2940b22e7bea7230e4d06f275d903bfdd72"
        );
        assert_eq!(signed.payload_hash.len(), 71);
        assert_eq!(signed.signature, NODE_SIGNATURE);
        verify_payload_signature(&payload, &signed, NODE_PUBLIC_KEY).unwrap();

        let mut modified = signed.clone();
        for invalid in [
            format!("{NODE_SIGNATURE}="),
            format!("{}R", &NODE_SIGNATURE[..85]),
            "AA".into(),
        ] {
            modified.signature = invalid;
            assert!(verify_payload_signature(&payload, &modified, NODE_PUBLIC_KEY).is_err());
        }
        modified.signature = format!("A{}", &NODE_SIGNATURE[1..]);
        assert!(verify_payload_signature(&payload, &modified, NODE_PUBLIC_KEY).is_err());
        assert!(
            verify_payload_signature(&payload, &signed, &NODE_PUBLIC_KEY.replace('\n', "\r\n"))
                .is_err()
        );
    }

    struct TempRoot(PathBuf);

    impl TempRoot {
        fn new() -> Self {
            let mut nonce = [0u8; 16];
            random_fill(&mut nonce).unwrap();
            let path = env::temp_dir().join(format!("kaiwu-contracts-{}", hex::encode(nonce)));
            fs::create_dir(&path).unwrap();
            Self(path)
        }
    }

    impl Drop for TempRoot {
        fn drop(&mut self) {
            for file in [PRIVATE_KEY_FILE, PUBLIC_KEY_FILE] {
                let path = self.0.join(file);
                if path.is_file() {
                    fs::remove_file(path).unwrap();
                }
            }
            fs::remove_dir(&self.0).unwrap();
        }
    }

    #[test]
    fn concurrent_initializers_keep_one_lf_key_pair_and_repair_a_missing_public_key() {
        let root = TempRoot::new();
        let ids = std::thread::scope(|scope| {
            let threads: Vec<_> = (0..4)
                .map(|_| scope.spawn(|| load_or_create_trust_root(Some(&root.0)).unwrap().key_id))
                .collect();
            threads
                .into_iter()
                .map(|thread| thread.join().unwrap())
                .collect::<Vec<_>>()
        });
        assert!(ids.iter().all(|id| id == &ids[0]));
        let public = load_public_trust_root(Some(&root.0)).unwrap();
        assert_eq!(public.key_id, ids[0]);
        assert!(public.private_key_pem.is_none());
        assert!(!public.public_key_pem.contains('\r'));
        let private = fs::read_to_string(root.0.join(PRIVATE_KEY_FILE)).unwrap();
        assert!(!private.contains('\r'));
        assert!(
            KeypairBytes::from_pkcs8_pem(&private)
                .unwrap()
                .public_key
                .is_none()
        );
        fs::remove_file(root.0.join(PUBLIC_KEY_FILE)).unwrap();
        let recovered = load_or_create_trust_root(Some(&root.0)).unwrap();
        assert_eq!(recovered.public_key_pem, public.public_key_pem);
        assert_eq!(recovered.private_key_pem, Some(private));
    }

    #[test]
    fn preserves_an_existing_public_key_without_a_private_key() {
        let root = TempRoot::new();
        let path = root.0.join(PUBLIC_KEY_FILE);
        fs::write(&path, NODE_PUBLIC_KEY).unwrap();
        assert!(load_or_create_trust_root(Some(&root.0)).is_err());
        assert_eq!(fs::read_to_string(path).unwrap(), NODE_PUBLIC_KEY);
        assert!(!root.0.join(PRIVATE_KEY_FILE).exists());
        assert_eq!(
            load_public_trust_root(Some(&root.0)).unwrap().key_id,
            "5cc558a6d81dbb98"
        );
    }
}
