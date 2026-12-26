import type { SpatialFrame } from './bind.js';

type Plane=SpatialFrame['planes'][number];
const vertex=`#version 300 es
uniform vec3 corners[4];
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 p=corners[gl_VertexID];
  gl_Position=vec4(p.xy,0.,p.z);
}`;
const fragment=`#version 300 es
precision highp float;
uniform sampler2D plane;
uniform vec2 radius;
uniform float opacity;
in vec2 uv;
out vec4 pixel;
vec4 tap(vec2 p){
  if(any(lessThan(p,vec2(0))) || any(greaterThan(p,vec2(1)))) return vec4(0);
  return texture(plane,p);
}
void main(){
  vec4 sum=tap(uv);
  if(radius.x>0.){
    for(int i=1;i<=16;i++){
      float a=float(i)*2.39996323;
      sum+=tap(uv+radius*sqrt(float(i)/16.)*vec2(cos(a),sin(a)));
    }
    sum/=17.;
  }
  pixel=sum*opacity;
}`;

const combine={
  start:'source-over',union:'source-over',subtract:'destination-out',
  intersect:'destination-in',xor:'xor',mask:'destination-in',
} as const;

// One CPU scratch surface, one GPU texture per plane. D04 masks wrap the
// preceding result in contour order, with offsets in local path coordinates.
function raster(canvas:HTMLCanvasElement,p:Plane) {
  const {width,height,x,y}=p.bounds;
  const density=Math.min(1,2048/Math.max(width,height));
  canvas.width=Math.max(1,Math.ceil(width*density));
  canvas.height=Math.max(1,Math.ceil(height*density));
  const ctx=canvas.getContext('2d');
  if (!ctx) throw Error('NO_RASTER');
  ctx.scale(canvas.width/width,canvas.height/height);
  ctx.translate(-x,-y);
  for (const c of p.plan) {
    ctx.save();
    ctx.globalCompositeOperation=combine[c.op];
    const offset=p.masks.find(m=>m.id===c.id);
    if (offset) ctx.translate(offset.x,offset.y);
    const path=new Path2D(c.d);
    if (c.closed && (p.paint.fill!=='none' || c.op==='mask')) {
      ctx.fillStyle=c.op==='mask' ? '#000000' : p.paint.fill;
      ctx.fill(path);
    }
    if (c.op!=='mask' && p.paint.stroke!=='none' && p.paint.strokeWidth>0) {
      ctx.strokeStyle=p.paint.stroke;
      ctx.lineWidth=p.paint.strokeWidth;
      ctx.stroke(path);
    }
    ctx.restore();
  }
}

function rail(d:string) {
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d',d);
  const length=path.getTotalLength();
  return (progress:number,[a,b,c,e,x,y]:NonNullable<Plane['guide']>['world'])=>{
    const point=path.getPointAtLength(progress*length);
    return {x:a*point.x+c*point.y+x,y:b*point.x+e*point.y+y};
  };
}

export function renderer(gl:WebGL2RenderingContext) {
  const program=gl.createProgram();
  if (!program) throw Error('NO_PROGRAM');
  function attach(type:number,source:string) {
    const shader=gl.createShader(type);
    if (!shader) throw Error('NO_SHADER');
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program!,shader);
    gl.deleteShader(shader);
  }
  try {
    attach(gl.VERTEX_SHADER,vertex);
    attach(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('LINK_FAILED');
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  }
  const corners=gl.getUniformLocation(program,'corners[0]');
  const radius=gl.getUniformLocation(program,'radius');
  const opacity=gl.getUniformLocation(program,'opacity');
  const scratch=document.createElement('canvas');
  const cache=new Map<string,{texture:WebGLTexture;key:string;point?:ReturnType<typeof rail>}>();
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1);
  return {
    draw(frame:SpatialFrame) {
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.clear(gl.COLOR_BUFFER_BIT);
      let pixels=0;
      for (const p of frame.planes) {
        let entry=cache.get(p.id);
        if (!entry) {
          const texture=gl.createTexture();
          if (!texture) throw Error('NO_TEXTURE');
          entry={texture,key:'',point:p.guide && rail(p.guide.d)};
          cache.set(p.id,entry);
          gl.bindTexture(gl.TEXTURE_2D,texture);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        } else gl.bindTexture(gl.TEXTURE_2D,entry.texture);
        pixels+=Math.min(2048,Math.ceil(p.bounds.width))*Math.min(2048,Math.ceil(p.bounds.height));
        if (pixels>16777216) throw Error('TEXTURE_BUDGET');
        const key=JSON.stringify(p.masks);
        if (key!==entry.key) {
          raster(scratch,p);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scratch);
          entry.key=key;
        }
        const point=p.guide && entry.point?.(p.progress,p.guide.world);
        gl.uniform3fv(corners,p.corners(point));
        gl.uniform2f(radius,p.blur/p.bounds.width,p.blur/p.bounds.height);
        gl.uniform1f(opacity,p.alpha);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      }
      if (gl.isContextLost() || gl.getError()!==gl.NO_ERROR) throw Error('DEVICE_INTERRUPTED');
    },
    dispose() {
      for (const {texture} of cache.values()) gl.deleteTexture(texture);
      cache.clear();
      gl.useProgram(null);
      gl.deleteProgram(program);
    },
  };
}
