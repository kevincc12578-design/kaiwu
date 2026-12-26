export interface SkullSurfaceConfigV1 {
  enabled: boolean;
  turnMaxRad: number;
  turnSqueeze: number;
  tiltUpWeight: number;
  tiltDownWeight: number;
  minRowWidthRatio: number;
  backRimMaxWidthPx: number;
  earInsetRatio: number;
  lashConformBend: boolean;
  uniformLipStroke: boolean;
  noseProfileLine: boolean;
  jawNeckShadow: boolean;
  translucentBrowAlpha: number;
  translucentLashAlpha: number;
  bangsShadowOpacity: number;
}
export interface Body6DofOffset {
  bodyAngleX: number;
  bodyAngleY: number;
  bodyAngleZ: number;
  posX: number;
  posY: number;
  posZ: number;
}
export interface HeadRigMouthExtra extends Partial<Body6DofOffset> {
  mouthFunnel?: number;
  mouthPucker?: number;
}
export type Nb3Part = 'background' | 'rearHair' | 'body' | 'faceBase' | 'hairShadowPatch' | 'browL' | 'browR' | 'eyeScleraL' | 'eyeScleraR' | 'eyeIrisL' | 'eyeIrisR' | 'eyeHighlightL' | 'eyeHighlightR' | 'eyeUpperLashL' | 'eyeUpperLashR' | 'eyeLowerLashL' | 'eyeLowerLashR' | 'hairFront' | 'hairSideL' | 'hairSideR' | 'headwear' | 'headwearL' | 'headwearR' | 'mouth';
type Anchor = readonly [number,number];
// Registration points use the same normalized source coordinates as NB3.
export interface Nb3Registration {
  faceCenter: Anchor;
  eyeLCenter: Anchor;
  eyeRCenter: Anchor;
  mouthCenter: Anchor;
}
export type SurfaceEvidenceLevel = 'VERIFIED' | 'LIMITED' | 'AMBIGUOUS' | 'REJECTED';

export interface CcsAnchorsV1 {
  schemaVersion: '3.7.7-ccs-anchors';
  ipdPx: number;
  eyeMidAsset: readonly [number, number];
  eyeAxisRad: number;
  pivotHeadCcs: readonly [number, number, number];
  pivotNeckCcs: readonly [number, number, number];
  noseTipCcs: readonly [number, number];
  mouthCenterCcs: readonly [number, number];
  chinBottomCcs: readonly [number, number];
  cheekHalfWidthCcs: number;
  jawHalfWidthCcs: number;
  isTopBleed: boolean;
  evidenceStatus: SurfaceEvidenceLevel;
  yawMaxSafeDeg: number;
  pitchUpMaxSafeDeg: number;
  pitchDownMaxSafeDeg: number;
}

export interface CcsSurfaceConfigV1 {
  enabled: boolean;
  superEllipsePower: number;
  skullDepthRz: number;
  noseReliefMax: number;
  eyeSocketDepth: number;
  mouthProtrusion: number;
  maxHeightGradient: number;
  animeEyeDamping: number;
  farEyeHeightCompress: number;
  noseShadowMaxOpacity: number;
  topBleedSkirtIpd: number;
  hairShellOffsets: {
    shadowPatch: number;
    hairSide: number;
    hairFront: number;
    rearHair: number;
  };
}
export interface Nb3LayeredPackRef extends Nb3Registration {
  schemaVersion: '3.7.6-nb3-pack';
  manifestPath?: string;
  canvasWidth: number;
  canvasHeight: number;
  collarTopY: number;
  parts: Partial<Record<Nb3Part,{path?: string; dataUri?: string; pivot: Anchor; zBase: number; bbox?: number[]}>>;
}

export interface HeadRigParamState extends HeadRigMouthExtra {
  angleX: number;
  angleY: number;
  angleZ: number;
  eyeLOpen: number;
  eyeROpen: number;
  eyeLSmile: number;
  eyeRSmile: number;
  eyeBallX: number;
  eyeBallY: number;
  browLY: number;
  browRY: number;
  browLAngle: number;
  browRAngle: number;
  mouthOpen: number;
  mouthForm: number;
  mouthSkew: number;
}

export interface HeadRigPendulumConfig {
  enabled: boolean;
  gravityGain: number;
  stiffness: number;
  damping: number;
  headAccelGain: number;
  maxAngleRad: number;
  irisJellyStiffness: number;
  irisJellyDamping: number;
  irisJellyGain: number;
}

export interface HeadRigPendulumState {
  earringAngleRad: number;
  earringVelRad: number;
  irisJellyX: number;
  irisJellyY: number;
  irisVelX: number;
  irisVelY: number;
  lashLagL: number;
  lashLagR: number;
}

export interface HeadRigStyleRecipe {
  seed: number;
  presetId: 'bald-studio' | 'silver-frost' | 'cherry-vamp' | 'cyber-rain-live2d' | 'custom';
  skinBaseHex: string;
  skinShadowHex: string;
  blushHex: string;
  blushOpacity: number;
  irisPrimaryHex: string;
  irisSecondaryHex: string;
  pupilStyle: 'round' | 'heart' | 'star' | 'cat';
  lashHex: string;
  browHex: string;
  browThickness: number;
  lipHex: string;
  mouthInnerHex: string;
  fangsEnabled: boolean;
  earringStyle: 'none' | 'silver-drop' | 'gem-heart' | 'ring-chain';
  earringHex: string;
  earringSide: 'right' | 'left' | 'both';
  hairStyle: 'bald' | 'short-bob' | 'twin-side' | 'custom-overlay';
  hairHex: string;
  chinSharpness: number;
  eyeScale: number;
}

export interface HeadRigCustomTextures {
  faceSkinPath?: string;
  faceSkinDataUri?: string;
  irisLeftPath?: string;
  irisLeftDataUri?: string;
  irisRightPath?: string;
  irisRightDataUri?: string;
  hairFrontPath?: string;
  hairFrontDataUri?: string;
  hairBackPath?: string;
  hairBackDataUri?: string;
}

export interface HeadRigProjectV1 {
  schemaVersion: '3.7.5-headrig';
  projectId: string;
  title: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  backgroundHex: string;
  recipe: HeadRigStyleRecipe;
  skullSurface?: SkullSurfaceConfigV1;
  ccsAnchors?: CcsAnchorsV1;
  ccsSurface?: CcsSurfaceConfigV1;
  layeredPack?: Nb3LayeredPackRef;
  customTextures?: HeadRigCustomTextures;
  defaultParams: HeadRigParamState;
  pendulum: HeadRigPendulumConfig;
  sourceProvenance?: {
    mode: 'procedural-regen' | 'gflow-nano-pro' | 'gflow-nano3' | 'external-image';
    prompt?: string;
    sourceImageSha256?: string;
    generatedAt?: string;
  };
}

// Self-contained so the offline player uses the identical eye-aligned basis.
// Legacy paint coordinates are centred on faceCenter with 206 units per IPD.
export function createCcsRegistration(project:Pick<HeadRigProjectV1,'layeredPack'|'ccsAnchors'>,topBleed=false) {
  const pack=project.layeredPack,W=pack?.canvasWidth??720,H=pack?.canvasHeight??720;
  const source:Nb3Registration=pack??{faceCenter:[.5,.5],eyeLCenter:[257/720,390/720],
    eyeRCenter:[463/720,390/720],mouthCenter:[.5,511/720]};
  const {eyeLCenter:l,eyeRCenter:r,faceCenter:face,mouthCenter:mouth}=source;
  const dx=(r[0]-l[0])*W,dy=(r[1]-l[1])*H;
  const ipd=project.ccsAnchors?.ipdPx??(Math.hypot(dx,dy)||206);
  const mid=project.ccsAnchors?.eyeMidAsset??[(l[0]+r[0])/2,(l[1]+r[1])/2] as const;
  const axis=project.ccsAnchors?.eyeAxisRad??Math.atan2(dy,dx);
  const c=Math.cos(axis),s=Math.sin(axis),fx=face[0]*W,fy=face[1]*H,unit=ipd/206;
  const X=(x:number)=>(x-fx)/unit,Y=(y:number)=>(y-fy)/unit;
  const ex=X(mid[0]*W),ey=Y(mid[1]*H);
  function toCcs(a:number,b:number):[number,number] {
    const x=(a-ex)/206,y=(b-ey)/206;
    return [c*x+s*y,s*x-c*y];
  }
  function fromCcs(x:number,y:number):[number,number] {
    return [ex+206*(c*x+s*y),ey+206*(s*x-c*y)];
  }
  const mouthCcs=toCcs(X(mouth[0]*W),Y(mouth[1]*H)),center=toCcs(0,0);
  const anchors:CcsAnchorsV1=project.ccsAnchors??{
    schemaVersion:'3.7.7-ccs-anchors',ipdPx:ipd,eyeMidAsset:mid,eyeAxisRad:axis,
    pivotHeadCcs:[0,-.15,-.82],pivotNeckCcs:[0,-1.18,-.62],
    noseTipCcs:[mouthCcs[0]*.5,mouthCcs[1]*.45],mouthCenterCcs:mouthCcs,
    chinBottomCcs:[center[0],Math.min(center[1]-265/206,mouthCcs[1]-.18)],
    cheekHalfWidthCcs:1.32,jawHalfWidthCcs:.92,isTopBleed:topBleed,evidenceStatus:'LIMITED',
    yawMaxSafeDeg:28,pitchUpMaxSafeDeg:22,pitchDownMaxSafeDeg:24,
  };
  return {anchors,W,H,fx,fy,unit,X,Y,toCcs,fromCcs};
}

export const HEADRIG_DEFAULT_PENDULUM: Readonly<HeadRigPendulumConfig> = Object.freeze({
  enabled:true,gravityGain:1,stiffness:38,damping:4.6,headAccelGain:1.15,maxAngleRad:.68,
  irisJellyStiffness:150,irisJellyDamping:9.5,irisJellyGain:.12,
});

// Keep self-contained: the offline player validates replacements too.
export function assertHeadRigProject(value: unknown): asserts value is HeadRigProjectV1 {
  const fail = (): never => { throw Error('INVALID_HEADRIG_PROJECT'); };
  const record = (obj: unknown, required: string, optional = '') => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail();
    const keys = required.split(' ').filter(Boolean), allowed = [...keys,...optional.split(' ').filter(Boolean)];
    if (!keys.every(k => Object.hasOwn(obj,k)) || Object.keys(obj).some(k => !allowed.includes(k))) fail();
  };
  const range = (n: number, lo: number, hi: number) => {
    if (!Number.isFinite(n) || n < lo || n > hi) fail();
  };
  const oneOf = (s: string, items: string) => { if (!items.split(' ').includes(s)) fail(); };
  const text = (s: string) => typeof s === 'string' && !!s.trim();
  const hex = (s: string) => { if (typeof s !== 'string' || !/^#[0-9a-f]{6}$/i.test(s)) fail(); };
  const a = value as HeadRigProjectV1;
  record(a,'schemaVersion projectId title width height fps durationSec backgroundHex recipe defaultParams pendulum',
    'customTextures sourceProvenance skullSurface layeredPack ccsAnchors ccsSurface');
  if (a.schemaVersion !== '3.7.5-headrig' || !text(a.projectId) || !text(a.title) ||
    /[\\/:]/.test(a.projectId) || a.projectId.length > 128) fail();
  for (const size of [a.width,a.height]) {
    if (!Number.isInteger(size)) fail();
    range(size,1,16384);
  }
  range(a.fps,1,240); range(a.durationSec,Number.MIN_VALUE,86400); hex(a.backgroundHex);
  const p = a.defaultParams, c = a.pendulum, r = a.recipe;
  record(p,'angleX angleY angleZ eyeLOpen eyeROpen eyeLSmile eyeRSmile eyeBallX eyeBallY browLY browRY browLAngle browRAngle mouthOpen mouthForm mouthSkew',
    'mouthFunnel mouthPucker bodyAngleX bodyAngleY bodyAngleZ posX posY posZ');
  for (const [key,v] of Object.entries(p)) range(v,/Open$|Smile$|^mouth(Funnel|Pucker)$/.test(key) ? 0 : -1,1);
  record(c,'enabled gravityGain stiffness damping headAccelGain maxAngleRad irisJellyStiffness irisJellyDamping irisJellyGain');
  if (typeof c.enabled !== 'boolean') fail();
  range(c.gravityGain,.2,2); range(c.stiffness,12,140); range(c.damping,1.5,16);
  range(c.headAccelGain,0,2.5); range(c.maxAngleRad,.15,1.1); range(c.irisJellyStiffness,80,260);
  range(c.irisJellyDamping,4,20); range(c.irisJellyGain,0,.25);
  record(r,'seed presetId skinBaseHex skinShadowHex blushHex blushOpacity irisPrimaryHex irisSecondaryHex pupilStyle lashHex browHex browThickness lipHex mouthInnerHex fangsEnabled earringStyle earringHex earringSide hairStyle hairHex chinSharpness eyeScale');
  if (!Number.isSafeInteger(r.seed) || typeof r.fangsEnabled !== 'boolean') fail();
  for (const [k,v] of Object.entries(r)) if (k.endsWith('Hex')) hex(v);
  oneOf(r.presetId,'bald-studio silver-frost cherry-vamp cyber-rain-live2d custom'); oneOf(r.pupilStyle,'round heart star cat');
  oneOf(r.earringStyle,'none silver-drop gem-heart ring-chain'); oneOf(r.earringSide,'left right both');
  oneOf(r.hairStyle,'bald short-bob twin-side custom-overlay');
  range(r.blushOpacity,0,1); range(r.browThickness,.6,1.8); range(r.chinSharpness,0,1); range(r.eyeScale,.8,1.25);
  if (a.customTextures !== undefined) {
    record(a.customTextures,'','faceSkinPath faceSkinDataUri irisLeftPath irisLeftDataUri irisRightPath irisRightDataUri hairFrontPath hairFrontDataUri hairBackPath hairBackDataUri');
    for (const [key,src] of Object.entries(a.customTextures)) {
      if (!text(src)) fail();
      if (key.endsWith('Path')) {
        if (/[\\:%?#\x00-\x1f]/.test(src) || src.split('/').some((part: string) => !part || part === '..' || part === '.') ||
          !/\.(png|jpe?g|webp)$/i.test(src)) fail();
      } else {
        if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src)) fail();
        const data = src.slice(src.indexOf(',')+1);
        if (data.length%4 || !(data.startsWith('iVBORw0KGgo') || data.startsWith('/9j/') || data.startsWith('UklGR'))) fail();
      }
    }
  }
  const cfg = a.skullSurface;
  if (cfg !== undefined) {
    record(cfg,'enabled turnMaxRad turnSqueeze tiltUpWeight tiltDownWeight minRowWidthRatio backRimMaxWidthPx earInsetRatio lashConformBend uniformLipStroke noseProfileLine jawNeckShadow translucentBrowAlpha translucentLashAlpha bangsShadowOpacity');
    for (const flag of [cfg.enabled,cfg.lashConformBend,cfg.uniformLipStroke,cfg.noseProfileLine,cfg.jawNeckShadow])
      if (typeof flag !== 'boolean') fail();
    for (const n of [cfg.turnSqueeze,cfg.tiltUpWeight,cfg.tiltDownWeight,cfg.earInsetRatio,cfg.translucentBrowAlpha,cfg.translucentLashAlpha]) range(n,0,1);
    range(cfg.turnMaxRad,.01,Math.PI/2); range(cfg.minRowWidthRatio,.35,1);
    range(cfg.backRimMaxWidthPx,0,28); range(cfg.bangsShadowOpacity,0,.45);
  }
  const point = (v: Anchor) => {
    if (!Array.isArray(v) || v.length!==2) fail();
    range(v[0],0,1); range(v[1],0,1);
  };
  const positive=(n:number,hi=Number.MAX_VALUE)=>range(n,Number.MIN_VALUE,hi);
  const surface=a.ccsSurface;
  if (surface!==undefined) {
    record(surface,'enabled superEllipsePower skullDepthRz noseReliefMax eyeSocketDepth mouthProtrusion maxHeightGradient animeEyeDamping farEyeHeightCompress noseShadowMaxOpacity topBleedSkirtIpd hairShellOffsets');
    if (typeof surface.enabled!=='boolean') fail();
    range(surface.superEllipsePower,2.2,2.6);
    positive(surface.skullDepthRz);
    range(surface.noseReliefMax,0,Number.MAX_VALUE);
    range(surface.eyeSocketDepth,-Number.MAX_VALUE,0);
    range(surface.mouthProtrusion,0,Number.MAX_VALUE);
    positive(surface.maxHeightGradient,.45);
    range(surface.animeEyeDamping,.55,.68);
    range(surface.farEyeHeightCompress,.10,.22);
    range(surface.noseShadowMaxOpacity,0,.14);
    range(surface.topBleedSkirtIpd,0,Number.MAX_VALUE);
    const offsets=surface.hairShellOffsets;
    record(offsets,'shadowPatch hairSide hairFront rearHair');
    for (const v of [offsets.shadowPatch,offsets.hairSide,offsets.hairFront]) range(v,0,Number.MAX_VALUE);
    range(offsets.rearHair,-Number.MAX_VALUE,0);
  }
  const anchors=a.ccsAnchors;
  if (anchors!==undefined) {
    record(anchors,'schemaVersion ipdPx eyeMidAsset eyeAxisRad pivotHeadCcs pivotNeckCcs noseTipCcs mouthCenterCcs chinBottomCcs cheekHalfWidthCcs jawHalfWidthCcs isTopBleed evidenceStatus yawMaxSafeDeg pitchUpMaxSafeDeg pitchDownMaxSafeDeg');
    if (anchors.schemaVersion!=='3.7.7-ccs-anchors'||typeof anchors.isTopBleed!=='boolean') fail();
    oneOf(anchors.evidenceStatus,'VERIFIED LIMITED AMBIGUOUS REJECTED');
    positive(anchors.ipdPx);
    point(anchors.eyeMidAsset);
    range(anchors.eyeAxisRad,-Math.PI,Math.PI);
    const vector=(v:readonly number[],size:number)=>{
      if (!Array.isArray(v)||v.length!==size) fail();
      for(const x of v) if(!Number.isFinite(x)) fail();
    };
    vector(anchors.pivotHeadCcs,3); vector(anchors.pivotNeckCcs,3);
    vector(anchors.noseTipCcs,2); vector(anchors.mouthCenterCcs,2); vector(anchors.chinBottomCcs,2);
    positive(anchors.cheekHalfWidthCcs); positive(anchors.jawHalfWidthCcs);
    positive(anchors.yawMaxSafeDeg,28);
    positive(anchors.pitchUpMaxSafeDeg,22); positive(anchors.pitchDownMaxSafeDeg,24);
  }
  const pack = a.layeredPack;
  if (pack !== undefined) {
    const local = (v: string) => {
      if (!text(v) || /[\\:%?#\x00-\x1f]/.test(v) || v.split('/').some(k => !k || /[. ]$/.test(k))) fail();
    };
    if (!pack || pack.schemaVersion!=='3.7.6-nb3-pack') fail();
    if (pack.manifestPath!==undefined) local(pack.manifestPath);
    for (const n of [pack.canvasWidth,pack.canvasHeight]) {
      range(n,1,16384); if (!Number.isInteger(n)) fail();
    }
    for (const v of [pack.faceCenter,pack.eyeLCenter,pack.eyeRCenter,pack.mouthCenter]) point(v);
    range(pack.collarTopY,0,1);
    record(pack.parts,'','background rearHair body faceBase hairShadowPatch browL browR eyeScleraL eyeScleraR eyeIrisL eyeIrisR eyeHighlightL eyeHighlightR eyeUpperLashL eyeUpperLashR eyeLowerLashL eyeLowerLashR hairFront hairSideL hairSideR headwear headwearL headwearR mouth');
    for (const [key,part] of Object.entries(pack.parts)) {
      if (!part || (!part.path && !part.dataUri)) fail();
      point(part.pivot); range(part.zBase,-1e6,1e6);
      if (part.path!==undefined) {
        local(part.path); if (!/\.png$/i.test(part.path) && !(key==='background' && /\.jpe?g$/i.test(part.path))) fail();
      }
      if (part.dataUri!==undefined && (typeof part.dataUri!=='string' ||
        !(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(part.dataUri) ||
          (key==='background' && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(part.dataUri))) ||
        (part.dataUri.length-part.dataUri.indexOf(',')-1)%4)) fail();
    }
  }
  const source = a.sourceProvenance;
  if (source !== undefined) {
    record(source,'mode','prompt sourceImageSha256 generatedAt');
    oneOf(source.mode,'procedural-regen gflow-nano-pro gflow-nano3 external-image');
    if (source.prompt !== undefined && typeof source.prompt !== 'string') fail();
    if (source.generatedAt !== undefined && (!text(source.generatedAt) || !Number.isFinite(Date.parse(source.generatedAt)))) fail();
    if (source.sourceImageSha256 !== undefined && (!text(source.sourceImageSha256) || !/^[0-9a-f]{64}$/i.test(source.sourceImageSha256))) fail();
  }
}
