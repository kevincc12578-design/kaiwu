import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

export const compilerTemplateIdentifiers = /veltrix|talmo|edith|quadrupole|kinetic[-_]?loaders|code[-_]?xr|haven|refract|\bWEBGL_REGISTRY_IDS\b/i;
export const engineTemplateIdentifiers = /veltrix|talmo|edith|quadrupole|kinetic[-_]?loaders|code[-_]?xr|haven|refract|--(?:vx|tm|ed|qp|kl|cx|hv|rf)-/i;

export async function assertTemplateAgnostic(repoRoot: string, dirs: readonly string[], disallowed: RegExp) {
  const violations: string[] = [];
  for (const dir of dirs) {
    const entries = await readdir(path.join(repoRoot, dir), { recursive: true, withFileTypes: true });
    for (const entry of entries.filter((file) => file.isFile())) {
      const file = path.join(entry.parentPath, entry.name);
      const lines = (await readFile(file, 'utf8')).split(/\r?\n/);
      for (const [index, line] of lines.entries()) {
        const match = line.match(disallowed);
        if (match) violations.push(`${path.relative(repoRoot, file)}:${index + 1} (${match[0]})`);
      }
    }
  }
  assert.deepEqual(violations.sort(), [], 'Source contains template-specific identifiers');
}
