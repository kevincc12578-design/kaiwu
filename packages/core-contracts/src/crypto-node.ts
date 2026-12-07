import { createHash, createPublicKey, verify } from 'node:crypto';

export function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

export function verifyEd25519Hash(payloadHash: string, signature: string, publicKeyPem: string) {
  const key = createPublicKey(publicKeyPem);
  const bytes = Buffer.from(signature, 'base64url');
  if (key.asymmetricKeyType !== 'ed25519' || bytes.length !== 64 || bytes.toString('base64url') !== signature) {
    return { ok: false, reason: 'Invalid Ed25519 public key or signature encoding.' };
  }
  return verify(null, Buffer.from(payloadHash), key, bytes)
    ? { ok: true }
    : { ok: false, reason: 'Ed25519 signature did not verify.' };
}
