import { createCcsSurface, type CcsBinding } from './ccs-surface.js';
export { createCcsSurface, DEFAULT_CCS_SURFACE, projectCcsPoint } from './ccs-surface.js';
import type { Physics3Snapshot } from './physics3-chains.js';
import { createSkullSurface } from './skull-surface.js';
export { createSkullSurface, DEFAULT_SKULL_SURFACE } from './skull-surface.js';
import {createCcsRegistration} from './headrig-schema.js';
import type { Nb3Part, HeadRigParamState, HeadRigPendulumState, HeadRigProjectV1 } from './headrig-schema.js';

export type HeadRigPoint = [number, number];
export type HeadRigMask = 'eyeL' | 'eyeR' | 'mouth' | 'face' | 'neck' | 'bangs';
export type HeadRigTexture = Nb3Part | 'faceSkin' | 'irisLeft' | 'irisRight' | 'hairFront' | 'hairBack';
export interface PackMeasurements {
  // Pixel bounds [left,top,right,bottom) and the two alpha edges per eye column.
  bounds: Partial<Record<Nb3Part,number[]>>;
  edges: Partial<Record<Nb3Part,number[][]>>;
  lipHex?: string;
  lipSeam?: number[];
  jawSeam?: number[];
  isTopBleed?: Partial<Record<Nb3Part,boolean>>;
}
export interface HeadRigPrimitive {
  uv?: HeadRigPoint[];
  center?: HeadRigPoint;
  centerUV?: HeadRigPoint;
  weights?: number[];
  world?: boolean;
  fade?: 'inside'|'stroke';
  edgeAA?: boolean;
  id: string;
  zOrder: number;
  points: HeadRigPoint[];
  topology: 'fan' | 'strip';
  color: string;
  opacity: number;
  gradient?: string;
  feather?: boolean;
  texture?: HeadRigTexture;
  writesMaskId?: HeadRigMask;
  clipMaskId?: HeadRigMask;
}

// Convert the registered asset to IPD before projection. Public points stay in
// centred 720-stage units for existing hosts. Framing is applied at submission.
// Fans are convex or star-shaped around their mean. Strips interleave edges
// so even a closed crescent lid never draws triangles across the concavity.
export function evaluateHeadRigGeometry(project: HeadRigProjectV1, p: HeadRigParamState = project.defaultParams,
  physics?: HeadRigPendulumState & Partial<Pick<Physics3Snapshot,'chains'>>, measured?: PackMeasurements, surface = createSkullSurface, kernel = createCcsSurface, register=createCcsRegistration): HeadRigPrimitive[] {
  type Pt = HeadRigPoint;
  type Paint = Partial<Pick<HeadRigPrimitive,'uv'|'world'|'fade'|'edgeAA'|'gradient'|'opacity'|'feather'|'texture'|'writesMaskId'|'clipMaskId'|'weights'>>;
  const list: HeadRigPrimitive[] = [];
  const r = project.recipe, t = project.customTextures;
  const {sin,cos,PI,abs,max,min,sqrt} = Math;
  const roll = p.angleZ*22*PI/180;
  const pack = project.layeredPack, parts = pack?.parts;
  const topBleed=!!(measured?.isTopBleed?.rearHair||measured?.isTopBleed?.hairFront);
  const {anchors,W,H,fx,fy,unit,X,Y,toCcs,fromCcs}=register(project,topBleed);
  const ccs=kernel(35*p.angleX,-30*p.angleY,-22*p.angleZ,anchors,project.ccsSurface);
  const {turn,lift,rows,cfg,shoulder,smooth} = surface(p,project.skullSurface,ccs);
  const projectPoint=([a,b]:Pt,layer:CcsBinding='face'):Pt=>{
    const [x,y]=toCcs(a,b);
    return fromCcs(...ccs.project(x,y,layer));
  };
  let binding:CcsBinding='face';
  const layers=new Map<HeadRigPrimitive,CcsBinding>();
  const faceX=0,faceY=-16;
  const region = (key: Nb3Part) => {
    const box=measured?.bounds[key] ?? parts?.[key]?.bbox;
    return Array.isArray(box) && box.length===4 && box.every(Number.isFinite) ? box : [0,0,W,H];
  };
  // The ink seam is indexed in source columns, independently of registration overrides.
  const jawSeam=measured?.jawSeam,eyeSpan=pack?Math.round(Math.hypot(
    (pack.eyeRCenter[0]-pack.eyeLCenter[0])*W,(pack.eyeRCenter[1]-pack.eyeLCenter[1])*H)*.5):103;
  const jawCenter=Math.floor((pack?.mouthCenter[0]??.5)*W);
  const limitY=(a:number) => jawSeam?.[max(jawCenter-eyeSpan,min(jawCenter+eyeSpan,Math.floor(a)))] ?? H;
  const collar = pack ? Y(pack.collarTopY*H) : 311;
  const faceBox = region('faceBase');
  const jawY=pack?Y(limitY(jawCenter)<H?limitY(jawCenter):faceBox[3]!):265;
  function bodyPoint(a: number,b: number,attach: number,weight=1,raise=0): Pt {
    const [bx,by] = shoulder(a,b,collar);
    const [x,y]=projectPoint([a,b+raise],'neck');
    return [a+weight*((bx-a)*(1-attach)+(x-a)*attach),
      b+weight*((by-b)*(1-attach)+(y-b)*attach)];
  }
  // The original PNG UVs are carried separately from deformed coordinates.
  function patch(key: Nb3Part,z: number,n: number,at: (a: number,b: number,u: number,v: number) => Pt,
    paint: Paint = {}, levels = [0,1], id: string = key, crop?: (x:number,y:number)=>number) {
    if (!parts?.[key]) return;
    const [l=0,top=0,right=W,bottom=H] = region(key);
    for (let j=1;j<levels.length;j++) {
      const points: Pt[] = [], uv: Pt[] = [];
      for (let i=0;i<=n;i++) for (const v of [levels[j-1]!,levels[j]!]) {
        const u = i/n, a = l+u*(right-l);
        const y=min(top+v*(bottom-top),key==='faceBase'?limitY(a):H);
        const b=crop?crop(a,y):y;
        points.push(at(X(a),Y(b),u,v)); uv.push([a/W,b/H]);
      }
      add(j===1?id:id+'-'+j,z,points,'#ffffff',{texture:key,uv,...paint},'strip');
      if (jawSeam && (key==='hairSideL'||key==='hairSideR')) {
        // The painted inner lock ends against the original collar. Fade
        // its cut edge into the matching rear layer when the neck moves.
        list[list.length-1]!.weights=uv.map(([u,v])=>{
          const y=Y(v*H);
          return 1-smooth((y-95)/75)*(1-smooth((y-226)/55))*(1-smooth((abs(X(u*W))-115)/55));
        });
      }
    }
  }
  const angle = physics?.earringAngleRad ?? -roll*project.pendulum.gravityGain;
  const sway = 14*sin(angle+roll)+2*(physics?.earringVelRad ?? 0);
  function add(id: string, zOrder: number, points: Pt[], color: string, paint: Paint = {},
    topology: HeadRigPrimitive['topology'] = 'fan') {
    const g={id,zOrder,points,color,topology,opacity:1,...paint};
    list.push(g);
    layers.set(g,binding);
  }
  function oval(id: string,z: number,cx: number,cy: number,rx: number,ry: number,color: string,
    paint: Paint = {}, n = 32) {
    const a: Pt[] = [];
    for (let i=0;i<n;i++) a.push([cx+rx*cos(2*PI*i/n),cy+ry*sin(2*PI*i/n)]);
    add(id,z,a,color,paint);
  }
  function band(id: string,z: number,color: string,at: (u: number) => [Pt,Pt],paint: Paint = {},n = 32) {
    const a: Pt[] = [];
    for (let i=0;i<=n;i++) a.push(...at(i*2/n-1));
    add(id,z,a,color,paint,'strip');
  }
  function jewel(id: string,z: number,cx: number,cy: number,radius: number,color: string,
    shape: 'heart'|'star'|'spark',paint: Paint = {}) {
    if (shape === 'heart') {
      band(id,z,color,u => {
        const v = sqrt(max(0,1-u*u)), px = cx+radius*u;
        return [[px,cy-radius*(.5+sqrt(abs(u)))*v],[px,cy+radius*(1-abs(u))]];
      },paint);
    } else {
      const n = shape === 'star' ? 10 : 8, pts: Pt[] = [];
      for (let i=0;i<n;i++) {
        const a = 2*PI*i/n, size = radius*(i%2 ? .38 : 1);
        pts.push([cx+size*sin(a),cy-size*cos(a)]);
      }
      add(id,z,pts,color,paint);
    }
  }
  const bleed=(key:Nb3Part)=>ccs.skirt>0 && (project.ccsAnchors?
    anchors.isTopBleed && region(key)[1]!<=2:
    measured?.isTopBleed?.[key]??(region(key)[1]!<=2 && !!parts?.[key]?.bbox));
  // Spread a lifted cut edge into the first IPD of hair. This avoids magnifying
  // one clamped row into visible streaks; the skirt still seals the outer edge.
  function bleedPoint(v:Pt,layer:CcsBinding):Pt {
    const pt=projectPoint(v,layer),edge=Y(0),t=(v[1]-edge)/206;
    if(t<1) pt[1]-=max(0,projectPoint([v[0],edge],layer)[1]-edge)*(1-smooth(t));
    return pt;
  }
  function hairPatch(key: Nb3Part,z: number) {
    const part = parts?.[key];
    if (!part) return;
    binding=key==='rearHair'?'rear':key==='hairShadowPatch'?'shadow':
      key==='hairSideL'||key==='hairSideR'?'side':'front';
    const first=list.length;
    patch(key,z,12,(a,b,u,v) => {
      const channel=key==='rearHair'||key==='hairShadowPatch'?(u<.5?'hairBackL':'hairBackR'):
        key==='hairSideL'||key==='hairSideR'?key:'hairFront';
      const links=physics?.chains?.[channel];
      const flow=links?.reduce((sum,angle,k)=>sum+55*angle*max(0,v-k/links.length),0)??0;
      return [a+(1-ccs.rootWeight(v))*(sway+flow),b];
    },{},Array.from({length:13},(_,i) => i/12));
    if (bleed(key)) {
      const edge=list[first]!,points:Pt[]=[],uv:Pt[]=[];
      for(let i=0;i<edge.points.length;i+=2) {
        const [a,b]=edge.points[i]!, [u]=edge.uv![i]!;
        const bottom=bleedPoint([a,b],binding);
        const top=projectPoint([a,b-ccs.skirt*206],binding);
        top[1]=min(top[1],Y(0)-ccs.skirt*206);
        points.push(top,bottom); uv.push([u,0],[u,0]);
      }
      add(key+'-skirt',z,points,'#ffffff',{texture:key,uv,world:true},'strip');
    }
    binding='face';
  }
  const hair = r.hairStyle !== 'bald';
  const bangs = pack ? !!parts?.hairFront : !!(hair || t?.hairFrontDataUri || t?.hairFrontPath);
  const back = t?.hairBackDataUri || t?.hairBackPath;
  if (pack) {
    patch('background',-1,1,(a,b)=>[a,b],{world:true});
    if (parts?.background) for (let i=0;i<9;i++) {
      const phase=i*2.4, drift=turn*12+lift*7+sway*.42;
      oval('bokeh'+i,0,X(W*(.5+.43*cos(phase))+drift),Y(H*(.53+.42*sin(phase))-lift*12-drift*.35),
        5+i,5+i,i%3?'#9aeaff':'#ffe5ac',{world:true,opacity:.13,feather:true},16);
    }
    hairPatch('rearHair',0); hairPatch('hairShadowPatch',1);
    const top = Y(region('body')[1]!);
    if (jawSeam) {
      const points:Pt[]=[],uv:Pt[]=[];
      for (let i=0;i<=48;i++) {
        const u=i/24-1, x=jawCenter+.92*eyeSpan*u, y=limitY(x);
        for (const v of [0,1]) {
          const py=Y(jawSeam[jawCenter]!+eyeSpan*(.105-.26*u*u))-(1-v)*147;
          points.push(bodyPoint(X(x)*(1.04+.035*(1-v)),py,1-v,1-smooth(v*.44)));
          uv.push([x/W,(y+(32+v*4+u*u*4)*unit)/H]);
        }
      }
      add('neck',4,points,'#ffffff',{texture:'faceBase',uv,world:true,writesMaskId:'neck'},'strip');
    }
    // A cropped garment can start at the collar. Bridge only its missing
    // neck area behind the texture, leaving the painted collar fixed.
    if (parts?.body && parts.faceBase && top>=collar-1 && top>jawY) {
      band('neck',2,r.skinShadowHex,u => {
        const v=(1+u)/2, k=1-smooth(v), b=(jawY-22)*k+(top+5)*(1-k);
        return [bodyPoint(-42,b,k),bodyPoint(42,b,k)];
      },{world:true,gradient:r.skinBaseHex,writesMaskId:'neck'});
    }
    // The alpha bounds may include both shoulders even in the top row.
    patch('body',3,16,(a,b,_u,v) => {
      const k = smooth((collar-b)/max(1,collar-top))*smooth((300-abs(a))/225);
      return bodyPoint(a,b,k,1-smooth(v/.75),min(0,jawY-22-top));
    },{world:true,writesMaskId:'neck'},Array.from({length:17},(_,i) => i/16));
    patch('faceBase',10,jawSeam?64:24,(a,b)=>[a,b],{writesMaskId:'face'},rows);
  } else if (back) {
    binding='rear';
    add('hairBack',0,[[-335,-344],[335,-344],[335,340],[-335,340]],'#ffffff',{texture:'hairBack'});
  }
  else if (hair) {
    binding='rear';
    oval('hairBack',0,0,-8,288,322,r.hairHex,{gradient:r.lashHex},64);
    if (r.hairStyle === 'twin-side') for (const s of [-1,1]) {
      band('tail'+s,1,r.hairHex,u => {
        const a = (1+u)*.5, cx = s*(251+44*sin(a*PI))+sway*(1-ccs.rootWeight(a)), cy = -108+434*a;
        const w = 52*sqrt(1-u*u)*(1-a*.48);
        return [[cx-w,cy],[cx+w,cy]];
      },{gradient:r.lashHex});
      oval('ribbon'+s,2,s*268,-57,42,23,r.blushHex);
    }
  }
  binding='face';
  if (cfg.jawNeckShadow && (!pack || parts?.body)) {
    if (jawSeam) {
      // Project the actual moving jaw onto the world-space neck only.
      // Fade both ends where the rotating jaw crosses the fixed neck.
      const weights=Array.from({length:98},(_,i)=>smooth((1-abs(Math.floor(i/2)/24-1))/.26));
      band('jawNeckShadow',7,'#271d43',u=>{
        const x=jawCenter+u*eyeSpan,y=limitY(x);
        const a=X(x),b=Y(y);
        return [[a,b-5],[a,b+35]];
      },{clipMaskId:'neck',fade:'inside',opacity:.53,weights},48);
    } else band('jawNeckShadow',7,pack?r.mouthInnerHex:r.skinShadowHex,u => {
      const py = jawY-14, h = (1-u*u)*min(42,max(0,collar-py));
      return [[47*u,py],[47*u,py+h]];
    },{opacity:pack?.34:.57,clipMaskId:'neck',fade:pack?'inside':undefined});
  }
  if (!pack) {
    band('neck',3,r.skinShadowHex,u => {
      const v = (u+1)/2, k = 1-smooth(v), w = 56+16*v;
      const py = (jawY-81)*k+316*(1-k);
      return [bodyPoint(-w,py,k),bodyPoint(w,py,k)];
    },{world:true,gradient:r.skinBaseHex,writesMaskId:'neck'});
    const first = list.length;
    oval('collar',4,0,394,206,86,r.lashHex,{gradient:r.irisPrimaryHex});
    oval('collarInset',5,0,311,73,16,r.skinBaseHex);
    jewel('brooch',6,0,344,14,r.irisSecondaryHex,'spark');
    for (let i=first;i<list.length;i++) {
      list[i]!.world = true;
      list[i]!.points = list[i]!.points.map(([a,b]) => bodyPoint(a,b,0));
    }
    const contour: Pt[] = [];
    for (let i=0;i<32;i++) {
      const a = i*PI/16, u = cos(a), h = sin(a);
      const taper = 1-(.12+.25*r.chinSharpness)*max(0,h)**2;
      const px = 243*u*taper, py = -16+281*h;
      contour.push([px,py]);
    }
    add('face',10,contour,r.skinBaseHex,{writesMaskId:'face'});
    if (t?.faceSkinDataUri || t?.faceSkinPath) add('skin',11,contour,'#ffffff',{texture:'faceSkin'});
    else {
      oval('foreheadGlow',11,faceX-49,faceY-133,131,100,'#ffffff',{opacity:.48,feather:true});
      oval('crownLight',11,faceX-98,faceY-212,27,8,'#ffffff',{opacity:.70});
    }
    if (turn && cfg.backRimMaxWidthPx>0) {
      const shade: Pt[] = [];
      for (let i=0;i<=16;i++) {
        const [px,py]=contour[(24+(turn>0?-i:i))%32]!;
        shade.push([px,py],[px+min(18,cfg.backRimMaxWidthPx)*turn*sin(PI*i/16),py]);
      }
      add('profileShade',11,shade,r.skinShadowHex,{clipMaskId:'face',opacity:.32*abs(turn),fade:'inside'},'strip');
    }
  }
  for (const s of [-1,1] as const) {
    const l = s < 0, side = l ? 'L' : 'R', near = s*turn;
    if (!pack) {
      binding='ear';
      const ew=27,ey=43,ex=s*(224-cfg.earInsetRatio*ew),z=9;
      oval('ear'+side,z,ex,ey,ew,56,r.skinBaseHex,{gradient:r.skinShadowHex});
      oval('helix'+side,z,ex+s*ew*.16,ey-2,ew*.62,35,r.skinShadowHex,{gradient:r.skinBaseHex});
      oval('lobe'+side,z,ex-s*ew*.18,ey+14,ew*.45,24,r.skinBaseHex);
      if (near<.65 && r.earringStyle !== 'none' && (r.earringSide === 'both' || r.earringSide === (l?'left':'right'))) {
        const ax = ex+s*3, ay = ey+40, metal = r.earringHex;
        const first = list.length, id = 'earring'+side, ez = 9;
        oval(id,ez,0,0,10,10,metal,{gradient:'#ffffff'});
        oval(id+'Stud',ez,-2,-2,4,4,'#ffffff');
        const chain = r.earringStyle === 'ring-chain';
        const len = chain ? 92 : 118;
        add(id+'Wire',ez,[[-2,5],[2,5],[1.5,len],[-1.5,len]],metal);
        for (let j=1;j<=3;j++) oval(id+'Bead'+j,ez,0,len*j/4,4,5,metal,{gradient:'#ffffff'},12);
        if (chain) {
          band(id+'Ring',ez,metal,u => [[20*sin(u*PI),len+20*cos(u*PI)],
            [15*sin(u*PI),len+15*cos(u*PI)]],{gradient:'#ffffff'});
          jewel(id+'Star',ez,0,len,10,r.irisPrimaryHex,'star');
        } else if (r.earringStyle === 'gem-heart') {
          jewel(id+'Heart',ez,0,len,24,metal,'heart',{gradient:r.blushHex});
          oval(id+'Gleam',ez,-10,len-11,5,3,'#ffffff');
        } else {
          add(id+'Drop',ez,[[0,len-27],[14,len],[0,len+34],[-14,len]],metal,{gradient:'#ffffff'});
          add(id+'Facet',ez,[[0,len-22],[0,len+19],[-10,len]],'#ffffff',{opacity:.82});
        }
        for (let i=first;i<list.length;i++) for (const v of list[i]!.points) {
          const [a,b] = v;
          v[0] = ax+cos(angle)*a-sin(angle)*b;
          v[1] = ay+sin(angle)*a+cos(angle)*b;
        }
      }
    }
    binding=l?'eyeL':'eyeR';
    const [cx,cy]=fromCcs(s*.5,0);
    const scale = r.eyeScale, w = 73*scale;
    const open = l?p.eyeLOpen:p.eyeROpen, smile = l?p.eyeLSmile:p.eyeRSmile;
    const lag = (l?physics?.lashLagL:physics?.lashLagR) ?? 0;
    const mask = l?'eyeL':'eyeR', clip = {clipMaskId:mask} as const;
    const by = l?p.browLY:p.browRY, tilt = l?p.browLAngle:p.browRAngle;
    if (pack) {
      const key = l?'headwearL':'headwearR', jewel=parts?.[key];
      if (jewel) {
        const ax=X(jewel.pivot[0]*W), ay=Y(jewel.pivot[1]*H);
        // In NB3 the painted lobe belongs to faceBase. Pin the hook to that
        // exact texel; let gravity act on the pendant around the projected pin.
        const [pinX,pinY]=projectPoint([ax,ay]);
        const swing=angle+roll+s*.011*(physics?.earringVelRad??0)
          +(physics?.chains?.[l?'earringL':'earringR'].at(-1)??0);
        patch(key,29,1,(a,b) => {
          const dx=a-ax, dy=b-ay;
          return [pinX+cos(swing)*dx-sin(swing)*dy,
            pinY+sin(swing)*dx+cos(swing)*dy];
        },{world:true,opacity:1-smooth((near-.32)/.53),edgeAA:true});
      }
      binding=l?'eyeL':'eyeR';
      const ox=cx, sclera = l?'eyeScleraL':'eyeScleraR', box = region(sclera);
      const radius = (box[2]!-box[0]!)/unit/2;
      const edges = measured?.edges[sclera];
      const painted=!!parts?.[l?'eyeUpperLashL':'eyeUpperLashR'];
      const blink = painted?0:smooth(1-open/.32);
      const crease = (u: number) => cy+9+(12-38*smile)*(1-u*u)-5*s*u;
      const lid = (a: number) => {
        const col = min(box[2]!-1,max(box[0]!,Math.floor(a*unit+fx)));
        const edge = edges?.[col], top = Y(edge?.[0]??box[1]!), bottom = Y(edge?.[1]??box[3]!);
        const arch = max(0,1-((a-ox)/max(1,radius))**2);
        const line = painted ? cy+13+(10-23*smile)*arch-4*s*(a-ox)/max(1,radius)
          : (.27*top+.73*bottom-38*smile*arch)*(1-blink)+blink*crease((a-ox)/max(1,radius));
        const k = open/.85*(1-.45*smile);
        return {top,bottom,line,k,move:(b: number) => line+(b-line)*k};
      };
      if (painted) {
        oval('socket'+side,13,ox,cy-7,radius*1.65,radius*1.04,
          '#44365f',{opacity:.43,clipMaskId:'face',feather:true});
        band('lidCrease'+side,14,'#57405f',u=>{
          const a=ox+radius*u, edge=lid(a), y=edge.move(edge.top);
          return [[a,y-27*(1-u*u)],[a,y+6]];
        },{clipMaskId:'face',opacity:.26,fade:'stroke'},64);
      }
      patch(sclera,15,64,(a,b) => [a,lid(a).move(b)],{writesMaskId:mask},[0,1],'sclera'+side);
      if (parts?.[sclera]) {
        if (blink>0) {
          for (const shadow of [true,false]) {
            band((shadow?'lidCrease':'lash')+side,shadow?17:18,shadow?r.mouthInnerHex:r.lashHex,u => {
              const x = ox+radius*u, k = sqrt(1-u*u);
              const y = crease(u)-(shadow?2*k:0), h = (shadow?7:2.3)*k;
              return [[x,y-h],[x,y+h]];
            },{edgeAA:true,fade:'stroke',opacity:blink*(shadow?.28:.78)},64);
          }
        }
        if (painted) band('coolBounce'+side,16,'#5485b6',u=>{
          const a=ox+radius*u;
          return [[a,Y(box[1]!)-20],[a,Y(box[3]!)+20]];
        },{...clip,opacity:.29},64);
        band('lidShadow'+side,16,r.lashHex,u => {
          const a = X(box[0]!+(1+u)*.5*(box[2]!-box[0]!)), edge = lid(a), b = edge.move(edge.top);
          return [[a,b],[a,b+(painted?33:14)*open]];
        },{...clip,opacity:painted?.68:.21,fade:painted?'inside':undefined},64);
        for (const highlight of [false,true]) {
          const key = highlight ? l?'eyeHighlightL':'eyeHighlightR' : l?'eyeIrisL':'eyeIrisR';
          const jx = physics?.irisJellyX??0, jy = physics?.irisJellyY??0;
          // The pupil and lower ring are painted into the original iris. Give
          // each region its own depth without painting over the source.
          patch(key,16,highlight?1:12,(a,b,u,v) => {
            const radial = (u-.5)**2+(v-.5)**2;
            const pupil = 1-smooth(radial/.11), ring = smooth((v-.52)/.32)*(1-pupil);
            const depth = highlight?50:18*pupil-13*ring;
            return [a+(p.eyeBallX*(highlight?.47:.42)*radius+jx*(radius+depth)),
              b-(highlight?20:17)*p.eyeBallY+jy*(highlight?88:36+depth)];
          },clip,highlight?[0,1]:Array.from({length:13},(_,i) => i/12),(highlight?'glint':'iris')+side);
        }
      }
      for (const upper of [false,true]) {
        const key = upper ? l?'eyeUpperLashL':'eyeUpperLashR' : l?'eyeLowerLashL':'eyeLowerLashR';
        patch(key,upper?18:17,64,(a,b) => {
          // Smooth the displacement (not the painted lash itself) to keep
          // individual hair tips from stepping with integer alpha columns.
          let offset=0;
          for (let i=-4;i<=4;i++) {
            const e=lid(cfg.lashConformBend?a+i*radius*.045:ox);
            const y=upper?e.top:e.bottom;
            offset+=(e.move(y)-y)*(5-abs(i))/25;
          }
          return [a,b+offset-(upper?lag*8:smile*2)];
        },{edgeAA:true,opacity:upper?1:.38+.62*min(1,open/.85)},[0,1],(upper?'lash':'lowerLid')+side,
          upper && jawSeam ? (x,y)=>{
            // Some registered lash layers include copies of the brow and
            // outer lower rim. Keep only the band around the upper lash.
            const u=s*(X(x)-ox)/radius, centerY=cy*unit+fy;
            return min(centerY+radius*unit*(.39-.18*u),max(y,centerY-radius*unit*(.84+.29*u)));
          }:undefined);
      }
      patch(l?'browL':'browR',19,1,(a,b) => [a,b-27*by+s*(a-ox)*.3*tilt]);
      continue;
    }
    const blushX = cx+s*29;
    oval('blush'+side,14,blushX,cy+57,65,32,r.blushHex,{opacity:r.blushOpacity,feather:true,clipMaskId:'face'});
    for (let j=0;j<3;j++) {
      const bx = blushX+j*10-10;
      add('freckle'+side+j,14,[[bx-3,cy+61],[bx+1,cy+51],[bx+3,cy+51],[bx,cy+61]],r.blushHex,{opacity:.65,clipMaskId:'face'});
    }
    // Quadratic lid arcs share endpoints; closed lids coincide point for point.
    function lids(u: number) {
      const arch = 1-u*u, base = cy-7*s*u+scale*arch*(15-38*smile);
      const aperture = scale*arch*open*(1-.45*smile);
      return {px:cx+w*u,top:base-71*aperture,bottom:base+31*aperture};
    }
    band('sclera'+side,15,'#DBD4E6',u => {
      const {px,top,bottom} = lids(u);
      return [[px,top],[px,bottom]];
    },{writesMaskId:mask,gradient:'#FFFFFF'},64);
    band('lidShadow'+side,16,r.lashHex,u => {
      const {px,top} = lids(u);
      return [[px,top],[px,top+18*(1-u*u)]];
    },{...clip,opacity:.28},64);
    const ix = cx+p.eyeBallX*w*.42+(physics?.irisJellyX ?? 0)*w;
    const iy = cy-p.eyeBallY*26+scale*2+(physics?.irisJellyY ?? 0)*36;
    const rx = w*.62*(1+(physics?.irisJellyX ?? 0)), ry = 54*scale*(1+(physics?.irisJellyY ?? 0));
    const custom = l ? t?.irisLeftDataUri || t?.irisLeftPath : t?.irisRightDataUri || t?.irisRightPath;
    if (custom) oval('iris'+side,16,ix,iy,rx,ry,'#ffffff',{...clip,texture:l?'irisLeft':'irisRight'});
    else {
      oval('iris'+side,16,ix,iy,rx,ry,r.lashHex,clip);
      oval('irisColor'+side,16,ix,iy,rx*.93,ry*.93,r.irisPrimaryHex,{...clip,gradient:r.irisSecondaryHex});
      band('irisGlow'+side,16,r.irisSecondaryHex,u => {
        const arc = sqrt(1-u*u), a = ix+u*rx*.79-12*(physics?.irisJellyX??0);
        const b = iy+ry*.12-13*(physics?.irisJellyY??0);
        return [[a,b+ry*.38*arc],[a,b+ry*.74*arc]];
      },clip);
      if (r.pupilStyle === 'heart' || r.pupilStyle === 'star')
        jewel('pupil'+side,16,ix,iy,rx*.54,r.lashHex,r.pupilStyle,clip);
      else oval('pupil'+side,16,ix,iy,rx*(r.pupilStyle==='cat'?.14:.41),ry*.52,r.lashHex,clip);
      const hx = ix-rx*.43+50*(physics?.irisJellyX ?? 0), hy = iy-ry*.44+52*(physics?.irisJellyY ?? 0);
      oval('glint'+side,16,hx,hy,rx*.25,ry*.18,'#ffffff',clip);
      jewel('spark'+side,16,ix+rx*.52-28*(physics?.irisJellyX??0),iy+ry*.29-32*(physics?.irisJellyY??0),rx*.22,'#ffffff','spark',clip);
      oval('pin'+side,16,ix-rx*.25,iy+ry*.64,3,3,'#ffffff',clip,12);
    }
    band('lowerLid'+side,17,r.lashHex,u => {
      const {px,bottom} = lids(u);
      return [[px,bottom],[px,bottom+3*(1+s*u)*open]];
    },{opacity:.70,edgeAA:true},64);
    band('lash'+side,18,r.lashHex,u => {
      const {px,top} = lids(u), thickness = (1-u*u)*7+4*(1+s*u);
      return [[px,top-thickness],[px,top+1]];
    },{edgeAA:true},cfg.lashConformBend?64:48);
    for (let j=0;j<2;j++) {
      const {px,top} = lids(s*(.96-j*.14));
      add('wing'+side+j,18,[[px-s*10,top-12],[px+s*(28-j*10),top-21-j*8-45*lag],[px+s*3,top+1]],r.lashHex);
    }
    band('brow'+side,19,r.browHex,u => {
      const bx = cx+w*.82*u, y0 = cy-85-27*by+s*u*22*tilt-(1-u*u)*(13+6*tilt);
      const thick = r.browThickness*(5-2*s*u)*sqrt(1-u*u);
      return [[bx,y0-thick],[bx,y0+thick]];
    });
  }
  binding='face';
  const [nx,ny]=fromCcs(...anchors.noseTipCcs);
  if (ccs.shadowGain && (!pack||parts?.faceBase))
    oval('noseRelief',20,nx+Math.sign(turn)*19,ny-4,24,43,'#422639',
      {clipMaskId:'face',feather:true,opacity:ccs.shadowGain});
  if (!pack) {
    oval('noseShadow',20,nx,ny,14,10,r.skinShadowHex,{feather:true});
    add('nose',20,[[nx-6,ny],[nx,ny+7],[nx+6,ny+1]],r.skinShadowHex);
    oval('noseGleam',20,nx-3,ny-4,5,3,'#FFFFFF');
  }
  const lipColor = measured?.lipHex ?? r.lipHex;
  const form = p.mouthForm, open = p.mouthOpen, funnel = p.mouthFunnel??0, pucker = p.mouthPucker??0;
  const [mx,restY]=fromCcs(...anchors.mouthCenterCcs),my=restY-3*pucker;
  const mw=(42+22*form+11*open)*(1-.29*funnel-.36*pucker);
  // The painted nose is already part of faceBase. A second line tracks the wrong landmark.
  if (!parts?.faceBase && cfg.noseProfileLine && abs(turn)>.1) {
    const bx = nx, by = ny;
    add('noseProfileLine',20,[[bx-8*turn,by-31],[bx-8*turn,by-31],[bx+10*turn,by],
      [bx+7*turn,by-1],[bx-4*turn,by+5],[bx-4*turn,by+5]],lipColor,{opacity:.55*abs(turn)},'strip');
  }
  function lips(u: number) {
    const arch = 1-u*u, py = my-(21*form*u*u+23*p.mouthSkew*u*(.65+.35*u*u));
    const gap = open*(63+12*form+19*funnel-8*pucker)*arch*(1+.12*p.mouthSkew*u);
    return {px:mx+mw*u,top:py-gap*.33,bottom:py+gap*.67};
  }
  if (parts?.mouth) {
    const [l=0,t=0,right=W,bottom=H]=region('mouth');
    const height=(bottom-t)/unit;
    const width=(right-l)/unit/2*(1+.19*(form-.15))*(1-.28*funnel-.34*pucker);
    const x0=X((l+right)/2);
    const y0=-3*pucker;
    const gap=max(0,(open-.04)/.96)*height*(.92+.13*form+.21*funnel-.12*pucker);
    const line=(u:number) => {
      const x=l+(u+1)*(right-l)*.5;
      const seam=measured?.lipSeam?.[min(right-1,Math.floor(x))] ?? t+.4*(bottom-t);
      const arch=1-u*u, center=Y(seam)+y0-(13*(form-.15)*u*u+12*p.mouthSkew*u);
      return {x,seam,px:x0+u*width,top:center-.28*gap*arch,bottom:center+.72*gap*arch};
    };
    const center=line(0);
    oval('lipShadow',20,x0,center.bottom+.75*height,width*.47,height*.19,
      '#483754',{clipMaskId:'face',feather:true,opacity:.32});
    band('lipFold',20,'#392940',u=>{
      const x=x0+width*.34*u, y=center.bottom+.66*height;
      return [[x,y],[x,y+height*.25*(1-u*u)]];
    },{clipMaskId:'face',fade:'inside',opacity:.46});
    if (gap>0) {
      band('mouth',21,'#461e32',u=>{
        const a=line(u);
        return [[a.px,a.top-1],[a.px,a.bottom+1]];
      },{writesMaskId:'mouth',edgeAA:true,gradient:lipColor},12);
      const clip={clipMaskId:'mouth'} as const;
      oval('tongue',22,x0,center.bottom,width*.85,gap*.63,'#f08c99',{...clip,feather:true,opacity:.68});
      band('teeth',22,'#ffe6df',u=>{
        const a=line(u);
        return [[a.px,a.top],[a.px,a.top+min(10,gap*.35)*(1-u*u)]];
      },{...clip,fade:'stroke',opacity:.62},12);
    }
    // The four rows share the source ink seam, including its cupid's bow.
    // Offset only the interior boundary, preserving the gloss on the lower lip.
    for (let row=0;row<4;row++) {
      const upper=row<2, points:Pt[]=[], uv:Pt[]=[];
      for (let i=0;i<=12;i++) for (const v of [row*.5,(row+1)*.5]) {
        const a=line(i/6-1), y=a.seam+(v-1)*(upper?a.seam-t:bottom-a.seam);
        points.push([a.px,(upper?a.top:a.bottom)+(y-a.seam)/unit]);
        uv.push([a.x/W,y/H]);
      }
      const id=gap>0?(upper?'upperLipMesh':'lowerLipMesh'):'mouthMesh';
      add(id+(row%(gap>0?2:4)||''),23,points,'#ffffff',{texture:'mouth',uv,edgeAA:gap>0},'strip');
    }
  } else {
    if (open > 0) {
      band('mouth',21,r.mouthInnerHex,u => {
        const {px,top,bottom} = lips(u);
        return [[px,top],[px,bottom]];
      },{writesMaskId:'mouth',gradient:lipColor});
      const clip = {clipMaskId:'mouth'} as const;
      oval('tongue',22,mx,my+open*48,mw*.84,open*29,r.blushHex,clip);
      band('teeth',22,'#FFFDF9',u => {
        const {px,top} = lips(u);
        return [[px,top-3],[px,top+min(12,open*17)]];
      },clip);
      if (r.fangsEnabled) for (const s of [-1,1]) {
        const {px,top} = lips(s*.63);
        add('fang'+s,22,[[px-11,top+2],[px+11,top+2],[px-s*2,top+32]],'#FFFDF9',clip);
      }
    }
    // The derivative of each lip curve gives its own unit normal after yaw and pitch.
    const closed = pack?1-smooth(open/.3):0;
    function stroke(u: number,edge: 'top'|'bottom',h = edge==='top'?2.35-1.675*closed:1.5): [Pt,Pt] {
      const at=(t:number)=>{const q=lips(t);return projectPoint([q.px,q[edge]]);};
      const [x,y]=at(u), [a,b]=at(u-.001), [c,d]=at(u+.001);
      const slope=cfg.uniformLipStroke?(d-b)/(c-a):0;
      const dy=h/sqrt(1+slope*slope),dx=-slope*dy;
      return [[x-dx,y-dy],[x+dx,y+dy]];
    }
    // A tapered wash keeps the 1.35 px centre line readable after minification.
    if (closed>0) band('lipWash',23,lipColor,u => stroke(u,'top',3.1-2.3*u*u),
      {world:true,fade:'stroke',opacity:.42*closed},64);
    band('lip',23,lipColor,u => stroke(u,'top'),{world:true,edgeAA:true,fade:pack?'stroke':undefined,opacity:1-.28*closed},64);
    if (open>0) band('lowerLip',23,lipColor,u => stroke(u,'bottom'),{world:true,opacity:min(1,open*4),edgeAA:true},64);
  }
  binding='front';
  const firstHair = list.length;
  if (pack) {
    hairPatch('hairFront',24); hairPatch('hairSideL',25); hairPatch('hairSideR',25); if (!parts?.headwearL && !parts?.headwearR) hairPatch('headwear',29);
  } else if (t?.hairFrontDataUri || t?.hairFrontPath) {
    add('hairFront',24,[[-335,-344],[335,-344],[335+sway,340],[-335+sway,340]],'#FFFFFF',{texture:'hairFront'});
  } else if (hair) {
    const bob = r.hairStyle==='short-bob';
    // Sample by latitude so the dome is smooth even at both temples.
    band('hairCap',24,r.hairHex,u => {
      const arc = cos(u*PI/2), px = 263*sin(u*PI/2);
      return [[px,-58-277*arc],[px,-58-86*arc]];
    },{},48);
    for (let i=-3;i<=3;i++) {
      const side = i<0?-1:1, d = abs(i)/3;
      const start = -223+42*d*d, tip = -20-11*cos(i*2.3+.6);
      band('bangs'+i,25,r.hairHex,u => {
        const a=(1+u)/2, k=1-a;
        const px=i*(40+12*a)+side*(bob?20:29)*4*a*k
          +(1-ccs.rootWeight(a))*sway*.65+a*a*(bob?9:-6);
        const py=start*k+tip*a, w=(48+4*d)*(1-a*a*a);
        return [[px-w,py],[px+w,py]];
      },{gradient:r.browHex},48);
    }
    binding='side';
    for (const s of [-1,1]) {
      band(s<0?'sideLockL':'sideLockR',25,r.hairHex,u => {
        const a=(1+u)/2, k=1-a;
        const px=s*(171*k*k+2*293*k*a+(bob?187:175)*a*a)
          +sway*(1-ccs.rootWeight(a));
        const py=-168*k+(bob?231:153)*a;
        const w=(34+13*sin(PI*a))*(1-a*a*a);
        return [[px-w,py],[px+w,py]];
      },{gradient:r.browHex},48);
    }
    // Every root stays at the crown colour until the same latitude.
    // A per-strip bounding-box gradient would reveal rectangular root seams.
    for (const g of list.slice(firstHair)) if (g.zOrder===25) {
      const tip=g.points[g.points.length-1]![1];
      g.uv=g.points.map(([,y])=>[0,.82*smooth((y+160)/(tip+160))]);
    }
    binding='front';
    band('hairSheen',26,'#ffffff',u => {
      const arc=cos(u*.91), px=263*sin(u*.91), py=-58-177*arc;
      return [[px,py],[px,py+17*(1-u*u)]];
    },{opacity:.31,fade:'stroke'},48);
  }
  if (bangs) {
    for (const g of list.slice(firstHair)) if (g.zOrder===24 || (g.zOrder===25 && !g.texture)) {
      g.writesMaskId='bangs';
      const pts = g.points.map(([a,b]):Pt => [a+turn*11,b+13-6*lift]);
      binding='shadow';
      add('bangsShadow-'+g.id,12,pts,r.skinShadowHex,{clipMaskId:'face',opacity:cfg.bangsShadowOpacity,
        texture:g.texture,uv:g.uv,world:g.world},g.topology);
    }
    for (const g of list.slice(0,firstHair)) {
      if (g.zOrder===18 || g.zOrder===19) {
        list.push({...g,id:'translucent-'+g.id,zOrder:g.zOrder+9,
        clipMaskId:'bangs',opacity:g.opacity*(g.zOrder===19?cfg.translucentBrowAlpha:cfg.translucentLashAlpha),points:g.points.map(([a,b]) => [a,b])});
        layers.set(list.at(-1)!,layers.get(g)!);
      }
    }
  }
  // Freeze local UVs and fan centres before projection. A non-linear surface
  // does not in general map the mean to the mean of projected vertices.
  for (const g of list) {
    if (g.topology==='fan') {
      const n=g.points.length;
      g.center=g.points.reduce<Pt>((q,v)=>[q[0]+v[0],q[1]+v[1]],[0,0]);
      g.center[0]/=n; g.center[1]/=n;
    }
    if (!g.uv && (g.gradient||g.feather||g.texture)) {
      const xs=g.points.map(v=>v[0]),ys=g.points.map(v=>v[1]);
      const l=min(...xs),t=min(...ys),w=max(1e-9,max(...xs)-l),h=max(1e-9,max(...ys)-t);
      const uv=([x,y]:Pt,i:number):Pt=>{
        const v=g.fade||g.edgeAA?i%2:(y-t)/h;
        return [g.texture==='hairFront'?(x-g.points[0]![0]-v*(g.points[3]![0]-g.points[0]![0]))/
          (g.points[1]![0]-g.points[0]![0]):(x-l)/w,v];
      };
      g.uv=g.points.map(uv);
      if(g.center) g.centerUV=uv(g.center,0);
    }
    if (!g.world) {
      const layer=layers.get(g)!;
      const seal=pack && g.texture && ['rear','shadow','side','front'].includes(layer) && bleed(g.texture as Nb3Part);
      const bind=(v:Pt)=>seal?bleedPoint(v,layer):projectPoint(v,layer);
      g.points=g.points.map(bind);
      if(g.center) g.center=bind(g.center);
    }
  }
  const {width,height}=project, stage=720/min(width,height);
  const fitChar=min(width/W,height/H)*stage,fitBg=max(width/W,height/H)*1.07*stage;
  for (const g of list) {
    const bg=g.texture==='background'||g.id.startsWith('bokeh');
    const frame=([a,b]:Pt):Pt=>{
      const x=a*unit+fx-W/2, y=b*unit+fy-H/2;
      return bg?[x*fitBg-16*turn*unit*fitChar,y*fitBg+9*lift*unit*fitChar]:[x*fitChar,y*fitChar];
    };
    g.points=g.points.map(frame);
    if(g.center) g.center=frame(g.center);
  }
  return list.sort((a,b) => a.zOrder-b.zOrder);
}
