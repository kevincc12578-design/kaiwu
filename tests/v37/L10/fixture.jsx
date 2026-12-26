import { createRoot } from 'react-dom/client';
import { CharacterStage } from '../../../apps/workbench/src/components/CharacterStage';
import { openLipSync } from '../../../packages/live2d-runtime/src';
import still from '../../../assets/v37/character/xiaohe/master.svg?inline';

const root = createRoot(document.getElementById('root'));
const identity = { projectId: 'local', revision: 1, inputRoot: 'a'.repeat(64), schemaVersion: '3.7.0' };
const ref = { projectId: 'local', revision: 1, sourceId: 'track', assetSha256: 'b'.repeat(64), spanUs: [0,3000000] };
const scene = { identity, assets: [{ id: 'a', sha256: ref.assetSha256 }], unresolved: [],
  sources: ['track','a','b'].map((id,i) => ({ id, assetId: 'a', track: 'audio',
    spanUs: [[0,3000000],[0,1500000],[1500000,3000000]][i] })),
  findings: ['a','b'].map((id,i) => ({ id, target: id, sourceIds: [id], kind: 'confirmed',
    decisionRef: id, value: ['欢迎参观日衡展台','重点介绍展品'][i] })) };
const events = [];
let controller, voiceControl;
// Synthetic port for real browser context loss. No SDK or model assets.
async function syntheticVisual(revoked) {
  const encode = value => new TextEncoder().encode(JSON.stringify(value)).buffer;
  const entry = 'demo.model3.json';
  const image = await new Promise(ok => document.createElement('canvas').toBlob(ok));
  const map = new Map([
    [entry, encode({Version:3, FileReferences:{Moc:'file', Textures:['png'],
      Motions:{demo:[{File:'clip'}]}, Expressions:[{Name:'demo',File:'face'}]}})],
    ['file',encode('synthetic')], ['png',await image.arrayBuffer()], ['clip',encode({})], ['face',encode({})],
  ]);
  const files = [];
  for (const [path,data] of map) {
    const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
      .map(x => x.toString(16).padStart(2,'0')).join('');
    files.push({path,sha256,kind:path==='png'?'texture':path==='file'?'model':'material'});
  }
  const noop = () => {};
  const methods = new Proxy({startMotionPriority:()=>1}, {get:(o,k)=>o[k]??noop});
  const framework = {version:'SIM',coreVersion:()=>1,newMatrix:()=>methods,deleteMotion:noop,
    newUserModel() {
      window.live++;
      return { model:methods, motionManager:methods, expressionManager:methods,
        coreParameters:{ids:['mouth'],minimumValues:Float32Array.of(0),maximumValues:Float32Array.of(1),
          defaultValues:Float32Array.of(0),values:Float32Array.of(0)},
        loadModel:noop,loadMotion:()=>1,loadExpression:()=>1,createRenderer:noop,
        getRenderer:()=>methods,getModelMatrix:noop,release(){window.live--;} };
    }};
  return {framework, motions:{idle:'demo/0',greet:'demo/0',explain:'demo/0'},
    expressions:{natural:'demo',smile:'demo',emphasis:'demo'},
    authorize:async()=>({entry,package:{files,groups:[{name:'LipSync',target:'Parameter',ids:['mouth']}]},
      sdk:'SIM',core:1,expiresAt:Date.now()+60000,revoked,read:async file=>map.get(file.path)})};
}
window.live = 0;
async function mount(kind = 'local-demo', sceneId = 'one') {
  const bytes = new Uint8Array(await (await fetch('/tone')).arrayBuffer());
  const replaySha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(x => x.toString(16).padStart(2,'0')).join('');
  controller = new AbortController();
  voiceControl = new AbortController();
  const approval = { approvalRef: 'synthetic-local', expiresAt: Date.now() + 60000 };
  const voice = await openLipSync(ref, { ...ref, ...approval, replaySha256, revoked: voiceControl.signal }, bytes);
  const grant = { ...approval, sceneId, identity, revoked: controller.signal,
    visual: kind === 'sim' ? await syntheticVisual(controller.signal) : kind === 'denied' ? { authorize: async () => null } : 'local-demo',
    voice: kind === 'silent' ? undefined : voice,
    paragraphs: ['a','b'].map((id,i) => ({ findingId: id, decisionRef: id, sourceId: id,
      intent: i ? 'highlight' : 'welcome' })) };
  root.render(<CharacterStage scene={scene} sceneId={sceneId} grant={kind === 'none' ? undefined : grant}
    product="日衡 · 产品信息" still={<img width="180" alt="小禾立绘" src={still} />}
    onEvent={e => events.push(e)} />);
}
Object.assign(window, { mount, events, revoke: () => controller.abort(), muteVoice: () => voiceControl.abort() });
