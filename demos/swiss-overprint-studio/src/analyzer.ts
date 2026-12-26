import { isValidHex, PAPER_PRESETS, SCHEMA_VERSION, type ImageAnalysisResult, type PosterDocument, type TopologyId, type PaperTextureConfig } from './types'
import { applyTopologyToDocument } from './presets'

type Triple = [number,number,number]
const clamp = (x:number, lo=0, hi=1) => Math.max(lo,Math.min(x,hi))
function linear(channel:number) {
  const c = channel/255
  return c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4
}
const lut = Array.from({length:256},(_,i)=>linear(i))
export function rgbToOklab(r:number,g:number,b:number): Triple {
  r = lut[r] ?? linear(r)
  g = lut[g] ?? linear(g)
  b = lut[b] ?? linear(b)
  const l = Math.cbrt(.4122214708*r + .5363325363*g + .0514459929*b)
  const m = Math.cbrt(.2119034982*r + .6806995451*g + .1073969566*b)
  const s = Math.cbrt(.0883024619*r + .2817188376*g + .6299787005*b)
  return [
    .2104542553*l + .793617785*m - .0040720468*s,
    1.9779984951*l - 2.428592205*m + .4505937099*s,
    .0259040371*l + .7827717662*m - .808675766*s
  ]
}

function squared(a:Triple,b:Triple) {
  return (a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2
}
export function oklabDistance(a:Triple,b:Triple): number { return Math.sqrt(squared(a,b)) }
export function rgbToHex(r:number,g:number,b:number): string {
  return '#' + [r,g,b].map(v=>Math.round(clamp(v,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase()
}
export function hexToRgb(hex:string): Triple {
  if (!isValidHex(hex)) throw new Error('[INVALID_HEX]')
  const n = parseInt(hex.slice(1),16)
  return [n>>16,(n>>8)&255,n&255]
}

// Retain hue when a lightness adjustment pushes the ink outside sRGB.
function printHex([L,a,b]:Triple): string {
  const encode = (v:number) => 255*(v<=.0031308 ? 12.92*v : 1.055*v**(1/2.4)-.055)
  for (;;) {
    const l = (L+.3963377774*a+.2158037573*b)**3
    const m = (L-.1055613458*a-.0638541728*b)**3
    const s = (L-.0894841775*a-1.291485548*b)**3
    const r = 4.0767416621*l-3.3077115913*m+.2309699292*s
    const g = -1.2684380046*l+2.6097574011*m-.3413193965*s
    const blue = -.0041960863*l-.7034186147*m+1.707614701*s
    if (Math.min(r,g,blue)>=-1e-6 && Math.max(r,g,blue)<=1.000001)
      return rgbToHex(encode(r),encode(g),encode(blue))
    a *= .94
    b *= .94
  }
}

function clusters(pixels:Triple[]) {
  let seed = 0x1957
  const draw = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const centers = [pixels[Math.floor(draw()*pixels.length)]]
  const weights = new Float64Array(pixels.length).fill(Infinity)
  while (centers.length<8) {
    const last = centers[centers.length-1]
    let total = 0
    for (let i=0;i<pixels.length;i++) {
      weights[i] = Math.min(weights[i],squared(pixels[i],last))
      total += weights[i]
    }
    if (!total) break // fewer than eight distinct colors
    let target = total*draw(), index = 0
    while (index<weights.length-1 && (target-=weights[index])>=0) index++
    centers.push(pixels[index])
  }
  const count = new Uint32Array(centers.length)
  for (let round=0;round<12;round++) {
    count.fill(0)
    const sums:Triple[] = centers.map(()=>[0,0,0])
    for (let i=0;i<pixels.length;i++) {
      const p = pixels[i]
      let best=Infinity, k=0
      for (let j=0;j<centers.length;j++) {
        const d=squared(p,centers[j])
        if (d<best) { best=d; k=j }
      }
      count[k]++
      const sum=sums[k]
      sum[0]+=p[0]
      sum[1]+=p[1]
      sum[2]+=p[2]
    }
    for (let j=0;j<centers.length;j++) {
      const n=count[j], [L,a,b]=sums[j]
      if (n) centers[j]=[L/n,a/n,b/n]
    }
  }
  return centers.filter((_,i)=>count[i]>=pixels.length*.002)
}

const chroma = (p:Triple)=>Math.hypot(p[1],p[2])
const lab = (hex:string)=>rgbToOklab(...hexToRgb(hex))
function inks(colors:Triple[]) {
  colors.sort((a,b)=>chroma(b)-chroma(a))
  const [L,a,b]=colors[0]
  const primary = chroma(colors[0])<.045 ? '#B63A24' : printHex([clamp(L,.365,.715),a,b])
  const p=lab(primary)
  const separation = (c:Triple)=> 1-(p[1]*c[1]+p[2]*c[2])/(chroma(c)*chroma(p))
  const options=colors.slice(1).filter(c=>chroma(c)>.035)
    .map(([l,x,y])=>printHex([clamp(l,.37,.73),x,y]))
  const fallback=['#2E5E63','#B63A24','#405B91','#D59536']
  function second(pool:string[]) {
    return pool.map(hex=>({hex,c:lab(hex)})).filter(({c})=>oklabDistance(c,p)>=.14 && separation(c)>.12)
      .sort((x,y)=>separation(y.c)-separation(x.c))[0]?.hex
  }
  const secondary=second(options) ?? second(fallback)!
  const s=lab(secondary)
  const accent=[...colors.filter(c=>chroma(c)>.05).sort((x,y)=>y[0]-x[0])
    .map(([l,x,y])=>printHex([clamp(l,.72,.84),x,y])), '#D59536','#F0CA66','#EF8368','#74C7BA','#AEA5EC']
    .find(hex=>oklabDistance(lab(hex),p)>.14 && oklabDistance(lab(hex),s)>.14) ?? '#F6DC9A'
  const dark=colors.reduce((x,y)=>x[0]<y[0]?x:y)
  const deep=printHex([.225,clamp(dark[1],-.014,.014),clamp(dark[2],-.014,.014)])
  return { primary,secondary,accent,deep,paper:PAPER_PRESETS['warm-cotton'].hex }
}

export function analyzeImagePixels(rgba:Uint8ClampedArray,width:number,height:number): ImageAnalysisResult {
  if (!(rgba instanceof Uint8ClampedArray) || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)
    || width<1 || height<1 || rgba.length<width*height*4)
    throw new Error('[ANALYZER_INVALID_INPUT] Expected positive dimensions and complete RGBA pixels')
  const scale=Math.max(1,width/140,height/140)
  const w=Math.max(1,Math.round(width/scale)), h=Math.max(1,Math.round(height/scale))
  const pixels:Triple[]=[], band=Math.max(1,Math.round(.22*h))*w
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const i=4*(Math.floor((y+.5)*height/h)*width+Math.floor((x+.5)*width/w))
    const alpha=rgba[i+3]/255
    pixels.push(rgbToOklab(rgba[i]*alpha+243*(1-alpha),rgba[i+1]*alpha+231*(1-alpha),rgba[i+2]*alpha+209*(1-alpha)))
  }
  const palette=inks(clusters(pixels))
  const angles=new Float64Array(36)
  const names=['bottom-left','bottom-right','top-left','top-right','bottom-center'] as const
  const density=names.map(()=>0), counts=names.map(()=>0)
  const edges=new Float64Array(pixels.length)
  let sum=0, sx=0, sy=0, highest=-1, anchor=0
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const i=y*w+x, left=x?i-1:i, right=x<w-1?i+1:i
    const up=y?-w:0, down=y<h-1?w:0
    const tl=pixels[left+up][0], tr=pixels[right+up][0], bl=pixels[left+down][0], br=pixels[right+down][0]
    const gx=tr-tl+br-bl+2*(pixels[right][0]-pixels[left][0])
    const gy=bl-tl+br-tr+2*(pixels[i+down][0]-pixels[i+up][0])
    const edge=edges[i]=Math.sqrt(gx*gx+gy*gy)/4
    const u=(x+.5)/w, v=(y+.5)/h
    angles[Math.round((Math.atan2(gy,gx)*180/Math.PI+270)/5)%36]+=edge
    const c=chroma(pixels[i]), weight=edge*(1+3*c)
    sx+=weight*u
    sy+=weight*v
    sum+=weight
    const score=(edge+.025)*(.04+c)*(1-Math.abs(u-.5)*.4-Math.abs(v-.5)*.6)
    if (score>highest) { highest=score; anchor=i }
    const corner=(v<.5?2:0)+(u<.5?0:1)
    density[corner]+=edge
    counts[corner]++
    if (v>.78 && u>.2 && u<.8) { density[4]+=edge; counts[4]++ }
  }
  const means=density.map((n,i)=>counts[i]?n/counts[i]:Infinity)
  const quietCorner=names[means.indexOf(Math.min(...means))]
  const focalPoint=sum ? {x:sx/sum,y:sy/sum} : {x:.5,y:.5}
  const dominantAngleDeg=angles.indexOf(Math.max(...angles))*5
  // Estimate the modal background in the top band independently of the scene palette.
  const sky=clusters(pixels.slice(0,band)).map(c=>{
    let hits=0, bright=0
    for (let i=0;i<band;i++) if (squared(c,pixels[i])<.009 && edges[i]<.13) {
      hits++
      if (pixels[i][0]>.49) bright++
    }
    return {c,hits,bright}
  }).sort((a,b)=>b.hits-a.hits)[0]
  const skyCoverage=sky.bright/band
  const angle=Math.min(dominantAngleDeg,180-dominantAngleDeg)
  const recommendedTopology:TopologyId = angle>15 && angle<75 ? 'diagonal-fan'
    : angle>=75 ? 'fenestration-step'
    : skyCoverage>.55 && focalPoint.y>.42 ? 'twin-orb-horizon'
    : focalPoint.y>.6 ? 'stepped-waterline'
    : Math.abs(focalPoint.x-.5)<.1 ? 'axial-medallion' : 'arch-disc'
  return {width,height,palette,dominantAngleDeg,focalPoint,quietCorner,skyBackdropHex:printHex(sky.c),
    skyCoverage,recommendedTopology,suggestedBoundaryTargetHex:printHex(pixels[anchor]),
    suggestedBoundaryAnchor:{x:(anchor%w+.5)/w,y:(Math.floor(anchor/w)+.5)/h}}
}

export function generateAutoPosterDocument(analysis: ImageAnalysisResult, options:{
  sourceName:string
  topologyId?:TopologyId
  titleText?:string
  paperPreset?:PaperTextureConfig['paperPreset']
}):PosterDocument {
  const topologyId = options.topologyId ?? analysis.recommendedTopology
  const paperPreset = options.paperPreset ?? 'warm-cotton'
  const palette = { ...analysis.palette }
  if (options.paperPreset) palette.paper = PAPER_PRESETS[paperPreset].hex
  const doc: PosterDocument = {
    schemaVersion: SCHEMA_VERSION, id: 'auto-' + options.sourceName, sourceName: options.sourceName,
    topologyId, palette, shapes: [], boundaryZones: [], lines: [],
    crop: { scale: 1, offsetX: 0, offsetY: 0, marginTop: .025, marginRight: .03, marginLeft: .03, marginBottom: .1 },
    paper: { paperPreset, fiberStrength: .42, inkGrain: .28, photoFilmTone: .25, edgeCrispness: .85 },
    title: {
      enabled: true, text: options.titleText ?? 'FIELD STUDY', uppercase: true, fontFamily: 'Space Grotesk',
      fontWeight: 700, fontSizeNorm: .054, trackingEm: .08, lineHeight: 1.05, align: 'left',
      anchorPreset: 'bottom-left', x: .05, y: .962, colorRole: 'deep', ruleStyle: 'none', ruleInkRole: 'primary'
    }
  }
  return applyTopologyToDocument(doc, topologyId, analysis)
}
