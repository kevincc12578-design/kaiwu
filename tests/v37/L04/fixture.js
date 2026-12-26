import { openPreview } from './index.js';

let canvas = document.querySelector('canvas');
const still = document.querySelector('div');
const status = document.querySelector('output');
const log = [];
const textures = [];
let live = 0;
let revoked;
let preview;
let resume;
let pending;
const noop = () => {};
const encode = obj => new TextEncoder().encode(JSON.stringify(obj)).buffer;
const entry = 'cast/demo.model3.json';
const png = document.createElement('canvas');
png.width = png.height = 3;
png.getContext('2d').fillRect(0, 0, 3, 3);
const image = await (await new Promise(resolve => png.toBlob(resolve))).arrayBuffer();

async function start(test) {
  const files = [];
  const refs = { Moc: 'demo.moc3', Textures: ['atlas.png'],
    Motions: { greet: [{ File: 'hello.motion3.json' }] },
    Expressions: ['neutral', 'smile'].map(Name => ({ Name, File: Name + '.exp3.json' })) };
  const assets = new Map([
    [entry, encode({ Version: 3, FileReferences: refs })],
    ['cast/demo.moc3', new TextEncoder().encode('MOC3-synthetic').buffer],
    ['cast/atlas.png', test === 'decode' ? encode({}) : image],
    ['cast/hello.motion3.json', encode({})],
    ['cast/neutral.exp3.json', encode({})],
    ['cast/smile.exp3.json', encode({})],
  ]);
  for (const [path, data] of assets) {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    files.push({ path, kind: path.endsWith('.png') ? 'texture' : path.endsWith('.moc3') ? 'model' : 'material',
      sha256: Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') });
  }
  if (test === 'missing') assets.delete('cast/atlas.png');
  if (test === 'rename') assets.delete('cast/hello.motion3.json');
  if (test === 'tamper') assets.set('cast/demo.moc3', encode({}));
  if (test === 'unchecked') files.pop();
  revoked = new AbortController();
  const manager = {
    updateMotion: noop, stopAllMotions: () => log.push('stop'),
    startMotionPriority(clip) { log.push(clip); return 1; },
  };
  const framework = {
    version: 'SIM', coreVersion: () => 1,
    newMatrix: () => ({ scale: noop, multiplyByMatrix: noop }),
    deleteMotion: clip => log.push('free ' + clip),
    newUserModel() {
      live++;
      log.push('create');
      return {
        model: { saveParameters: noop, loadParameters: noop, update: noop },
        motionManager: manager, expressionManager: manager,
        loadModel: noop, loadMotion: (_, __, name) => name, loadExpression: (_, __, name) => name,
        createRenderer: noop, getModelMatrix: noop,
        getRenderer: () => ({
          startUp: noop, setIsPremultipliedAlpha: noop, setMvpMatrix: noop, setRenderState: noop,
          bindTexture: (_, texture) => textures.push(texture),
          drawModel() {
            if (test === 'draw') throw Error('synthetic');
            const gl = canvas.getContext('webgl');
            gl.clearColor(0.12, 0.39, 0.42, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
          },
        }),
        release() { live--; log.push('release'); },
      };
    },
  };
  preview = openPreview({ canvas, still, status, framework: test === 'sdk' ? undefined : framework,
    async authorize() {
      if (test === 'deny') return null;
      if (test === 'hang') return new Promise(noop);
      return { entry, package: { files, groups: [] }, sdk: 'SIM', core: test === 'core' ? 2 : 1,
        expiresAt: Date.now() + (test === 'expired' ? -1 : 60000), revoked: revoked.signal,
        read: async f => {
          log.push('read ' + f.path);
          if (test === 'slow' && f.path === entry) await new Promise(resolve => { resume = resolve; });
          return assets.get(f.path);
        } };
    },
  });
  if (test === 'hang') preview.dispose();
  return preview.ready;
}
window.lab = {
  delay() { pending = start('slow'); },
  waiting: () => !!resume,
  finish() { resume(); return pending; },
  start, revoke: () => revoked.abort(), close: () => preview.dispose(),
  switch() {
    return [preview.motion('greet/0'), preview.expression('neutral'),
      preview.expression('smile'), preview.motion('missing')];
  },
  lose: () => canvas.getContext('webgl').getExtension('WEBGL_lose_context').loseContext(),
  replaceCanvas() {
    const fresh = canvas.cloneNode();
    canvas.replaceWith(fresh);
    canvas = fresh;
    textures.length = 0;
  },
  report() {
    return { live, log, active: preview.active, status: status.textContent,
      textures: textures.filter(t => canvas.getContext('webgl').isTexture(t)).length };
  },
};
