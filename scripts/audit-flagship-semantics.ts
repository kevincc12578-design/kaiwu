import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { auditContractSemantics, type SemanticHealth } from '../packages/core-contracts/src/index.js';
import { listTemplates, loadTemplateContract } from '../packages/mcp-server/src/templates-support.js';

const DEFAULT_TEMPLATES_ROOT = fileURLToPath(new URL('../apps/workbench/templates/v34/', import.meta.url));

export interface FlagshipSemanticsAuditEntry {
  projectId: string;
  format: 'v36-dual' | 'legacy-html';
  strict: boolean;
  health?: SemanticHealth;
  error?: string;
}

export interface FlagshipSemanticsAuditSummary {
  ok: boolean;
  results: FlagshipSemanticsAuditEntry[];
  strictCount: number;
  strictFailures: FlagshipSemanticsAuditEntry[];
}

export function auditFlagshipSemantics(options?: {
  project?: string;
  templatesRoot?: string;
}): FlagshipSemanticsAuditSummary {
  const templatesRoot = options?.templatesRoot ?? DEFAULT_TEMPLATES_ROOT;
  const project = options?.project;
  const entries = listTemplates(templatesRoot);
  if (entries.length === 0) throw new Error('No templates found in apps/workbench/templates/v34/manifest.json.');
  const selected = project === undefined ? entries : entries.filter(({ projectId }) => projectId === project);
  if (selected.length === 0) throw new Error(`Unknown template project: ${project}`);

  const results: FlagshipSemanticsAuditEntry[] = selected.map(({ projectId, format }) => {
    const strict = format === 'v36-dual';
    try {
      const contract = loadTemplateContract(projectId, templatesRoot);
      return { projectId, format, strict, health: auditContractSemantics(contract, { strict }) };
    } catch (error) {
      return { projectId, format, strict, error: error instanceof Error ? error.message : String(error) };
    }
  });

  const strictResults = results.filter(({ strict }) => strict);
  const strictFailures = strictResults.filter(({ health }) => !health?.ok || health.score < 100);
  return {
    ok: strictFailures.length === 0,
    results,
    strictCount: strictResults.length,
    strictFailures,
  };
}

function main() {
  const { values: { project } } = parseArgs({ options: { project: { type: 'string' } } });
  const { results, ok } = auditFlagshipSemantics({ project });

  console.table(results.map(({ projectId, format, strict, health }) => ({
    project: projectId,
    format,
    health: `${health?.score ?? 0}/100`,
    'EUs with briefs': health ? `${health.stats.briefedEuCount}/${health.stats.euCount}` : '—',
    'Locks with rationale': health ? `${health.stats.lockedWithRationaleCount}/${health.stats.lockedCount}` : '—',
    'Replayable edges': health?.stats.replayableEdgeCount ?? '—',
    status: !health ? 'Invalid contract' : strict ? (health.ok && health.score === 100 ? 'Pass' : 'Fail') : 'Advisory',
  })));

  if (!ok) process.exitCode = 1;
  for (const { projectId, strict, health, error } of results) {
    if (error !== undefined) {
      console.warn(`[SEMANTICS] ${projectId} · Invalid contract\n${error}`);
    } else if (health?.issues.length && (strict || project !== undefined)) {
      console.log(`[SEMANTICS] ${projectId} · ${health.score}/100`);
      for (const { code, path: issuePath, message, severity } of health.issues) {
        console.log(`  ${severity} ${code} (${issuePath}) · ${message}`);
      }
    }
  }
}

const isDirectRun = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  try {
    main();
  } catch (error) {
    console.error(`[SEMANTICS] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
