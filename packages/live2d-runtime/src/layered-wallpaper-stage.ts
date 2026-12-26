import { assertLayeredWallpaperProject, type LayeredWallpaperV1, type WallpaperLayerSpecV1 as Layer } from './layered-wallpaper-schema.js';

export interface IsolationOptions {
  hiddenLayerIds: string[];
  soloDrivenLayerIds: string[] | null;
  overrideAnglesDeg: Record<string,number>;
  renderMode: 'layered' | 'legacy-single-uv-compare';
}
export interface WallpaperPose {
  headDx?: number; headDy?: number; headRollDeg?: number;
  cameraDx?: number; cameraDy?: number;
}
export function effectiveSwingScale({backingAudit:b}:Layer) {
  return Math.min(b.status==='NEEDS_INPAINT' ? .25 : 1,b.maxAllowedSwingScale);
}

export function evaluateLayerMotion(p:LayeredWallpaperV1,l:Layer,time:number,opt:Partial<IsolationOptions>,pose:WallpaperPose={}) {
  const {motion:m,anchor:a}=l;
  const solo=opt.soloDrivenLayerIds;
  const driven=!solo || solo.includes(l.id);
  const phase=2*Math.PI*time/p.durationSec;
  const wave=Math.sin(phase*m.cyclesPerLoop+m.phaseOffsetRad);
  const angle=opt.overrideAnglesDeg?.[l.id];
  const swing=driven && (m.kind==='pendulum_rigid'||m.kind==='ribbon_chain')
    ? (typeof angle==='number' && Number.isFinite(angle) ? angle : wave*m.maxAngleDeg)*effectiveSwingScale(l) : 0;
  const body=p.layers.find(v=>v.id===a.parentLayerId);
  const head=body ?? l;
  const inherit=solo ? 0 : body ? a.inheritParentMotion : m.kind==='head_base' ? 1 : 0;
  let dx=(pose.headDx??2*Math.sin(phase))*inherit;
  let dy=(pose.headDy??1.5*Math.sin(phase*2))*inherit;
  if(!solo && m.kind==='camera_bg'){
    dx=pose.cameraDx??-1.5*Math.sin(phase);
    dy=pose.cameraDy??Math.sin(phase);
  }
  if(!solo && m.kind==='float_deco'){dx=4*wave;dy=3*Math.cos(phase)}
  return {dx,dy,origin:head.anchor.pivotPx,roll:(pose.headRollDeg??.65*Math.sin(phase))*inherit,swing};
}

const vertex = `#version 300 es
layout(location=0) in vec2 pos;
uniform vec2 size,root,axis,origin,delta;
uniform float swing,roll;
uniform bool ribbon;
uniform bool clippedBottom;
uniform bvec2 clippedSides;
out vec2 uv;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
  uv=pos/size;
  float s=clamp(dot(pos-root,axis)/max(dot(axis,axis),0.0001),0.,1.);
  float w=ribbon?s*s*(3.-2.*s):1.;
  vec2 p=root+rot(swing*w)*(pos-root);
  p=origin+rot(roll)*(p-origin)+delta;
  // A full-canvas cutout may end mid-strand. Keep that cut at the frame
  // edge rather than swinging a straight, cropped end into view.
  if(clippedBottom){
    float gap=size.y-pos.y;
    p.y=max(pos.y-gap*.8,mix(pos.y,p.y,smoothstep(0.,size.y*.25,gap)));
  }
  if(clippedSides.x || clippedSides.y){
    float gap=min(clippedSides.x?pos.x:size.x,clippedSides.y?size.x-pos.x:size.x);
    p.x=mix(pos.x,p.x,smoothstep(0.,size.x*.18,gap));
  }
  gl_Position=vec4(p/size*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D tex;
uniform bool movingPart;
uniform vec2 size;
uniform int n;
uniform vec4 zone[8];
uniform vec2 pivot[8];
out vec4 color;
void main(){
  vec2 p=uv*size;
  for(int i=0;i<n;i++){
    vec2 d=p-pivot[i];
    float a=-zone[i].w*(1.-smoothstep(.28,1.,length(p-zone[i].xy)/zone[i].z));
    float c=cos(a),s=sin(a);
    p+=mat2(c,s,-s,c)*d-d;
  }
  color=texture(tex,p/size);
  // Linear filtering can reintroduce a faint fringe inside a transparent hole.
  // Zero all premultiplied components below the visible coverage threshold.
  if(movingPart && color.a<=0.02)color=vec4(0.);
}`;

export async function mountLayeredWallpaperStage(canvas:HTMLCanvasElement,p:LayeredWallpaperV1,
  resolveImage=(key:string)=>p.assets?.[key]??key) {
  assertLayeredWallpaperProject(p);
  const {width:w,height:h}=p;
  canvas.width=w; canvas.height=h;
  const context=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true});
  if(!context) throw Error('WebGL2 required');
  const gl=context;
  const program=gl.createProgram()!;
  const cleanup:Array<()=>void>=[()=>gl.deleteProgram(program)];
  function dispose(){gl.useProgram(null); for(const fn of cleanup.splice(0))fn()}
  async function mesh(key:string,l?:Layer){
    const img=new Image();
    img.src=resolveImage(key);
    try { await img.decode() } catch { throw Error('PNG decode failed: '+key) }
    if(img.naturalWidth!==w||img.naturalHeight!==h) throw Error('PNG dimensions: '+key);
    const texture=gl.createTexture()!, vao=gl.createVertexArray()!, buffer=gl.createBuffer()!;
    cleanup.push(()=>{gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao)});
    gl.bindTexture(gl.TEXTURE_2D,texture);
    for(const v of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,v,gl.CLAMP_TO_EDGE);
    for(const v of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,v,gl.LINEAR);
    // Premultiply before filtering so transparent RGB cannot bleed into edges.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
    const ribbon=l?.motion.kind==='ribbon_chain';
    const axis=(length:number,i:number)=>{
      const cuts=new Set([0,length]);
      if(l && ribbon){
        cuts.add(l.anchor.pivotPx[i]!); cuts.add(l.anchor.tipPx[i]!);
        const n=Math.min(128,Math.max(32,l.motion.segments*4));
        for(let j=1;j<n;j++)cuts.add(length*j/n);
      }
      return [...cuts].sort((a,b)=>a-b);
    };
    const xs=axis(w,0),ys=axis(h,1),points:number[]=[];
    for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
      const x=xs[i-1]!,y=ys[j-1]!,u=xs[i]!,v=ys[j]!;
      points.push(x,y,u,y,x,v,x,v,u,y,u,v);
    }
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    if(gl.getError()!==gl.NO_ERROR) throw Error('WebGL upload: '+key);
    return {texture,vao,count:points.length/2};
  }
  try {
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
      const shader=gl.createShader(type)!;
      gl.shaderSource(shader,src);gl.compileShader(shader);
      gl.attachShader(program,shader);gl.deleteShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)??'shader');
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??'link');
    gl.useProgram(program);
    gl.disable(gl.DITHER);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0,0,w,h);
    const uniforms=new Map<string,WebGLUniformLocation|null>();
    function loc(name:string){
      if(!uniforms.has(name))uniforms.set(name,gl.getUniformLocation(program,name));
      return uniforms.get(name)!;
    }
    gl.uniform2f(loc('size'),w,h);
    const source=await mesh(p.sourceAssetKey??p.sourceImagePath);
    const meshes=new Map<string,typeof source>();
    for(const l of p.layers)meshes.set(l.id,await mesh(l.assetKey??l.imagePath,l));
    let options:IsolationOptions={hiddenLayerIds:p.layers.filter(l=>!l.visibleByDefault).map(l=>l.id),
      soloDrivenLayerIds:null,overrideAnglesDeg:{},renderMode:'layered'};
    let time=0,pose:WallpaperPose={};
    const rad=Math.PI/180;
    function draw(only?:string){
      const g=gl;
      g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
      const legacy=!only && options.renderMode==='legacy-single-uv-compare';
      let n=0;
      for(const l of p.layers){
        if(options.hiddenLayerIds.includes(l.id)||(only && only!==l.id))continue;
        const m=evaluateLayerMotion(p,l,time,options,pose);
        const [x,y]=l.anchor.pivotPx,[u,v]=l.anchor.tipPx;
        if(legacy){
          if(m.swing){
            if(n>=8)throw Error('Too many UV control zones');
            const [bx,by,bw,bh]=l.bboxPx;
            g.uniform4f(loc('zone['+n+']'),bx+bw/2,by+bh/2,Math.hypot(bw,bh)*.8+75,m.swing*rad);
            g.uniform2f(loc('pivot['+n+']'),x,y);n++;
          }
          continue;
        }
        g.uniform1i(loc('n'),0);
        g.uniform2f(loc('root'),x,y);g.uniform2f(loc('axis'),u-x,v-y);
        g.uniform2f(loc('origin'),...m.origin);g.uniform2f(loc('delta'),m.dx,m.dy);
        g.uniform1f(loc('swing'),m.swing*rad);g.uniform1f(loc('roll'),m.roll*rad);
        g.uniform1i(loc('ribbon'),Number(l.motion.kind==='ribbon_chain'));
        g.uniform1i(loc('clippedBottom'),Number(l.motion.kind==='ribbon_chain'&&l.bboxPx[1]+l.bboxPx[3]===h));
        // Registration can leave a one-pixel transparent rim along a cropped edge.
        const hair=l.motion.kind==='ribbon_chain';
        g.uniform2i(loc('clippedSides'),Number(hair&&l.bboxPx[0]<=1),Number(hair&&l.bboxPx[0]+l.bboxPx[2]>=w-1));
        g.uniform1i(loc('movingPart'),Number(l.motion.kind==='ribbon_chain'||l.motion.kind==='pendulum_rigid'));
        paint(meshes.get(l.id)!);
      }
      if(legacy){
        g.uniform1i(loc('clippedBottom'),0);
        g.uniform2i(loc('clippedSides'),0,0);
        g.uniform1i(loc('movingPart'),0);
        g.uniform1i(loc('n'),n);
        for(const k of ['root','axis','origin','delta'])g.uniform2f(loc(k),0,0);
        g.uniform1f(loc('swing'),0);g.uniform1f(loc('roll'),0);
        paint(source);
      }
      function paint(a:typeof source){
        g.bindTexture(g.TEXTURE_2D,a.texture);g.bindVertexArray(a.vao);g.drawArrays(g.TRIANGLES,0,a.count);
      }
    }
    function readPixels(rect=[0,0,w,h]){
      const [x,y,rw,rh]=rect as [number,number,number,number];
      const data=new Uint8Array(rw*rh*4),row=rw*4;
      gl.readPixels(x,h-y-rh,rw,rh,gl.RGBA,gl.UNSIGNED_BYTE,data);
      if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL readback');
      const temp=new Uint8Array(row);
      for(let i=0;i<Math.floor(rh/2);i++){
        const a=i*row,b=(rh-1-i)*row;
        temp.set(data.subarray(a,a+row));data.copyWithin(a,b,b+row);data.set(temp,b);
      }
      return data;
    }
    return {dispose,readPixels,
      setIsolationOptions(next:Partial<IsolationOptions>){options={...options,...next}},
      render(seconds:number,input:WallpaperPose={}){time=seconds;pose=input;draw()},
      renderAlphaMaskForLayer(id:string,rect?:number[]){
        if(!meshes.has(id))throw Error('Unknown layer '+id);
        draw(id);
        try {
          const rgba=readPixels(rect),mask=new Uint8Array(rgba.length/4);
          for(let i=0;i<mask.length;i++)mask[i]=rgba[i*4+3]!;
          return mask;
        } finally {draw()}
      }
    };
  } catch(e){dispose();throw e}
}
