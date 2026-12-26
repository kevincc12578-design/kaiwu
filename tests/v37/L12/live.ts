import { openPreview, type PreviewHost } from '../../../packages/live2d-runtime/src/loader.js';

// Run inside an approved L04 browser host on each target. The caller retains
// ownership of the SDK and must authorize each cold open independently.
export async function observeOriginal(host: PreviewHost, modelSha256: string) {
  if (!/^[a-f0-9]{64}$/.test(modelSha256)) throw Error('NEED_EVIDENCE model pin');
  const open = (missing?: string) => openPreview({
    ...host,
    async authorize(signal) {
      const grant = await host.authorize(signal);
      if (!grant || grant.sdk === 'SIM') return null;
      const models = grant.package.files.filter(f => f.kind === 'model');
      if (models.length !== 1 || models[0]?.sha256 !== modelSha256) return null;
      // Make one approved reference unavailable without touching the original.
      return { ...grant, read(file, signal) {
        if (file.path === missing) throw Error('missing');
        return grant.read(file, signal);
      } };
    }
  });
  const preview = open();
  const loaded = await preview.ready;
  try {
    if (!loaded || !preview.active) throw Error(host.status.textContent ?? 'NEED_EVIDENCE');
    const motion = loaded.motions[0], expression = loaded.expressions[0];
    if (!motion || !expression || !preview.motion(motion) || !preview.expression(expression))
      throw Error('NEED_EVIDENCE motion/expression');
    await new Promise(resolve => setTimeout(resolve, 2000));
    if (!preview.active || document.hidden || !host.canvas.getClientRects().length)
      throw Error('NEED_EVIDENCE visible playback');
  } finally {
    preview.dispose();
  }
  const rejected = [];
  for (const file of [loaded.files.find(f => f.kind === 'texture'),
    loaded.files.find(f => f.path.endsWith('.motion3.json'))]) {
    if (!file) throw Error('NEED_EVIDENCE references');
    const broken = open(file.path);
    try {
      if (await broken.ready || broken.active || host.still.hidden
          || host.status.textContent !== '静态展示 · 资源缺失 · ' + file.path)
        throw Error('NEED_EVIDENCE damaged package rejection');
      rejected.push(file.path);
    } finally {
      broken.dispose();
    }
  }
  return { loaded, rejected, releaseAuthorized: false, visualReviewRequired: true };
}
