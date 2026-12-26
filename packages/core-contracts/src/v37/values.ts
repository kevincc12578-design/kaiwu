import { z } from 'zod';
import type { EUContractGraph } from '../contract.js';

export type Frozen<T> = { readonly [K in keyof T]: Frozen<T[K]> };

/** Independent trusted lookups, never taken from the submitted document. */
export interface Scope {
  readonly projectId: string;
  readonly revision: number;
  readonly authorize: (purpose: 'Origin' | 'License' | 'Permission' | 'Decision' |
    'Evidence' | 'Approval' | 'Review' | 'KnowledgeClaim' | 'KnowledgeUse' | 'KnowledgePin', id: string) => boolean;
  readonly eu: Frozen<EUContractGraph>;
}

export class WireError extends Error {
  constructor(readonly code: string) { super(code); }
}

export function ensure(ok: boolean, code: string): asserts ok {
  if (!ok) throw new WireError(code);
}

export const text = z.string().refine(s => !/[\uD800-\uDFFF]/u.test(s));
export const id = text.superRefine(s => {
  ensure(!/^\p{White_Space}*$/u.test(s) && [...s].length <= 128 &&
    s !== '.' && s !== '..' && !/^[a-z]:|[/\\\x00-\x1f\x7f-\x9f]/i.test(s), 'INVALID_ID');
});
export const nat = z.number().int().nonnegative().safe();
export const hash = z.string().length(64).regex(/^[a-f0-9]{64}$/);
export const time = z.string().refine(s => {
  if (!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|\+00:00)$/.test(s)) return false;
  const ms = Date.parse(s);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === s.slice(0, 10);
});

export function list<T extends z.ZodTypeAny>(item: T) {
  return z.array(item).superRefine(items => {
    const keys = new Set<string>();
    for (const value of items) {
      const key = Object.is(item, id) ? value : value?.id;
      if (typeof key !== 'string') continue;
      ensure(!keys.has(key), 'DUPLICATE_ID');
      keys.add(key);
    }
  });
}
