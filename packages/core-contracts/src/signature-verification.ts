import { verifyEd25519Hash } from '#platform-crypto';
import { hashCanonical, sha256Hex } from './hash.js';
import { AttestationSignatureSchema } from './signing.js';
import type { AttestationSignature } from './signing.js';

export function verifyCanonicalSignature(
  payload: unknown,
  attestation: AttestationSignature,
  publicKeyPem: string,
): { ok: boolean; reason?: string } {
  try {
    const parsed = AttestationSignatureSchema.safeParse(attestation);
    if (!parsed.success) return { ok: false, reason: 'Malformed attestation.' };
    if (parsed.data.keyId !== sha256Hex(publicKeyPem).slice(0, 16)) {
      return { ok: false, reason: 'Attestation belongs to a different trust root.' };
    }
    const payloadHash = hashCanonical(payload);
    if (payloadHash !== parsed.data.payloadHash) return { ok: false, reason: 'Attestation payload hash differs.' };
    return verifyEd25519Hash(payloadHash, parsed.data.signature, publicKeyPem);
  } catch {
    return { ok: false, reason: 'Unable to verify the Ed25519 attestation.' };
  }
}
