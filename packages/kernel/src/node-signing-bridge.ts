import { ensureTrustRoot, signCanonicalPayload, verifyCanonicalSignature } from '@kaiwu/core-contracts/node-signing';
import type { AdmitInput } from './operators/admit.js';

export function createNodeSigningHooks(trustRootDir?: string): Required<Pick<AdmitInput, 'publicKeyPem' | 'signWitness' | 'verifyCollector'>> {
  const { keyId, publicKeyPem, privateKeyPem } = ensureTrustRoot(trustRootDir);
  if (!privateKeyPem) throw new Error('The current trust root cannot sign witnesses.');
  return {
    publicKeyPem,
    signWitness: (payload) => signCanonicalPayload(payload, privateKeyPem, keyId),
    verifyCollector: (payload, attestation) => verifyCanonicalSignature(payload, attestation, publicKeyPem),
  };
}
