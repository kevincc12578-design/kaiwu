import { createHash } from 'node:crypto';
import { mkdtemp, rm, stat, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sha256Hex as browserHash } from '../src/crypto-browser.js';
import { ensureTrustRoot, readTrustRootPublicKey, signCanonicalPayload, verifyCanonicalSignature } from '../src/node-signing.js';

describe('portable contract hashes and the Node trust root', () => {
  it('matches the Node SHA-256 digest in the browser implementation', () => {
    const values = ['', 'abc', '开物🙂'.repeat(42), new Uint8Array(55).fill(223), new Uint8Array(56).fill(223)];
    for (const value of values) expect(browserHash(value)).toBe(createHash('sha256').update(value).digest('hex'));
  });

  it('recovers the public key from the persisted Ed25519 private key', async () => {
    const trustRoot = await mkdtemp(join(tmpdir(), 'kaiwu-trust-test-'));
    try {
      const original = ensureTrustRoot(trustRoot);
      if (process.platform !== 'win32') {
        expect((await stat(join(trustRoot, 'verifier-private.pem'))).mode & 0o777).toBe(0o600);
      }
      const payload = { observationId: 'test', size: 3 };
      const signature = signCanonicalPayload(payload, original.privateKeyPem!, original.keyId);
      await unlink(join(trustRoot, 'verifier-public.pem'));
      ensureTrustRoot(trustRoot);
      const { keyId, publicKeyPem } = readTrustRootPublicKey(trustRoot);
      expect(keyId).toBe(original.keyId);
      expect(verifyCanonicalSignature({ size: 3, observationId: 'test' }, signature, publicKeyPem)).toEqual({ ok: true });
      expect(verifyCanonicalSignature({ ...payload, size: 4 }, signature, publicKeyPem).ok).toBe(false);
    } finally {
      await rm(trustRoot, { recursive: true, force: true });
    }
  });
});
