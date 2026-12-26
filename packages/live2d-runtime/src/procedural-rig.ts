import { openPreview, type PreviewHost } from './loader.js';
import type { Live2DRigSpecV1, Live2DParamState } from '@kaiwu/graphic-engine/editorial-motion';
export { evaluateLive2DState, poseRigLayers } from '@kaiwu/graphic-engine/editorial-motion';
export type { Live2DParamState, Live2DKeyframeTrack, Live2DRigSpecV1, RigDocument, RigLayer } from '@kaiwu/graphic-engine/editorial-motion';

/** Authorization, revocation, model hashes and mouth calibration stay with the native loader. */
export function openLive2DCubismPreview(rig: Live2DRigSpecV1, host: PreviewHost) {
  if (rig.mode !== 'cubism-model3') throw new Error('CUBISM_MODE_REQUIRED');
  const preview = openPreview(host);
  return Object.assign(Object.create(preview) as typeof preview, {
    applyState(state: Live2DParamState) {
      if (!host.lipSync) throw new Error('LIP_SYNC_BINDING_REQUIRED');
      preview.setLevel(state.ParamMouthOpenY);
    },
  });
}
