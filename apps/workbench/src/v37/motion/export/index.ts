import { canonicalJson, sha256Hex } from '@kaiwu/core-contracts';
import { openLipSync, type VoiceGrant } from '@kaiwu/live2d-runtime';
import { templateCopy } from '../../character/bundle/index.js';
import { pin, prepareFrames, type Source, type Channel } from '../outputs/frames.js';
import { coordinate } from '../sync.js';
import { frameUs } from '../clock.js';

type Cue = Parameters<typeof coordinate>[0]['cues'][number];
type Score = { startUs:number; endUs:number; cues:Cue[]; track: { sourceId:string; assetSha256:string } };
type Runtime = { identity:Source['input']['doc']['project']['identity'];
  score:Score; copy:string; replay:string; standby:string; manifestSha256:string };
const decode = (data:string) => Uint8Array.from(atob(data), c => c.charCodeAt(0));
const plain = (s:string) => s.trim().replace(/[\r\n]+/g,' ');

// The trusted host supplies both the live grant and the pin of the reopened L11
// runtime. A path, package credit, or test receipt cannot act as a grant.
export async function prepareMovie(source:Source, boardId:Channel, runtime:Runtime,
  trustedManifest:string, grant:VoiceGrant, mode:'motion'|'still'='motion') {
  const project = source.input.doc.project;
  if (project.unresolved.length || project.findings.some(f=>f.kind==='conflict')) throw Error('NEED_EVIDENCE');
  if (mode!=='motion' && mode!=='still') throw Error('INVALID_MODE');
  if (trustedManifest!==runtime.manifestSha256) throw Error('DENIED');
  const copy = templateCopy(source.input,boardId);
  if (canonicalJson(copy.identity)!==canonicalJson(runtime.identity) || copy.text!==runtime.copy)
    throw Error('STALE_BASE');
  const { startUs,endUs,cues,track } = runtime.score;
  const { projectId,revision } = copy.identity;
  const voice = await openLipSync({projectId,revision,sourceId:track.sourceId,
    assetSha256:track.assetSha256,spanUs:[startUs,endUs]},grant,decode(runtime.replay));
  const f = await prepareFrames(source,boardId);
  const { durationUs,fps } = f.timeline;
  if (durationUs!==endUs-startUs || fps.num/fps.den>120) throw Error('CLOCK_MISMATCH');
  const {width,height}=f.board;
  if (width%2 || height%2) throw Error('INVALID_SIZE');
  let previous=startUs;
  const bindings=cues.map((c,i)=>{
    if (!Number.isSafeInteger(c.startUs) || !Number.isSafeInteger(c.endUs) ||
        c.startUs<previous || c.endUs<=c.startUs || c.endUs>endUs || !plain(c.text) ||
        !c.findingId || cues.findIndex(x=>x.findingId===c.findingId)!==i) throw Error('INVALID_CUE');
    previous=c.endUs;
    return {markerId:c.findingId,findingId:c.findingId,label:c.text};
  });
  const mix=coordinate({voice,cues},{...f.timeline,clock:'audio', markers:cues.map(c=>({
    id:c.findingId,source:'audio',sourceRef:voice.sourceId,atUs:c.startUs-startUs
  }))},bindings);
  const frames=f.samples.map(([us],i)=>{
    if (frameUs(f.timeline,i)!==us) throw Error('INVALID_FRAME');
    const {findingId}=mix.sample(startUs+us,true);
    return {us,cue:findingId??null};
  });
  if (cues.some(c=>!frames.some(x=>x.cue===c.findingId))) throw Error('UNSAMPLED_CUE');

  // Separate caption area keeps the MX08 certified board and locked marks intact.
  const strip=2*Math.ceil(width/32);
  const actor=await createImageBitmap(new Blob([decode(runtime.standby)],{type:'image/png'}));
  const scale=Math.min(strip/actor.width,strip/actor.height);
  const captions=new Map(cues.map(c=>[c.findingId,plain(c.text)]));
  const font=source.font;
  for (const text of captions.values()) for (const ch of text)
    if (!font.glyph(ch.codePointAt(0)!).id) throw Error('MISSING_GLYPH');
  const meta={identity:f.identity,boardId,mode,sourceHash:f.sourceHash,fontHash:font.pin.sha256,
    timelineHash:sha256Hex(canonicalJson(f.timeline)),manifestSha256:trustedManifest,
    fps,durationUs,width,height,strip,markers:f.timeline.markers,frames};
  function check() {
    if (!voice.allowed()) throw Error('DENIED');
    if (pin(source).sourceHash!==meta.sourceHash) throw Error('STALE_BASE');
  }
  function png(index:number|null) {
    if (!voice.allowed()) throw Error('DENIED');
    if (index===null) return f.frame(null).toDataURL().split(',')[1]!;
    const point=frames[index];
    if (!point) throw Error('INVALID_FRAME');
    const canvas=document.createElement('canvas');
    canvas.width=width;
    canvas.height=height+strip;
    const g=canvas.getContext('2d');
    if (!g) throw Error('NO_CONTEXT');
    g.fillStyle='#102745';
    g.fillRect(0,0,width,height+strip);
    g.drawImage(f.frame(mode==='motion'?index:null),0,0);
    g.drawImage(actor,strip/3,height,actor.width*scale,actor.height*scale);
    if (point.cue) {
      const text=captions.get(point.cue)!;
      g.font=Math.floor(strip*.42)+'px '+font.family;
      if (g.measureText(text).width>width-3*strip) throw Error('CAPTION_OVERFLOW');
      g.textBaseline='middle';
      g.textAlign='center';
      g.fillStyle='#fff';
      g.fillText(text,width/2,height+strip/2);
    }
    return canvas.toDataURL().split(',')[1]!;
  }
  check();
  return {meta,png,check,close:()=>actor.close()};
}
