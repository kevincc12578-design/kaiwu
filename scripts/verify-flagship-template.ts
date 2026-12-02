import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { PolicyIdSchema } from '../packages/core-contracts/src/index.js';
import { injectFontsLink, resolveFontAsset } from '../packages/fonts/src/index.js';
import { createWitnessAuthority, createWitnessKernel } from '../packages/mcp-server/src/witness-runtime.js';
import { createVerifierRunner, resolveLocalChromiumPath } from '../packages/verifier/src/index.js';
import {
  DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries, parseTemplateContract, readTemplateSource, renderV34TemplateVerifiedHtml,
} from '../apps/workbench/server/v34-templates.js';
import { buildDualStandalone, collectArtifactProof, requireFullPass } from './dual-artifact-evidence.js';

function resolveChrome(): string {
  const envPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (envPath && fs.existsSync(envPath)) return envPath;
  const systemChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  if (process.platform === 'win32' && fs.existsSync(systemChrome)) return systemChrome;
  const fallback = resolveLocalChromiumPath();
  if (!fallback) throw new Error('No Chromium executable found.');
  return fallback;
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { 'shots-dir': { type: 'string' }, policy: { type: 'string' } },
  });
  if (positionals.length > 1) throw new Error('Usage: pnpm verify:template [projectId] [--policy id] [--shots-dir dir]');
  const entries = loadTemplateManifestEntries();
  const id = positionals[0] ?? entries[0]?.projectId;
  const entry = entries.find((item) => item.projectId === id);
  if (!entry) throw new Error(`Unknown template: ${id}`);
  const { projectId } = entry;
  const shotsDir = values['shots-dir'] ? path.resolve(values['shots-dir']) : null;
  const policyId = PolicyIdSchema.parse(values.policy ?? (entry.tier === 'chief_flagship' ? 'flagship_strict_v36' : 'standard_v36'));
  const contract = parseTemplateContract(entry, readTemplateSource(entry).contractJson);
  const authority = createWitnessAuthority(createWitnessKernel());
  if (entry.format === 'v36-dual') {
    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-verify-dual-'));
    try {
      if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });
      const artifact = await buildDualStandalone(contract, scratch);
      const proof = await collectArtifactProof(authority, contract, artifact, {
        policyId, executablePath: resolveChrome(), shotsDir: shotsDir ?? undefined,
      });
      requireFullPass(proof);
      console.log(`[VERIFY] ${projectId} · engineering=${proof.witness.engineering} · visual=${proof.witness.visual} · offline=true`);
      if (shotsDir) console.log(`[SHOTS] Saved ${proof.observation.visualShots?.length ?? 0} inspection screenshots to ${shotsDir}`);
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
    return;
  }
  const htmlPath = path.join(DEFAULT_TEMPLATE_ROOT, projectId, 'template.html');
  const rawHtml = fs.readFileSync(htmlPath, 'utf8');
  const tokenSections = ['surface', 'typography', 'layout', 'motion', 'spatial3d', 'narrative'] as const;
  const cssTokenCount = tokenSections.flatMap((k) => Object.values(contract.atoms[k])).filter((a) => a.cssVar).length;

  const hasRasterDataUri = /data:image\/(png|jpeg|jpg|webp|gif)/i.test(rawHtml);
  const hasExternalMedia = /(src|href)=["']https?:\/\//i.test(rawHtml);
  const hasBridgeAnchor = rawHtml.includes('<!-- KAIWU_V35_BRIDGE_SCRIPT -->');

  console.log(`[TEMPLATE] ${contract.projectId} (${contract.revision}) · ${contract.title}`);
  console.log(
    `[STATIC] bytes=${Buffer.byteLength(rawHtml, 'utf8')} | nodes=${contract.nodes.length} | edges=${contract.edges.length} | cssTokens=${cssTokenCount} | domains=${contract.activeDomains.join(',')}`,
  );
  console.log(
    `[PURITY] rasterDataUri=${hasRasterDataUri} | externalSrcHref=${hasExternalMedia} | bridgeAnchor=${hasBridgeAnchor}`,
  );

  if (hasExternalMedia) throw new Error('External http/https src or href found in template HTML.');
  if (!hasBridgeAnchor) throw new Error('Missing <!-- KAIWU_V35_BRIDGE_SCRIPT --> placeholder.');

  const rendered = await renderV34TemplateVerifiedHtml({
    projectId: contract.projectId,
    controlOrigin: 'http://127.0.0.1:0',
    revision: contract.revision,
  });
  if (!rendered) throw new Error(`Could not render ${projectId}`);
  const { html: htmlForVerify, artifactHash } = rendered;

  const chromePath = resolveChrome();
  const tempArtifactDir = await mkdtemp(path.join(tmpdir(), `kaiwu-tpl-${projectId}-`));
  try {
    fs.writeFileSync(path.join(tempArtifactDir, 'index.html'), htmlForVerify, 'utf8');
    const verifier = createVerifierRunner();
    const observation = await verifier.runIsolated({
      contract,
      artifactDir: tempArtifactDir,
      sourceDir: tempArtifactDir,
      trustRootDir: authority.trustRootDir,
      artifactHash,
      executablePath: chromePath,
      timeoutMs: 45_000,
    });
    const witness = authority.admit({ contract, observation, artifactHash, policyId });
    const checked = authority.verify({ witness, contract, artifactHash, observation, expectedPolicyId: policyId });

    console.log(
      `[ADMIT] ${witness.admission} (${witness.summary.passed}/${witness.summary.totalActive}, F:${witness.summary.failed} U:${witness.summary.unknown})`,
    );
    for (const r of witness.ruleResults.filter((x) => x.verdict !== 'NOT_APPLICABLE')) {
      console.log(`  [${r.verdict}] ${r.ruleId}: ${r.metric}`);
    }
    console.log(`[VERIFY] policy=${policyId} · engineering=${witness.engineering} · visual=${witness.visual} · offline=${checked.ok}`);
    if (!checked.ok) throw new Error(`Offline verification: ${checked.errors.map(({ code }) => code).join(', ')}`);
    if (!witness.permissions.productionExport) {
      throw new Error(`Admission failed: ${witness.admission}`);
    }
  } finally {
    await rm(tempArtifactDir, { recursive: true, force: true });
  }

  if (shotsDir) {
    fs.mkdirSync(shotsDir, { recursive: true });
    const linkedHtml = injectFontsLink(rawHtml);
    const server = createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      const pathname = req.url?.split('?', 1)[0] ?? '/';
      if (pathname === '/' || pathname === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(req.method === 'HEAD' ? undefined : linkedHtml);
        return;
      }
      const asset = resolveFontAsset(pathname);
      if (asset) {
        res.writeHead(200, { 'content-type': asset.contentType, 'cache-control': asset.cacheControl });
        res.end(req.method === 'HEAD' ? undefined : asset.content);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as { port: number }).port;
    const browser = await chromium.launch({
      executablePath: chromePath,
      headless: true,
      args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist'],
    });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(shotsDir, `${projectId}_desktop_top.png`) });

      const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      for (const ratio of [0.25, 0.5, 0.75, 1.0]) {
        await page.evaluate((r) => {
          const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          window.scrollTo({ top: Math.round(max * r), left: 0, behavior: 'instant' });
        }, ratio);
        await page.waitForTimeout(550);
        await page.screenshot({ path: path.join(shotsDir, `${projectId}_desktop_p${Math.round(ratio * 100)}.png`) });
      }

      await page.evaluate(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        document.documentElement.setAttribute('data-low-gpu', 'true');
      });
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(shotsDir, `${projectId}_low_gpu.png`) });
      await page.evaluate(() => document.documentElement.setAttribute('data-low-gpu', 'false'));

      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(450);
      await page.screenshot({ path: path.join(shotsDir, `${projectId}_mobile_390.png`) });
      console.log(`[SHOTS] Saved 7 inspection screenshots to ${shotsDir} (scrollHeight=${scrollHeight}px)`);
    } finally {
      await browser.close();
      server.close();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
