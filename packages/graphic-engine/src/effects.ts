import { objectRef, type PathObject } from './objects.js';

export interface Effects {
  gradient: 'none' | 'linear' | 'radial';
  from: string;
  to: string;
  angle: number;
  blend: 'source-over' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten';
  brightness: number;
  contrast: number;
}

export function defaultEffects(): Effects {
  return {gradient:'none', from:'#1358b3', to:'#d64361', angle:0,
    blend:'source-over', brightness:100, contrast:100};
}

export function validateEffects(e: Effects) {
  if (!e || Object.keys(e).sort().join() !== 'angle,blend,brightness,contrast,from,gradient,to' ||
      !['none','linear','radial'].includes(e.gradient) ||
      !['source-over','multiply','screen','overlay','darken','lighten'].includes(e.blend) ||
      ![e.from,e.to].every(c=>typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) ||
      !Number.isFinite(e.angle) || Math.abs(e.angle)>360 ||
      ![e.brightness,e.contrast].every(n=>Number.isFinite(n) && n>=0 && n<=200))
    throw Error('INVALID_EFFECTS');
}

export function surface(width:number,height:number) {
  if (![width,height].every(n=>Number.isSafeInteger(n) && n>0 && n<=16384) || width*height>64_000_000)
    throw Error('INVALID_SIZE');
  const canvas = document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  if (!ctx) throw Error('CAPABILITY_GAP');
  return ctx;
}

// Tint one complete alpha mask. Rotating individual glyphs must not rotate or restart the gradient.
export function compositeEffects(target:CanvasRenderingContext2D, plate:HTMLCanvasElement,
  width:number,height:number,e:Effects) {
  validateEffects(e);
  let image = plate;
  if (e.gradient!=='none') {
    const mask = surface(plate.width,plate.height);
    mask.drawImage(plate,0,0);
    mask.globalCompositeOperation='source-in';
    mask.scale(plate.width/width,plate.height/height);
    const x=width/2, y=height/2, a=e.angle*Math.PI/180;
    const dx=Math.cos(a), dy=Math.sin(a), radius=x*Math.abs(dx)+y*Math.abs(dy);
    const gradient=e.gradient==='linear'
      ? mask.createLinearGradient(x-radius*dx,y-radius*dy,x+radius*dx,y+radius*dy)
      : mask.createRadialGradient(x,y,0,x,y,Math.hypot(x,y));
    gradient.addColorStop(0,e.from);
    gradient.addColorStop(1,e.to);
    mask.fillStyle=gradient;
    mask.fillRect(0,0,width,height);
    image=mask.canvas;
  }
  target.save();
  try {
    target.globalCompositeOperation=e.blend;
    if (target.globalCompositeOperation!==e.blend) throw Error('CAPABILITY_GAP');
    if (e.brightness!==100 || e.contrast!==100) {
      if (!('filter' in target)) throw Error('CAPABILITY_GAP');
      target.filter='brightness('+e.brightness+'%) contrast('+e.contrast+'%)';
      if (target.filter==='none') throw Error('CAPABILITY_GAP');
    }
    target.drawImage(image,0,0,width,height);
  } finally { target.restore(); }
}

// C05 shapes in layer coordinates. Keep the original stroke separate from any text mask.
export function paintShape(ctx:CanvasRenderingContext2D,p:PathObject,ref:string) {
  if (p.kind!=='path' || objectRef(p)!==ref) throw Error('RECHECK_REQUIRED');
  const {width:w,height:h}=p;
  const path=new Path2D();
  if (p.shape==='rect') path.rect(0,0,w,h);
  else if (p.shape==='ellipse') path.ellipse(w/2,h/2,w/2,h/2,0,0,2*Math.PI);
  else {
    path.moveTo(w/2,0);
    path.lineTo(w,h);
    path.lineTo(0,h);
    path.closePath();
  }
  ctx.save();
  try {
    if (p.fill!=='none') {
      ctx.fillStyle=p.fill;
      ctx.fill(path);
    }
    if (p.stroke!=='none' && p.strokeWidth>0) {
      ctx.lineJoin='round';
      ctx.lineWidth=p.strokeWidth;
      ctx.strokeStyle=p.stroke;
      ctx.stroke(path);
    }
  } finally { ctx.restore(); }
}
