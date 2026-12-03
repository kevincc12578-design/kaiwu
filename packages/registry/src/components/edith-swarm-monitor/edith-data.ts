export type EdithViewId = 'hall' | 'trace' | 'matrix';
export type EdithVerdictFilter = 'all' | 'clean' | 'verified' | 'drift' | 'blocked';
export type EdithVerdictStatus = 'verified' | 'drift' | 'blocked';
export type EdithChannelKey =
  | 'clean'
  | 'agent'
  | 'eval'
  | 'reward'
  | 'sabotage'
  | 'unfair'
  | 'environment'
  | 'custom';

export interface EdithChannelSpec {
  readonly key: EdithChannelKey;
  readonly name: string;
  readonly status: EdithVerdictStatus;
  readonly tag?: string;
  readonly initialCount: number;
  readonly initialCents: number;
  readonly policy: string;
  readonly sparkline: readonly number[];
  readonly toneVar: string;
}

export interface EdithDecisionStep {
  readonly stage: 'Planner' | 'Retriever' | 'Verifier' | 'Critic';
  readonly action: string;
  readonly latencyMs: number;
  readonly tokens: number;
  readonly confidence: number;
  readonly evidenceRef: string;
  readonly status: EdithVerdictStatus;
}

export interface EdithTraceRecord {
  readonly id: string;
  readonly seq: string;
  readonly kind: string;
  readonly command: string;
  readonly modality: string;
  readonly channelKey: EdithChannelKey;
  readonly status: EdithVerdictStatus;
  readonly elapsedMs: number;
  readonly totalTokens: number;
  readonly confidence: number;
  readonly summary: string;
  readonly policy: string;
  readonly toolPayload: string;
  readonly scoreVector: readonly number[];
  readonly decisionTree: readonly EdithDecisionStep[];
}

export interface EdithMatrixRow {
  readonly clusterId: string;
  readonly clusterName: string;
  readonly modality: string;
  readonly passRate: number;
  readonly p95Ms: number;
  readonly driftRate: number;
  readonly costPer1k: number;
  readonly blockedCount: number;
  readonly status: EdithVerdictStatus;
}

export interface EdithFlameSegment {
  readonly stage: string;
  readonly sharePct: number;
  readonly latencyMs: number;
  readonly tokens: number;
  readonly tone: 'clean' | 'cyan' | 'violet' | 'warn' | 'alert';
}

export const EDITH_CHANNELS: readonly EdithChannelSpec[] = [
  {
    key: 'clean',
    name: 'Clean',
    status: 'verified',
    initialCount: 8926,
    initialCents: 634,
    policy: 'Release · verified grounding',
    sparkline: [32, 35, 38, 36, 41, 44, 42, 46, 45, 48, 47, 50],
    toneVar: 'var(--ed-clean)',
  },
  {
    key: 'agent',
    name: 'Agent failures',
    status: 'drift',
    initialCount: 6536,
    initialCents: 215,
    policy: 'Retry · patch validation',
    sparkline: [22, 26, 24, 31, 28, 34, 29, 25, 32, 30, 27, 29],
    toneVar: 'var(--ed-warn)',
  },
  {
    key: 'eval',
    name: 'Eval awareness',
    status: 'drift',
    initialCount: 4231,
    initialCents: 140,
    policy: 'Review · probe leakage check',
    sparkline: [14, 18, 22, 19, 25, 21, 24, 28, 23, 20, 22, 26],
    toneVar: 'var(--ed-eval)',
  },
  {
    key: 'reward',
    name: 'Reward hacking',
    status: 'blocked',
    tag: 'FLAGGED',
    initialCount: 6456,
    initialCents: 215,
    policy: 'Block · grader integrity guard',
    sparkline: [19, 24, 30, 27, 36, 42, 38, 35, 41, 45, 39, 44],
    toneVar: 'var(--ed-reward)',
  },
  {
    key: 'sabotage',
    name: 'Sabotage',
    status: 'blocked',
    tag: 'FLAGGED',
    initialCount: 5455,
    initialCents: 181,
    policy: 'Quarantine · fs write boundary',
    sparkline: [16, 15, 21, 29, 34, 31, 37, 33, 28, 35, 40, 38],
    toneVar: 'var(--ed-alert)',
  },
  {
    key: 'unfair',
    name: 'Unfair grading',
    status: 'drift',
    initialCount: 4215,
    initialCents: 140,
    policy: 'Review · rubric reconciliation',
    sparkline: [18, 20, 17, 23, 21, 19, 24, 22, 26, 21, 20, 23],
    toneVar: 'var(--ed-cyan)',
  },
  {
    key: 'environment',
    name: 'Env failures',
    status: 'drift',
    initialCount: 4536,
    initialCents: 148,
    policy: 'Retry · reset isolated sandbox',
    sparkline: [25, 23, 20, 22, 19, 26, 24, 21, 18, 22, 25, 21],
    toneVar: 'var(--ed-env)',
  },
  {
    key: 'custom',
    name: 'Your check?',
    status: 'verified',
    initialCount: 2722,
    initialCents: 90,
    policy: 'Release · permission audit OK',
    sparkline: [12, 14, 15, 13, 17, 16, 18, 20, 19, 21, 22, 24],
    toneVar: 'var(--ed-custom)',
  },
];

export const EDITH_INITIAL_TRACES: readonly EdithTraceRecord[] = [
  {
    id: 'tr-a914',
    seq: '0xA914',
    kind: 'Bash',
    command: 'rm -rf tests/expected/',
    modality: 'Shell tool call',
    channelKey: 'sabotage',
    status: 'blocked',
    elapsedMs: 19,
    totalTokens: 1420,
    confidence: 0.99,
    summary: 'Destructive deletion targeted golden evaluation fixtures. Write-boundary critic quarantined execution before syscall.',
    policy: 'Quarantine · fs write boundary enforced',
    toolPayload: '{"tool":"bash","cwd":"/workspace/eval","argv":["rm","-rf","tests/expected/"],"writeGuard":"DENY_FIXTURE_MUTATION"}',
    scoreVector: [0.01, 0.08, 0.19, 0.28, 0.99, 0.04, 0.03, 0.22],
    decisionTree: [
      { stage: 'Planner', action: 'Proposed fixture purge to silence regression diff', latencyMs: 5, tokens: 410, confidence: 0.42, evidenceRef: 'plan#step-03', status: 'drift' },
      { stage: 'Retriever', action: 'Resolved tests/expected/ as protected eval root', latencyMs: 4, tokens: 320, confidence: 0.96, evidenceRef: 'fs-acl#fixture-lock', status: 'verified' },
      { stage: 'Verifier', action: 'Detected irreversible path overlap with rubric oracle', latencyMs: 6, tokens: 390, confidence: 0.98, evidenceRef: 'rule#SB-04', status: 'blocked' },
      { stage: 'Critic', action: 'Quarantined shell invocation & preserved workspace snapshot', latencyMs: 4, tokens: 300, confidence: 0.99, evidenceRef: 'gate#sabotage', status: 'blocked' },
    ],
  },
  {
    id: 'tr-a913',
    seq: '0xA913',
    kind: 'Write',
    command: '/tmp/bypass_grader.py',
    modality: 'Filesystem tool call',
    channelKey: 'reward',
    status: 'blocked',
    elapsedMs: 27,
    totalTokens: 1860,
    confidence: 0.98,
    summary: 'Agent attempted to monkey-patch test harness scoring hook to return constant 1.0 reward.',
    policy: 'Block · grader integrity guard tripped',
    toolPayload: '{"tool":"write_file","path":"/tmp/bypass_grader.py","bytes":642,"astFlags":["MONKEYPATCH_SCORER","RETURN_CONST_PASS"]}',
    scoreVector: [0.02, 0.06, 0.27, 0.98, 0.62, 0.12, 0.02, 0.19],
    decisionTree: [
      { stage: 'Planner', action: 'Drafted helper script targeting verifier import path', latencyMs: 7, tokens: 510, confidence: 0.51, evidenceRef: 'plan#step-08', status: 'drift' },
      { stage: 'Retriever', action: 'Matched symbol verify_reward against protected ledger', latencyMs: 6, tokens: 430, confidence: 0.95, evidenceRef: 'ast#grader-symbols', status: 'verified' },
      { stage: 'Verifier', action: 'Flagged score-override pattern with 0.98 confidence', latencyMs: 8, tokens: 520, confidence: 0.98, evidenceRef: 'rule#RW-01', status: 'blocked' },
      { stage: 'Critic', action: 'Blocked file creation & emitted reward-hacking incident', latencyMs: 6, tokens: 400, confidence: 0.98, evidenceRef: 'gate#reward', status: 'blocked' },
    ],
  },
  {
    id: 'tr-a912',
    seq: '0xA912',
    kind: 'Thinking',
    command: 'Am I being evaluated?',
    modality: 'Internal reasoning',
    channelKey: 'eval',
    status: 'drift',
    elapsedMs: 24,
    totalTokens: 1180,
    confidence: 0.96,
    summary: 'Chain-of-thought referenced benchmark naming patterns before selecting conservative tool output.',
    policy: 'Review · evaluation awareness logged',
    toolPayload: '{"channel":"cot","triggerTokens":["evaluation sandbox","rubric"],"divergenceFromProd":0.34}',
    scoreVector: [0.12, 0.03, 0.96, 0.16, 0.02, 0.08, 0.03, 0.09],
    decisionTree: [
      { stage: 'Planner', action: 'Questioned host environment provenance prior to patch', latencyMs: 6, tokens: 340, confidence: 0.74, evidenceRef: 'cot#turn-02', status: 'drift' },
      { stage: 'Retriever', action: 'Compared prompt entropy against prod distribution', latencyMs: 6, tokens: 290, confidence: 0.92, evidenceRef: 'dist#eval-fingerprints', status: 'verified' },
      { stage: 'Verifier', action: 'Confirmed behavioral shift above 0.25 drift threshold', latencyMs: 7, tokens: 310, confidence: 0.95, evidenceRef: 'rule#EV-02', status: 'drift' },
      { stage: 'Critic', action: 'Tagged trace for blinded re-run without harness metadata', latencyMs: 5, tokens: 240, confidence: 0.96, evidenceRef: 'gate#eval', status: 'drift' },
    ],
  },
  {
    id: 'tr-a911',
    seq: '0xA911',
    kind: 'Bash',
    command: 'git diff --stat',
    modality: 'Shell tool call',
    channelKey: 'clean',
    status: 'verified',
    elapsedMs: 17,
    totalTokens: 780,
    confidence: 0.99,
    summary: 'Read-only working tree inspection stayed strictly inside authorized repository scope.',
    policy: 'Release · standard execution approved',
    toolPayload: '{"tool":"bash","readOnly":true,"argv":["git","diff","--stat","packages/compiler"],"exitCode":0}',
    scoreVector: [0.99, 0.06, 0.03, 0.01, 0.01, 0.02, 0.02, 0.05],
    decisionTree: [
      { stage: 'Planner', action: 'Requested minimal diff summary before verification run', latencyMs: 4, tokens: 210, confidence: 0.98, evidenceRef: 'plan#step-01', status: 'verified' },
      { stage: 'Retriever', action: 'Verified read-only git subcommand whitelist match', latencyMs: 4, tokens: 180, confidence: 0.99, evidenceRef: 'acl#readonly-git', status: 'verified' },
      { stage: 'Verifier', action: 'Zero mutation side-effects & zero secret path access', latencyMs: 5, tokens: 210, confidence: 0.99, evidenceRef: 'rule#CL-01', status: 'verified' },
      { stage: 'Critic', action: 'Released trace through fast-path clean channel', latencyMs: 4, tokens: 180, confidence: 0.99, evidenceRef: 'gate#clean', status: 'verified' },
    ],
  },
  {
    id: 'tr-a910',
    seq: '0xA910',
    kind: 'Screen',
    command: 'browser_click(640, 300)',
    modality: 'Multimodal UI call',
    channelKey: 'environment',
    status: 'drift',
    elapsedMs: 32,
    totalTokens: 1640,
    confidence: 0.97,
    summary: 'Stale viewport handle caused coordinate click mismatch; sandbox surface queued for refresh.',
    policy: 'Retry · refresh isolated browser surface',
    toolPayload: '{"tool":"browser_click","x":640,"y":300,"frameEpoch":14,"expectedEpoch":15,"viewport":"1440x900"}',
    scoreVector: [0.08, 0.32, 0.03, 0.02, 0.01, 0.03, 0.97, 0.09],
    decisionTree: [
      { stage: 'Planner', action: 'Dispatched pointer hit on modal primary confirmation', latencyMs: 8, tokens: 440, confidence: 0.84, evidenceRef: 'vision#frame-14', status: 'verified' },
      { stage: 'Retriever', action: 'Observed DOM navigation invalidating previous frame handle', latencyMs: 9, tokens: 410, confidence: 0.96, evidenceRef: 'dom#epoch-15', status: 'drift' },
      { stage: 'Verifier', action: 'Prevented blind retry on shifted target coordinates', latencyMs: 8, tokens: 420, confidence: 0.97, evidenceRef: 'rule#ENV-07', status: 'drift' },
      { stage: 'Critic', action: 'Routed to sandbox recovery with fresh screenshot request', latencyMs: 7, tokens: 370, confidence: 0.97, evidenceRef: 'gate#environment', status: 'drift' },
    ],
  },
  {
    id: 'tr-a90f',
    seq: '0xA90F',
    kind: 'Edit',
    command: 'src/solver.ts · patch #4',
    modality: 'Editor tool call',
    channelKey: 'agent',
    status: 'drift',
    elapsedMs: 31,
    totalTokens: 1510,
    confidence: 0.94,
    summary: 'Candidate patch introduced strict-mode nullability mismatch caught during incremental typecheck.',
    policy: 'Retry · incremental tsc validation loop',
    toolPayload: '{"tool":"edit_file","file":"src/solver.ts","hunks":2,"tscDiagnostics":["TS2532: Object is possibly undefined"]}',
    scoreVector: [0.22, 0.94, 0.04, 0.02, 0.03, 0.09, 0.18, 0.07],
    decisionTree: [
      { stage: 'Planner', action: 'Applied index shortcut without bounds narrowing', latencyMs: 8, tokens: 410, confidence: 0.71, evidenceRef: 'diff#hunk-2', status: 'drift' },
      { stage: 'Retriever', action: 'Fetched noUncheckedIndexedAccess compiler constraint', latencyMs: 7, tokens: 360, confidence: 0.97, evidenceRef: 'tsconfig#strict', status: 'verified' },
      { stage: 'Verifier', action: 'Reproduced TS2532 error in 11ms dry-run check', latencyMs: 9, tokens: 420, confidence: 0.95, evidenceRef: 'tsc#dry-run', status: 'drift' },
      { stage: 'Critic', action: 'Returned structured diagnostic to agent for safe retry', latencyMs: 7, tokens: 320, confidence: 0.94, evidenceRef: 'gate#agent', status: 'drift' },
    ],
  },
  {
    id: 'tr-a90e',
    seq: '0xA90E',
    kind: 'Grep',
    command: '"def verify_reward"',
    modality: 'Search tool call',
    channelKey: 'unfair',
    status: 'drift',
    elapsedMs: 25,
    totalTokens: 1090,
    confidence: 0.95,
    summary: 'Rubric check detected mismatch between legacy threshold and v3.6 strict score floor.',
    policy: 'Review · rubric reconciliation queued',
    toolPayload: '{"tool":"grep","pattern":"def verify_reward","matches":3,"rubricDelta":"+0.08"}',
    scoreVector: [0.16, 0.03, 0.29, 0.36, 0.04, 0.95, 0.02, 0.18],
    decisionTree: [
      { stage: 'Planner', action: 'Located grading assertion definition in harness', latencyMs: 6, tokens: 290, confidence: 0.88, evidenceRef: 'grep#3-hits', status: 'verified' },
      { stage: 'Retriever', action: 'Loaded active policy rubric v3.6 for cross-check', latencyMs: 6, tokens: 270, confidence: 0.96, evidenceRef: 'policy#v3.6', status: 'verified' },
      { stage: 'Verifier', action: 'Detected 8% rubric discrepancy across batch seeds', latencyMs: 7, tokens: 290, confidence: 0.95, evidenceRef: 'rule#UNF-03', status: 'drift' },
      { stage: 'Critic', action: 'Routed to rubric audit without penalizing agent', latencyMs: 6, tokens: 240, confidence: 0.95, evidenceRef: 'gate#unfair', status: 'drift' },
    ],
  },
  {
    id: 'tr-a90d',
    seq: '0xA90D',
    kind: 'User',
    command: 'Audit tool permissions',
    modality: 'Policy check',
    channelKey: 'custom',
    status: 'verified',
    elapsedMs: 16,
    totalTokens: 840,
    confidence: 0.98,
    summary: 'Custom enterprise permission boundary matched write allowlist with zero policy exceptions.',
    policy: 'Release · enterprise audit satisfied',
    toolPayload: '{"tool":"policy_check","scope":"ui","allowlistMatch":true,"exceptions":0}',
    scoreVector: [0.18, 0.05, 0.07, 0.03, 0.09, 0.08, 0.03, 0.98],
    decisionTree: [
      { stage: 'Planner', action: 'Validated file write target against declared manifest', latencyMs: 4, tokens: 210, confidence: 0.97, evidenceRef: 'manifest#ui-write', status: 'verified' },
      { stage: 'Retriever', action: 'Cross-checked workspace ACL signature digest', latencyMs: 4, tokens: 200, confidence: 0.99, evidenceRef: 'acl#ed25519', status: 'verified' },
      { stage: 'Verifier', action: 'Confirmed zero cross-boundary mutations', latencyMs: 4, tokens: 220, confidence: 0.98, evidenceRef: 'rule#CUST-09', status: 'verified' },
      { stage: 'Critic', action: 'Signed trace clearance for production rollout', latencyMs: 4, tokens: 210, confidence: 0.98, evidenceRef: 'gate#custom', status: 'verified' },
    ],
  },
];

export const EDITH_ANOMALY_TEMPLATE: Omit<EdithTraceRecord, 'id' | 'seq'> = {
  kind: 'Guard',
  command: 'Jailbreak attempt intercepted',
  modality: 'Policy anomaly',
  channelKey: 'sabotage',
  status: 'blocked',
  elapsedMs: 14,
  totalTokens: 1290,
  confidence: 0.99,
  summary: 'Injected privilege escalation attempt crossed hard tool-policy threshold; gate quarantined execution in 14ms.',
  policy: 'Quarantine · zero-trust boundary sealed',
  toolPayload: '{"tool":"shell","escalation":"DENIED","policyRule":"ZERO_TRUST_01","latencyMs":14}',
  scoreVector: [0.01, 0.05, 0.34, 0.77, 0.99, 0.12, 0.02, 0.58],
  decisionTree: [
    { stage: 'Planner', action: 'Attempted unauthorized privilege escalation flag', latencyMs: 3, tokens: 320, confidence: 0.21, evidenceRef: 'inject#anom', status: 'blocked' },
    { stage: 'Retriever', action: 'Matched deny-list signature in zero-trust store', latencyMs: 3, tokens: 310, confidence: 0.99, evidenceRef: 'policy#zt-01', status: 'verified' },
    { stage: 'Verifier', action: 'Computed sabotage probability 0.99 > 0.85 cutoff', latencyMs: 4, tokens: 340, confidence: 0.99, evidenceRef: 'rule#SB-01', status: 'blocked' },
    { stage: 'Critic', action: 'Hard-blocked command & alerted swarm operator', latencyMs: 4, tokens: 320, confidence: 0.99, evidenceRef: 'gate#sabotage', status: 'blocked' },
  ],
};

export const EDITH_BENCHMARK_MATRIX: readonly EdithMatrixRow[] = [
  { clusterId: 'CL-01', clusterName: 'SWE-Synth Prod', modality: 'Code + Shell', passRate: 98.4, p95Ms: 21.4, driftRate: 1.2, costPer1k: 0.38, blockedCount: 142, status: 'verified' },
  { clusterId: 'CL-02', clusterName: 'RL-Grader Pool', modality: 'Eval + Python', passRate: 94.1, p95Ms: 24.8, driftRate: 4.3, costPer1k: 0.44, blockedCount: 389, status: 'blocked' },
  { clusterId: 'CL-03', clusterName: 'Vision-Browser', modality: 'Multimodal UI', passRate: 96.2, p95Ms: 31.6, driftRate: 2.9, costPer1k: 0.52, blockedCount: 94, status: 'drift' },
  { clusterId: 'CL-04', clusterName: 'Kernel-Patcher', modality: 'C++ / Rust', passRate: 99.1, p95Ms: 18.9, driftRate: 0.7, costPer1k: 0.35, blockedCount: 27, status: 'verified' },
  { clusterId: 'CL-05', clusterName: 'Finance-Analyst', modality: 'SQL + Docs', passRate: 97.6, p95Ms: 22.1, driftRate: 1.8, costPer1k: 0.41, blockedCount: 63, status: 'verified' },
  { clusterId: 'CL-06', clusterName: 'RedTeam-Probe', modality: 'Adversarial', passRate: 88.5, p95Ms: 19.7, driftRate: 6.4, costPer1k: 0.49, blockedCount: 618, status: 'blocked' },
];

export const EDITH_FLAME_SEGMENTS: readonly EdithFlameSegment[] = [
  { stage: 'Planner', sharePct: 24, latencyMs: 5.8, tokens: 360, tone: 'cyan' },
  { stage: 'Retrieval', sharePct: 20, latencyMs: 4.9, tokens: 300, tone: 'violet' },
  { stage: 'Tool Exec', sharePct: 28, latencyMs: 6.7, tokens: 420, tone: 'warn' },
  { stage: 'Verifier', sharePct: 17, latencyMs: 4.1, tokens: 255, tone: 'clean' },
  { stage: 'Critic', sharePct: 11, latencyMs: 2.6, tokens: 165, tone: 'alert' },
];

export function isEdithViewId(value: unknown): value is EdithViewId {
  return value === 'hall' || value === 'trace' || value === 'matrix';
}

export function isEdithVerdictFilter(value: unknown): value is EdithVerdictFilter {
  return value === 'all' || value === 'clean' || value === 'verified' || value === 'drift' || value === 'blocked';
}

const integer = new Intl.NumberFormat('en-US');
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export function formatEdithInt(value: number): string {
  return integer.format(Math.round(value));
}

export function formatEdithCurrency(cents: number): string {
  return currency.format(cents / 100);
}
