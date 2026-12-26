import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Inspector offers archive and existing file download', () => {
  const ui = readFileSync('apps/workbench/src/components/InspectorAssumptionsTab.tsx','utf8');
  assert.ok(ui.includes('kw37-export-source'));
  assert.ok(ui.includes('下载文件'));
});

import { createSourceArchive } from '../../../apps/workbench/src/lib/source-archive.ts';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = ['package.json', 'index.html', 'src/App.tsx', 'src/main.tsx', 'vite.config.ts', 'tsconfig.json'];
const fixture = (...paths) => ({
  target:'react-source', artifactHash:'fixture',
  files: [...base,...paths].map(path => ({path, content: path === 'package.json' ? '{}' : '开物\r\n色彩🎨'})),
});
for (const paths of [
  ['/root'], ['D:/x'], ['D:x'], ['\\\\server\\share'], ['a/../b'], ['a\\..\\x'], ['./b'],
  ['a//b'], ['nul.txt'], ['out./x'], ['file:stream'], ['a','a'], ['a','A'], ['a','a/b'],
  ['a/b','a'], ['SRC/c'], ['é','e\u0301'], ['KAIWU-SOURCE-MANIFEST.JSON'], ['PNPM-lock.yaml'],
  ['a\0b'], ['\ud800'],
]) {
  test('reject ' + JSON.stringify(paths), async () => {
    await assert.rejects(createSourceArchive(fixture(...paths), 'v36-dual'), /路径/);
  });
}
test('reject missing entry, wrong target and unavailable lock version', async () => {
  const input = fixture();
  input.files[0].content = '{"dependencies":{"react":"latest"}}';
  await assert.rejects(createSourceArchive(input,'v36-dual'), /依赖锁/);
  input.files.pop();
  await assert.rejects(createSourceArchive(input,'v36-dual'), /缺少源码文件/);
  await assert.rejects(createSourceArchive({...input,target:'single-file-html'},'v36-dual'), /React/);
});
test('ZIP independently verifies UTF-8 names, bytes, SHA-256 and legacy scope', async () => {
  const dir = mkdtempSync(join(tmpdir(),'a05-zip-'));
  try {
    const path = join(dir,'test.zip');
    const zip = await createSourceArchive(fixture('资料/中文🎨.txt'),'legacy-html');
    writeFileSync(path,new Uint8Array(await zip.arrayBuffer()));
    execFileSync('python',['tests/v37/A05/verify.py',path,'legacy']);
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
});
