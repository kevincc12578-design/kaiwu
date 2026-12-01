import { z } from 'zod';

export const Sha256DigestSchema = z.string().regex(/^sha256:[0-9a-f]{64}$/);

export const AttestationSignatureSchema = z.object({
  keyId: z.string().min(8),
  algorithm: z.literal('Ed25519'),
  payloadHash: Sha256DigestSchema,
  signature: z.string().min(32),
  signedAt: z.string().min(1),
});
export type AttestationSignature = z.infer<typeof AttestationSignatureSchema>;

export interface TrustRootKeyMaterial {
  trustRootDir: string;
  keyId: string;
  publicKeyPem: string;
  privateKeyPem?: string;
}
