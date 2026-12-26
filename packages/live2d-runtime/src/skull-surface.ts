import { createCcsSurface } from './ccs-surface.js';
import type { Body6DofOffset, HeadRigParamState, SkullSurfaceConfigV1 } from './headrig-schema.js';
export type { Body6DofOffset, SkullSurfaceConfigV1 } from './headrig-schema.js';

// Keep this factory closed over literals only. The HTML exporter injects the
// same function into the player, including the nonuniform control sections.
export function createSkullSurface(p: Pick<HeadRigParamState,'angleX'|'angleY'|'angleZ'> & Partial<Body6DofOffset>, settings?: SkullSurfaceConfigV1, ccs = createCcsSurface(p.angleX*35,-p.angleY*30,-p.angleZ*22)) {
  const cfg = settings ?? {
    enabled:true,turnMaxRad:.66,turnSqueeze:.717,tiltUpWeight:.154,tiltDownWeight:.906,
    minRowWidthRatio:.35,backRimMaxWidthPx:28,earInsetRatio:.22,lashConformBend:true,
    uniformLipStroke:true,noseProfileLine:true,jawNeckShadow:true,
    translucentBrowAlpha:.68,translucentLashAlpha:.28,bangsShadowOpacity:.22,
  };
  const rows = [0,.025,.075,.15,.25,.36,.46,.5,.59,.68,.77,.85,.92,.975,1];
  const {sin,min,max,PI}=Math;
  const turn=sin(ccs.theta)/sin(28*Math.tanh(35/28)*PI/180);
  const lift=ccs.tilt?2*sin(p.angleY*PI/6):0;
  const smooth = (a: number) => { const t = max(0,min(1,a)); return t*t*(3-2*t); };
  // Preserve the section query for old clients, now sampled on the actual surface.
  function section(v:number) {
    const y=(297-562*v)/206;
    const [x,b]=ccs.project(0,y);
    const left=x-ccs.project(-1,y)[0],right=ccs.project(1,y)[0]-x;
    return {dx:x*206,dy:(y-b)*206,left,right,near:max(left,right),far:min(left,right)};
  }
  const degrees = (angle: number) => max(-15,min(15,angle));
  const body: Body6DofOffset = {
    bodyAngleX:degrees(15*(p.bodyAngleX??0)+3*p.angleX),bodyAngleY:degrees(15*(p.bodyAngleY??0)+3*p.angleY),
    bodyAngleZ:degrees(15*(p.bodyAngleZ??0)),
    posX:p.posX??0,posY:p.posY??0,posZ:p.posZ??0,
  };
  function shoulder(x: number,y: number,collar: number): [number,number] {
    const h = y-collar, k = 1+.012*body.posZ;
    return [k*x+.6*body.bodyAngleX+9*body.posX-.002*body.bodyAngleZ*h,
      collar+k*h-.45*body.bodyAngleY+7*body.posY];
  }
  return {cfg,rows,section,turn,lift,smooth,shoulder,body};
}
export const DEFAULT_SKULL_SURFACE = Object.freeze(createSkullSurface({angleX:0,angleY:0,angleZ:0}).cfg);
