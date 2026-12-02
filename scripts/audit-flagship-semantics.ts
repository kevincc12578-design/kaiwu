import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { auditContractSemantics } from '../packages/core-contracts/src/index.js';
import { listTemplates, loadTemplateContract } from '../packages/mcp-server/src/templates-support.js';

const templatesRoot = fileURLToPath(new URL('../apps/workbench/templates/v34/', import.meta.url));

function main() {
  const { values: { project } } = parseArgs({ options: { project: { type: 'string' } } });
  const entries = listTemplates(templatesRoot);
  if (entries.length === 0) throw new Error('No templates found in apps/workbench/templates/v34/manifest.json.');
  const selected = project === undefined ? entries : entries.filter(({ projectId }) => projectId === project);
  if (selected.length === 0) throw new Error(`Unknown template project: ${project}`);

  const results = selected.map(({ projectId, format }) => {
    const strict = format === 'v36-dual';
    try {
      const contract = loadTemplateContract(projectId, templatesRoot);
      return { projectId, format, strict, health: auditContractSemantics(contract, { strict }) };
    } catch (error) {
      return { projectId, format, strict, error: error instanceof Error ? error.message : String(error) };
    }
  });

  console.table(results.map(({ projectId, format, strict, health }) => ({
    project: projectId,
    format,
    health: `${health?.score ?? 0}/100`,
    'EUs with briefs': health ? `${health.stats.briefedEuCount}/${health.stats.euCount}` : '—',
    'Locks with rationale': health ? `${health.stats.lockedWithRationaleCount}/${health.stats.lockedCount}` : '—',
    'Replayable edges': health?.stats.replayableEdgeCount ?? '—',
    status: !health ? 'Invalid contract' : strict ? (health.ok && health.score === 100 ? 'Pass' : 'Fail') : 'Advisory',
  })));

  for (const { projectId, strict, health, error } of results) {
    if (strict && (!health?.ok || health.score < 100)) process.exitCode = 1;
    if (error !== undefined) {
      console.warn(`[SEMANTICS] ${projectId} · Invalid contract\n${error}`);
    } else if (health?.issues.length && (strict || project !== undefined)) {
      console.log(`[SEMANTICS] ${projectId} · ${health.score}/100`);
      for (const { code, path, message, severity } of health.issues) {
        console.log(`  ${severity} ${code} (${path}) · ${message}`);
      }
    }
  }
}

try {
  main();
} catch (error) {
  console.error(`[SEMANTICS] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
