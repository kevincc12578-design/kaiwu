import type { CcsSurfaceConfigV1,CcsAnchorsV1 } from './headrig-schema.js';
export type { CcsSurfaceConfigV1,CcsAnchorsV1,SurfaceEvidenceLevel } from './headrig-schema.js';
type XY = readonly [number,number];
export type CcsBinding = 'face'|'eyeL'|'eyeR'|'ear'|'neck'|'rear'|'shadow'|'side'|'front';

// Closed factory for the offline player. Cache the last registration, never a pose.
// All lengths, including the sampling interval, are in IPD. +Y up, +Z forward.
export function makeCcsKernel() {
  const {abs,sin,cos,sqrt,max,min,tanh,PI,floor} = Math;
  const step=32, half=2*step, size=2*half+1;
  // Registration from source pixels belongs to createCcsRegistration.
  const defaults:Omit<CcsAnchorsV1,'ipdPx'|'eyeMidAsset'|'eyeAxisRad'>={
    schemaVersion:'3.7.7-ccs-anchors',
    pivotHeadCcs:[0,-.15,-.82],pivotNeckCcs:[0,-1.18,-.62],noseTipCcs:[0,-.45*121/206],
    mouthCenterCcs:[0,-121/206],chinBottomCcs:[0,-235/206],cheekHalfWidthCcs:1.32,jawHalfWidthCcs:.92,
    isTopBleed:false,evidenceStatus:'LIMITED',yawMaxSafeDeg:28,pitchUpMaxSafeDeg:22,pitchDownMaxSafeDeg:24,
  };
  const config:CcsSurfaceConfigV1=Object.freeze({
    enabled:true,superEllipsePower:2.35,skullDepthRz:.88,noseReliefMax:.11,eyeSocketDepth:-.05,
    mouthProtrusion:.07,maxHeightGradient:.45,animeEyeDamping:.62,farEyeHeightCompress:.16,
    noseShadowMaxOpacity:.12,topBleedSkirtIpd:.25,
    hairShellOffsets:Object.freeze({shadowPatch:.015,hairSide:.055,hairFront:.095,rearHair:-.42}),
  });
  const smooth=(v:number)=>{const u=max(0,min(1,v)); return u*u*(3-2*u);};
  const phi=(r:number)=>max(0,1-r)**4*(4*r+1);
  // Upper/lower Lipschitz envelopes via two separable distance transforms.
  // Any convex blend bounds the component slopes by gradient/sqrt(2). Quadratic B-spline
  // reconstruction softens the transitions; its derivatives are convex sums
  // of those differences, so the bound holds between nodes as well.
  function field(gradient:number,raw:(x:number,y:number)=>number,outer=.5) {
    const lo=new Float64Array(size*size), hi=new Float64Array(size*size);
    for(let i=0;i<lo.length;i++) lo[i]=hi[i]=raw((i%size-half)/step,(floor(i/size)-half)/step);
    const d=gradient*(1-1e-8)/(sqrt(2)*step);
    function relax(i:number,j:number) {
      lo[i]=min(lo[i]!,lo[j]!+d); hi[i]=max(hi[i]!,hi[j]!-d);
    }
    for(const stride of [1,size]) for(let i=0;i<size;i++) {
      const start=i*(stride===1?size:1);
      for(let k=1;k<size;k++) relax(start+k*stride,start+(k-1)*stride);
      for(let k=size-2;k>=0;k--) relax(start+k*stride,start+(k+1)*stride);
    }
    for(let i=0;i<lo.length;i++) lo[i]=lo[i]!*(1-outer)+hi[i]!*outer;
    return (x:number,y:number)=>{
      const a=max(1,min(size-2,x*step+half)), b=max(1,min(size-2,y*step+half));
      const i=floor(a+.5), j=floor(b+.5), u=a-i, v=b-j;
      const sample=(k:number)=>.5*(.5-u)**2*lo[k-1]!+(.75-u*u)*lo[k]!+.5*(.5+u)**2*lo[k+1]!;
      const k=j*size+i;
      return .5*(.5-v)**2*sample(k-size)+(.75-v*v)*sample(k)+.5*(.5+v)**2*sample(k+size);
    };
  }
  let key='', cachedFace:ReturnType<typeof field>,cachedBase:ReturnType<typeof field>;
  function createCcsSurface(yaw=0,pitch=0,roll=0,anchors:CcsAnchorsV1|typeof defaults=defaults,cfg:CcsSurfaceConfigV1=config) {
    const left:XY=[-.5,0],right:XY=[.5,0],mouth=anchors.mouthCenterCcs;
    const [noseX,noseY]=anchors.noseTipCcs,[chinX,chinY]=anchors.chinBottomCcs;
    const {cheekHalfWidthCcs:cheek,jawHalfWidthCcs:jaw,pivotHeadCcs:head,pivotNeckCcs:neck}=anchors;
    const {superEllipsePower:power,skullDepthRz:rz,maxHeightGradient:gradient,
      noseReliefMax:noseMax,eyeSocketDepth:orbit,mouthProtrusion:protrusion}=cfg;
    const id=[noseX,noseY,...mouth,chinX,chinY,cheek,jaw,power,rz,gradient,noseMax,orbit,protrusion].join(',');
    if(key!==id) {
      const depth=max(.1,abs(chinY));
      const rawBase=(x:number,y:number)=>{
        const t=smooth((-y/depth-.24)/.76);
        const rx=cheek+(jaw-cheek)*t;
        return rz*sqrt(max(0,1-abs((x-chinX*t)/rx)**power-((y+.12)/(depth*1.42))**2));
      };
      // Keep the shell near the inscribed envelope to protect chin clearance.
      // Reserve 55% of the slope budget for the compact relief, then bound
      // the combined field again so steep tips do not erase the eye sockets.
      cachedBase=field(gradient*.45,rawBase,.05);
      cachedFace=field(gradient,(x,y)=>{
        const bump=(cx:number,cy:number,w:number,h:number)=>phi(sqrt(((x-cx)/w)**2+((y-cy)/h)**2));
        const nose=noseMax*bump(noseX,noseY,.24,.39);
        const socket=orbit*(bump(...left,.40,.29)+bump(...right,.40,.29));
        const s=(x-mouth[0])/.38;
        const lips=protrusion*max(0,1-s*s)*phi(abs(y-mouth[1])/.46);
        return cachedBase(x,y)+nose+socket+lips;
      });
      key=id;
    }
    const height=cachedFace,base=cachedBase;
    if(!cfg.enabled) yaw=pitch=roll=0;
    const rad=PI/180,limit=anchors.yawMaxSafeDeg;
    // A compact C-infinity transition preserves each exact one-sided cap
    // beyond one degree, without a third-derivative kink at the origin.
    const bump=(v:number)=>v>0?Math.exp(-1/v):0;
    const up=bump(1-pitch),down=bump(1+pitch);
    const cap=(anchors.pitchUpMaxSafeDeg*up+anchors.pitchDownMaxSafeDeg*down)/(up+down);
    const theta=limit*tanh(yaw/limit)*rad, tilt=cap*tanh(pitch/cap)*rad;
    const st=sin(theta),ct=cos(theta),sp=sin(tilt),cp=cos(tilt),sr=sin(roll*rad),cr=cos(roll*rad);
    const neutral=!yaw&&!pitch&&!roll;
    function projectCcsPoint(x:number,y:number,z:number,pivot=head):[number,number] {
      if(neutral) return [x,y];
      const [ox,oy,oz]=pivot,dx=x-ox,dy=y-oy,dz=z-oz;
      const h=cp*dy-sp*dz,d=sp*dy+cp*dz;
      const a=ct*dx+st*d,b=-st*dx+ct*d+oz;
      const k=1+.65*(b-z)/(8-b);
      return [(cr*a-sr*h+ox)*k,(sr*a+cr*h+oy)*k];
    }
    function socket(center:XY,side:number) {
      const [x,y]=center, [a,b]=projectCcsPoint(x,y,height(x,y));
      // Anatomical side is opposite the screen side.
      const gh=1-cfg.farEyeHeightCompress*max(0,-side*st)**2,k=cfg.animeEyeDamping;
      return (u:number,v:number):[number,number]=>{
        const dx=u-x,dy=(v-y)*gh;
        const [px,py]=projectCcsPoint(u,y+dy,height(u,y+dy));
        return [a+k*(px-a)+(1-k)*(cr*dx-sr*dy),b+k*(py-b)+(1-k)*(sr*dx+cr*dy)];
      };
    }
    const eyeL=socket(left,1),eyeR=socket(right,-1);
    function project(x:number,y:number,layer:CcsBinding='face'):[number,number] {
      if(neutral) return [x,y];
      if(layer==='eyeL') return eyeL(x,y);
      if(layer==='eyeR') return eyeR(x,y);
      if(layer==='neck') {
        const z=height(x,y),[a,b]=projectCcsPoint(x,y,z),[u,v]=projectCcsPoint(x,y,z,neck);
        const w=smooth((head[1]-y)/max(.1,head[1]-neck[1]))*.10;
        return [a+(u-a)*w,b+(v-b)*w];
      }
      // Back hemisphere, outward offset measured from the rear surface.
      const shell=cfg.hairShellOffsets;
      const z=layer==='face'?height(x,y):layer==='ear'?-.30:layer==='rear'?head[2]-base(x,y)+shell.rearHair:
        base(x,y)+(layer==='shadow'?shell.shadowPatch:layer==='side'?shell.hairSide:shell.hairFront);
      return projectCcsPoint(x,y,z);
    }
    return {project,projectCcsPoint,height,base,theta,tilt,noseX,noseY,skirt:cfg.topBleedSkirtIpd,
      shadowGain:cfg.noseShadowMaxOpacity*abs(st)/sin(limit*rad),rootWeight:(s:number)=>1-smooth((s-.28)/.72)};
  }
  return {createCcsSurface,config};
}
export const {createCcsSurface,config:DEFAULT_CCS_SURFACE}=makeCcsKernel();
export function projectCcsPoint(x:number,y:number,z:number,yaw=0,pitch=0,roll=0) {
  return createCcsSurface(yaw,pitch,roll).projectCcsPoint(x,y,z);
}
