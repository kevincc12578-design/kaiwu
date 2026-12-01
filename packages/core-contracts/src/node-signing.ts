import { createPrivateKey, createPublicKey, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { chmodSync, linkSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { hashCanonical, sha256Hex } from './hash.js';
import type { AttestationSignature, TrustRootKeyMaterial } from './signing.js';

export { verifyCanonicalSignature } from './signature-verification.js';
export type { TrustRootKeyMaterial } from './signing.js';

const PRIVATE_KEY_FILE = 'verifier-private.pem';
const PUBLIC_KEY_FILE = 'verifier-public.pem';

export function resolveTrustRootDir(overrideDir?: string): string {
  return overrideDir ?? process.env.KAIWU_TRUST_ROOT_DIR ?? join(homedir(), '.kaiwu-trust-root', 'v36');
}

function readKey(path: string): string | undefined {
  try {
    if (!lstatSync(path).isFile()) throw new Error(`Expected a regular key file at ${path}.`);
    return readFileSync(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

function publishKey(path: string, pem: string, mode: number) {
  const temp = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temp, pem, { mode, flag: 'wx' });
  try {
    // Publish a complete key without replacing a concurrent initializer's key.
    linkSync(temp, path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  } finally {
    unlinkSync(temp);
  }
}

export function ensureTrustRoot(overrideDir?: string): TrustRootKeyMaterial {
  const trustRootDir = resolveTrustRootDir(overrideDir);
  mkdirSync(trustRootDir, { recursive: true, mode: 0o700 });
  if (!lstatSync(trustRootDir).isDirectory()) throw new Error('The trust root must be a real directory.');
  const privatePath = join(trustRootDir, PRIVATE_KEY_FILE);
  const publicPath = join(trustRootDir, PUBLIC_KEY_FILE);
  let privateKeyPem = readKey(privatePath);
  if (privateKeyPem === undefined) {
    if (readKey(publicPath) === undefined) {
      const { privateKey } = generateKeyPairSync('ed25519', {
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' },
      });
      publishKey(privatePath, privateKey, 0o600);
    }
    privateKeyPem = readKey(privatePath);
    if (privateKeyPem === undefined) throw new Error('The trust root public key exists without its private key.');
  }

  const privateKey = createPrivateKey(privateKeyPem);
  if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('The trust root private key must be Ed25519.');
  if (process.platform !== 'win32') chmodSync(privatePath, 0o600);
  const expectedPublicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString();
  if (readKey(publicPath) === undefined) publishKey(publicPath, expectedPublicKey, 0o644);
  const { keyId, publicKeyPem } = readTrustRootPublicKey(trustRootDir);
  const normalizedPublicKey = createPublicKey(publicKeyPem).export({ type: 'spki', format: 'pem' }).toString();
  if (normalizedPublicKey !== expectedPublicKey) throw new Error('The trust root key pair does not match.');
  return { trustRootDir, keyId, publicKeyPem, privateKeyPem };
}

export function readTrustRootPublicKey(overrideDir?: string): { keyId: string; publicKeyPem: string } {
  const publicKeyPem = readKey(join(resolveTrustRootDir(overrideDir), PUBLIC_KEY_FILE));
  if (publicKeyPem === undefined) throw new Error('The trust root public key is missing.');
  if (createPublicKey(publicKeyPem).asymmetricKeyType !== 'ed25519') throw new Error('The trust root public key must be Ed25519.');
  return { keyId: sha256Hex(publicKeyPem).slice(0, 16), publicKeyPem };
}

export function signCanonicalPayload(
  payload: unknown,
  privateKeyPem: string,
  keyId: string,
  signedAt = new Date().toISOString(),
): AttestationSignature {
  const privateKey = createPrivateKey(privateKeyPem);
  if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('An Ed25519 private key is required.');
  const payloadHash = hashCanonical(payload);
  const signature = sign(null, Buffer.from(payloadHash), privateKey).toString('base64url');
  return { keyId, algorithm: 'Ed25519', payloadHash, signature, signedAt };
}
