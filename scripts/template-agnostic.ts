import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const flagshipIdentifiers = [
  /veltrix|talmo|edith|quadrupole|kinetic[-_]?loaders|code[-_]?xr|haven|refract/,
  /defined[-_]?aurora|kevin[-_]?fde|atelier[-_]?os|kinetix[-_]?compute|aether[-_]?spatial|scrolltide|ui[-_]?moments|kinetix[-_]?studio|spatial[-_]?editorial/,
  /linear[-_]?issue|screen[-_]?studio|family[-_]?wallet|poolsuite|axiom[-_]?telemetry|resend[-_]?dev|raycast[-_]?command|nothing[-_]?dot|rauno[-_]?craft/,
  /amie[-_]?collab|weeksync[-_]?paper|daylight[-_]?eink|knob[-_]?hardware|nogood[-_]?brutal|fluxbeam[-_]?kinetix|data[-_]?charts|live[-_]?activities/,
  /--(?:df|kf|at|kx|ae|st|um)-|--(?:ln|ss|fm|ps|ax|rs|ry|nd|rn)-/,
  /--(?:am|ws|dl|kb|ng|fb|dc|la)-/,
].map(({ source }) => source).join('|');
export const compilerTemplateIdentifiers = new RegExp(`${flagshipIdentifiers}|\\bWEBGL_REGISTRY_IDS\\b`, 'i');
export const engineTemplateIdentifiers = new RegExp(`${flagshipIdentifiers}|--(?:vx|tm|ed|qp|kl|cx|hv|rf)-`, 'i');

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
