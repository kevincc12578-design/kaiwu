import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { stagePlan } from '../../../apps/workbench/src/v37/character/stage.ts';

const require = createRequire(resolve('apps/workbench/package.json'));
const { build } = require('vite');
const out = process.env.TEMP;
test('confirmed decisions, conflict, overlap and stale revision', () => {
  const identity = { projectId: 'x', revision: 2, inputRoot: 'a'.repeat(64) };
  const scene = { identity, assets: [{ id: 'asset' }], unresolved: [],
    sources: [{ id: 's', assetId: 'asset', track: 'audio', spanUs: [100,200] }],
    findings: ['a','b'].map(id => ({ id, sourceIds: ['s'], target: id, kind: 'confirmed', decisionRef: 'd', value: id })) };
  const grant = { identity, approvalRef: 'ok', expiresAt: Date.now()+5000, revoked: new AbortController().signal,
    sceneId: '1', paragraphs: [{ findingId: 'a', sourceId: 's', decisionRef: 'd', intent: 'highlight' }] };
  const run = (p = scene, g = grant) => stagePlan(p,'1',g);
  assert.equal(run().cues[0].expression, 'emphasis');
  assert.deepEqual(run(), run(JSON.parse(JSON.stringify(scene))));
  assert.throws(() => run({...scene, unresolved: ['a']}));
  assert.throws(() => run(scene, {...grant, identity: {...identity, revision: 1}}));
  assert.throws(() => run(scene, {...grant, paragraphs: [...grant.paragraphs, {...grant.paragraphs[0], findingId: 'b'}]}));
  assert.throws(() => run(scene, {...grant, revoked: AbortSignal.abort()}));
  scene.findings[0].kind = 'inferred';
  assert.throws(() => run());
});

test('pose → Core mouth → update (port only)', async () => {
  const { createPlayer } = await import('../../../packages/live2d-runtime/src/web.ts');
  const gl = new Proxy({ isContextLost: () => false, getError: () => 0, NO_ERROR: 0 },
    {get: (obj,k) => obj[k] ?? (() => {})});
  const values = Float32Array.of(0);
  const calls = [];
  const user = { model: { saveParameters(){}, loadParameters(){}, update(){ calls.push(values[0]); } },
    coreParameters: {ids:['mouth'], minimumValues: Float32Array.of(0), maximumValues: Float32Array.of(2),
      defaultValues: Float32Array.of(0), values },
    pose: { updateParameters(){ values[0] = -1; } }, motionManager: gl, expressionManager: gl,
    loadModel(){}, createRenderer(){}, getRenderer: () => gl, getModelMatrix(){}, release(){} };
  const player = createPlayer({width:100,height:100,getContext: () => gl}, {newUserModel: () => user, newMatrix: () => gl});
  await player.load({ motions: [], expressions: [], textures: [] }, new AbortController().signal);
  assert.throws(() => player.bind([]), /手工校准/);
  player.bind([{name:'LipSync',target:'Parameter',ids:['mouth']}]);
  for (const level of [.75,0]) { player.setLevel(level); player.draw(0); }
  assert.deepEqual(calls,[1.5,0]);
  player.dispose();
});

test('Chrome interaction, interruption, revocation and fallback', async t => {
  const result = await build({ configFile:false, logLevel:'error', cacheDir:join(out,'vite'),
    esbuild:{jsx:'automatic'}, define:{'process.env.NODE_ENV':'"production"'},
    resolve:{alias:{react:resolve('apps/workbench/node_modules/react'),
      'react-dom':resolve('apps/workbench/node_modules/react-dom')}},
    build:{ write:false, lib:{entry:resolve('tests/v37/L10/fixture.jsx'),name:'fixture',formats:['iife']} } });
  const wav = Buffer.alloc(44+48000);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32);
  wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(48000,40);
  for(let i=0;i<24000;i++) wav.writeInt16LE(Math.round(4000*Math.sin(i*.2)),44+2*i);
  const server = createServer((req,res) => {
    if (req.url === '/tone') return res.end(wav);
    if (req.url === '/app.js') { res.setHeader('Content-Type','text/javascript'); return res.end(result[0].output[0].code); }
    res.setHeader('Content-Type','text/html; charset=utf-8'); res.end('<meta charset="utf-8"><div id="root"></div><script src="/app.js"></script>');
  });
  await new Promise(ok => server.listen(0,'127.0.0.1',ok));
  t.after(() => server.close());
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:360,height:780}});
  page.setDefaultTimeout(4500);
  page.on('pageerror', e => console.error(e));
  page.on('console', msg => console.log(msg.text()));
  await page.addInitScript(() => {
    const {createObjectURL, revokeObjectURL} = URL;
    const active = new Set();
    window.activeAudio = () => active.size;
    URL.createObjectURL = blob => {
      const url = createObjectURL(blob);
      if (blob.type === 'audio/wav') active.add(url);
      return url;
    };
    URL.revokeObjectURL = url => { active.delete(url); revokeObjectURL(url); };
  });
  await page.goto('http://127.0.0.1:'+server.address().port);
  const show = (kind,id) => page.evaluate(([k,i]) => mount(k,i),[kind,id]);
  const button = name => page.getByRole('button',{ name, exact:true });
  const visible = text => page.getByText(text,{exact:true}).first().waitFor();
  const count = action => page.evaluate(a => events.filter(e => e.action===a).length,action);
  await show('none');
  await visible('请确认讲解段落并批准当前场景');
  assert(await button('问候').isDisabled());
  await show();
  await visible('小禾 · 本地矢量演示');
  assert.equal(await page.evaluate(() => activeAudio()),1);
  await button('问候').dblclick();
  await visible('您好，欢迎了解我们的产品。');
  assert.equal(await count('greet'),1);
  await visible('待机');
  await button('播报').dblclick();
  await page.waitForFunction(() => document.querySelector('audio').currentTime > .1);
  assert.equal(await count('play'),1);
  await page.locator('svg').waitFor();
  await page.screenshot({path:join(out,'demo.png')});
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await button('继续').waitFor();
  assert(await page.locator('audio').evaluate(a => a.paused));
  await button('继续').click();
  await page.getByRole('slider').fill('1800000');
  await page.getByRole('combobox').selectOption('2');
  assert.equal(await page.locator('audio').evaluate(a => a.playbackRate),2);
  await page.waitForFunction(() => events.some(e => e.action==='cue:b'));
  assert.equal(await count('cue:a'),1);
  await visible('待机');
  await button('播报').click();
  await show('local-demo','two');
  await page.waitForFunction(() => events.some(e => e.sceneId==='two'));
  assert(await page.locator('audio').evaluate(a => a.paused));
  await button('播报').click();
  await button('回到待机').click();
  await visible('待机');
  await button('播报').click();
  await page.evaluate(() => muteVoice());
  await visible('语音授权已失效，请重新确认');
  await visible('重点介绍展品');
  await page.evaluate(() => revoke());
  await visible('舞台授权已失效，请重新确认');
  assert.equal(await page.locator('details').count(),0);
  await show('denied');
  await visible('静态展示 · 未获许可');
  await show('sim');
  await visible('角色预览 · SIM');
  await button('播报').click();
  await page.locator('canvas').evaluate(c => c.getContext('webgl').getExtension('WEBGL_lose_context').loseContext());
  await visible('静态展示 · 图形上下文丢失');
  assert.equal(await page.evaluate(() => live),0);
  assert(await page.locator('img').isVisible());
  assert(await page.locator('audio').evaluate(a => !a.paused));
  await visible('重点介绍展品');
  await page.emulateMedia({reducedMotion:'reduce'});
  await show('silent');
  await visible('减少动效 · 静态展示');
  await visible('无可用的已批准音轨，请阅读字幕');
  assert(await button('播报').isDisabled());
  assert(await page.locator('img').evaluate(img => img.naturalWidth>0));
  await page.screenshot({path:join(out,'fallback.png')});
  const resources = [];
  for (let i=0; i<3; i++) {
    await show('local-demo',String(i));
    await button('播报').click();
    resources.push(await page.evaluate(() => activeAudio()));
    await show('none');
    await visible('请确认讲解段落并批准当前场景');
    resources.push(await page.evaluate(() => activeAudio()));
  }
  assert.deepEqual(resources,[1,0,1,0,1,0]);
  writeFileSync(join(out,'events.json'),JSON.stringify({resources, events:await page.evaluate(() => events)},null,2));
});
