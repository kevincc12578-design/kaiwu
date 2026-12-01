import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  DEFAULT_FORBIDDEN_PHRASES,
  hashCanonical,
  ParentToPreviewMessageSchema,
  PHYSICS_PRESETS,
} from '../src/index.js';

describe('@kaiwu/core-contracts', () => {
  it('produces deterministic canonical hashes regardless of key order', () => {
    const a = { z: 1, a: { c: 3, b: 2 } };
    const b = { a: { b: 2, c: 3 }, z: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(hashCanonical(a)).toBe(hashCanonical(b));
  });

  it('validates typed MessageChannel protocol frames', () => {
    const parsed = ParentToPreviewMessageSchema.parse({
      proto: 'kaiwu-3.5',
      rev: 'rev-1',
      type: 'SET_SIMULATION',
      theme: 'dark',
      reducedMotion: true,
      lowGpu: false,
    });
    expect(parsed.type).toBe('SET_SIMULATION');
    expect(DEFAULT_FORBIDDEN_PHRASES).toContain('仅供演示');
    expect(Object.keys(PHYSICS_PRESETS)).toEqual(['snappy', 'heavy-glass', 'silk']);
  });
});
