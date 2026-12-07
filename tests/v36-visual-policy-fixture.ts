import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

// This subprocess exercises the published endpoint with the same kernel and a separately loaded opt-in policy.
const policyUrl = new URL('../packages/core-contracts/policies/kaiwu-policies.json', import.meta.url);
const presets = JSON.parse(await readFile(policyUrl, 'utf8')) as Array<{
  id: string;
  requireVisualSignoffForExport: boolean;
  visualBudgetsByBranch: { APP_WORKBENCH: { max_header_ratio: number } };
}>;
for (const preset of presets) {
  preset.requireVisualSignoffForExport = true;
  if (preset.id === 'flagship_strict_v36') preset.visualBudgetsByBranch.APP_WORKBENCH.max_header_ratio = 0.001;
}
const hooks = registerHooks({
  load(url, context, nextLoad) {
    if (url === policyUrl.href) return { format: 'json', shortCircuit: true, source: JSON.stringify(presets) };
    return nextLoad(url, context);
  },
});
try {
  const { checkVisualReview } = await import('./v36-wave34-workbench.js');
  const [repoRoot, scratch, chromePath, trustRootDir] = process.argv.slice(2);
  if (!repoRoot || !scratch || !chromePath || !trustRootDir) throw new Error('Missing visual policy fixture arguments');
  console.log(await checkVisualReview({ repoRoot, scratch, chromePath, trustRootDir }));
} finally {
  hooks.deregister();
}
