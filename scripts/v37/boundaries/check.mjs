import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path, { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const cyber = JSON.parse(readFileSync(root + 'assets/v37/editorial/headrig-cyber/headrig-project.json', 'utf8'));
const cyberFiles = new Set(Object.values(cyber.layeredPack.parts).map(({ path: assetPath }) => {
  if (!/^(parts|sides)\/\w+\.(png|jpe?g)$/.test(assetPath)) throw Error('Unsafe HeadRig asset');
  return '../../../../../assets/v37/editorial/headrig-cyber/' + assetPath + '?inline';
}));

// Strict acyclic C++20 layered architecture:
// base <- contracts/fonts/preview <- kernel/compiler & knowledge/media/motion/project <- verifier/server <- cli
export const cppAllowedDeps = {
  base: [],
  contracts: ['base'],
  fonts: ['base'],
  preview: ['base', 'contracts', 'fonts'],
  kernel: ['base', 'contracts', 'fonts', 'preview'],
  compiler: ['base', 'contracts', 'fonts', 'preview'],
  knowledge: ['base', 'contracts'],
  media: ['base', 'contracts', 'knowledge'],
  motion: ['base', 'contracts'],
  project: ['base', 'contracts', 'knowledge'],
  verifier: ['base', 'contracts'],
  server: ['base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier'],
  cli: ['base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server'],
};

const contracts = '@kaiwu/core-contracts';
const inputs = {
  'apps/workbench/src': [contracts, '@kaiwu/graphic-engine', '@kaiwu/live2d-runtime', '@kaiwu/brand-kit',
    '@kaiwu/theme-engine', '@kaiwu/layout-engine',
    '@kaiwu/graphic-engine/archive', '@kaiwu/graphic-engine/export',
    '@kaiwu/graphic-engine/path', '@kaiwu/graphic-engine/composite',
    '@kaiwu/graphic-engine/import-svg',
    '@kaiwu/graphic-engine/typography',
    '@kaiwu/graphic-engine/variants', '@kaiwu/graphic-engine/constraints',
    '@kaiwu/domain-3d/camera',
    'lucide-react', 'react', 'react-dom/client', 'zod'],
  'packages/graphic-engine/src': [contracts],
  'packages/brand-kit/src': [contracts, contracts + '/values'],
  'packages/verifier/src': [contracts, contracts + '/node-signing', 'playwright-core',
    'typescript', 'zod', 'node:child_process', 'node:crypto', 'node:fs', 'node:fs/promises',
    'node:http', 'node:module', 'node:os', 'node:path', 'node:stream/promises', 'node:url'],
};

export function cppIncludeGraph(repoRoot = root) {
  const srcRoot = path.join(repoRoot, 'cpp', 'src');
  if (!existsSync(srcRoot)) throw Error('Missing C++20 source root: ' + srcRoot);
  const moduleNames = readdirSync(srcRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const knownModules = new Set(moduleNames);
  const edges = {};
  const includeSites = [];

  for (const mod of moduleNames) {
    edges[mod] = new Set();
    const modDir = path.join(srcRoot, mod);
    const files = readdirSync(modDir, { recursive: true })
      .map((f) => String(f).replaceAll('\\', '/'))
      .filter((f) => /\.(?:hpp|h|cpp)$/.test(f))
      .sort();
    for (const rel of files) {
      const fullPath = path.join(modDir, rel);
      const repoFile = `cpp/src/${mod}/${rel}`;
      const lines = readFileSync(fullPath, 'utf8').split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const match = /^\s*#\s*include\s*"([^"]+)"/.exec(lines[i]);
        if (!match) continue;
        const inc = match[1].replaceAll('\\', '/');
        if (inc.includes('..')) {
          includeSites.push({ from: mod, to: inc, file: repoFile, line: i + 1, relativeTraversal: true });
          continue;
        }
        const target = inc.split('/')[0];
        if (knownModules.has(target) && target !== mod) {
          edges[mod].add(target);
          includeSites.push({ from: mod, to: target, file: repoFile, line: i + 1, relativeTraversal: false });
        }
      }
    }
  }

  return {
    modules: moduleNames,
    edges: Object.fromEntries(moduleNames.map((m) => [m, [...edges[m]].sort()])),
    includeSites,
  };
}

export function checkCppBoundaries(graphData) {
  const graph = {};
  const denied = [];
  const expectedModules = Object.keys(cppAllowedDeps).sort();

  for (const name of expectedModules) {
    if (!graphData.modules.includes(name)) {
      throw Error('Missing C++20 module ' + name);
    }
    graph[name] = [...(graphData.edges[name] ?? [])].sort();
  }
  for (const name of graphData.modules) {
    if (!Object.hasOwn(cppAllowedDeps, name)) {
      denied.push({ code: 'UNDECLARED_MODULE', file: 'cpp/src/' + name, dep: name });
    }
  }

  for (const site of graphData.includeSites ?? []) {
    if (site.relativeTraversal) {
      denied.push({ code: 'RELATIVE_INCLUDE_DENIED', file: site.file, line: site.line, dep: site.to });
      continue;
    }
    const allowed = cppAllowedDeps[site.from];
    if (allowed && !allowed.includes(site.to)) {
      denied.push({ code: 'DENIED', file: site.file, line: site.line, dep: site.to });
    }
  }

  // Also check graph edges directly in case callers inject synthetic edges without includeSites.
  const reported = new Set(denied.map((d) => `${d.file}|${d.dep}`));
  for (const [name, deps] of Object.entries(graph)) {
    const allowed = cppAllowedDeps[name] ?? [];
    for (const dep of deps) {
      const hasSite = (graphData.includeSites ?? []).some((s) => s.from === name && s.to === dep);
      if (!allowed.includes(dep) && !hasSite) {
        const key = `cpp/src/${name}|${dep}`;
        if (!reported.has(key)) {
          reported.add(key);
          denied.push({ code: 'DENIED', file: 'cpp/src/' + name, dep });
        }
      }
    }
  }

  // Explicit DFS cycle check across the module graph.
  const state = new Map(); // 0/undefined=unvisited, 1=visiting, 2=visited
  const stack = [];
  function visit(node) {
    state.set(node, 1);
    stack.push(node);
    for (const next of graph[node] ?? []) {
      const st = state.get(next);
      if (st === 1) {
        const idx = stack.indexOf(next);
        const cycle = [...stack.slice(idx), next];
        denied.push({ code: 'CYCLE_DETECTED', file: 'cpp/src/' + node, dep: cycle.join(' -> ') });
      } else if (!st) {
        visit(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  }
  for (const mod of expectedModules) {
    if (!state.get(mod)) visit(mod);
  }

  return { graph, denied };
}

export function checkSource(file, source) {
  const dir = Object.keys(inputs).find(base => file.startsWith(base + '/'));
  if (!dir) throw Error('Unscoped source ' + file);
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  if (tree.parseDiagnostics.length) throw Error('Cannot parse ' + file);
  const denied = [];
  function check(node, arg) {
    const dep = arg && ts.isStringLiteralLike(arg) ? arg.text : '<computed>';
    const target = posix.join(posix.dirname(file), dep.replaceAll('\\', '/'));
    if (/^apps\/workbench\/src\/v37\/editorial\/(HeadRig(Canvas|Toolbar)\.tsx|sceneImport\.ts)$/.test(file) &&
        !['react', '@kaiwu/live2d-runtime'].includes(dep) && !(file.endsWith('/HeadRigCanvas.tsx') && dep === './HeadRigToolbar')) {
      denied.push({ code: 'DENIED', file, dep });
      return;
    }
    // The local character pack is optional. Do not allow broad patterns or computed paths.
    if (file === 'apps/workbench/src/v37/character/localGuide.ts' && ts.isCallExpression(node) &&
        node.expression.getText(tree) === 'import.meta.glob' &&
        ['performance.json', 'rig.json', 'master.svg'].some(asset =>
          dep === '../../../../../assets/v37/character/xiaohe/' + asset)) return;
    if (ts.isImportDeclaration(node) && dep === '@kaiwu/graphic-engine/editorial' &&
        ['SceneMotionCanvas', 'SceneMotionToolbar'].some(name =>
          file === 'apps/workbench/src/v37/editorial/' + name + '.tsx')) return;
    if (file === 'apps/workbench/src/v37/editorial/EditorialStudio.tsx' && ts.isImportDeclaration(node) &&
        (cyberFiles.has(dep) || dep === '@kaiwu/graphic-engine/editorial' || dep === '@kaiwu/graphic-engine/editorial-motion' ||
          ['sclera', 'iris', 'upper-lash', 'lower-lash'].some(id =>
            dep === '../../../../../assets/v37/editorial/scene-motion/eye-' + id + '.png?inline') ||
          ['master', 'depth', 'masks', 'blink', 'mouth'].some(id =>
            dep === '../../../../../assets/v37/editorial/scene-motion/cherry-kiss-' + id + '.png?inline') ||
          ['crow-wings', 'cyber-suit', 'ink-branch', 'seashell-line', 'shrine-palace', 'statue-hands'].some(id =>
            dep === '../../../../../assets/v37/editorial/packs/' + id + '.png?inline') ||
          ['chronos-wings', 'fracture-bust', 'duality-sweet', 'duality-obsess'].some(id =>
            dep === '../../../../../assets/v37/editorial/' + id + '.png?inline'))) return;
    const barrel = /^apps\/workbench\/src(?:\/index(?:\.[jt]s)?)?$/i.test(target);
    if (inputs[dir].includes(dep) || (dep.startsWith('.') && target.startsWith(dir + '/') && !barrel)) return;
    // v3.6 public barrel re-exports the server factory. Browser code cannot import that barrel.
    if (file === 'apps/workbench/src/index.ts' && ts.isExportDeclaration(node) && dep === '../server/index.js') return;
    denied.push({ code: 'DENIED', file, line: tree.getLineAndCharacterOfPosition(node.getStart()).line + 1, dep });
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier))
      check(node, node.moduleSpecifier);
    if (ts.isExternalModuleReference(node)) check(node, node.expression);
    if (file.startsWith('apps/workbench/src/') && ts.isCallExpression(node) &&
        node.expression.getText(tree) === 'import.meta.glob') {
      const paths = node.arguments[0];
      if (paths && ts.isArrayLiteralExpression(paths)) {
        for (const path of paths.elements) check(node, path);
      } else check(node, paths);
    }
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.getText(tree) === 'require')) check(node, node.arguments[0]);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return denied;
}

if (import.meta.main) {
  const { graph, denied } = checkCppBoundaries(cppIncludeGraph());
  const counts = {};
  for (const dir of Object.keys(inputs)) {
    const files = readdirSync(root + dir, { recursive: true }).filter(f => /\.[cm]?[jt]sx?$/.test(f));
    if (!files.length) throw Error('Empty ' + dir);
    counts[dir] = files.length;
    for (const name of files) {
      const file = dir + '/' + name.replaceAll('\\', '/');
      denied.push(...checkSource(file, readFileSync(root + file, 'utf8')));
    }
  }
  console.log(JSON.stringify({ graph, counts, denied }, null, 2));
  if (denied.length) process.exitCode = 1;
}
