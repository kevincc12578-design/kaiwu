import {chromium} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {buildPreview,paths} from './build-layered-preview-html.mjs';

// These exact functions run both in Vitest and inside Chrome.
export function comparePixels(base,frame,rest,current){
  let changed=0,total=0;
  for(let i=0;i<rest.length;i++){
    if(rest[i]>4||current[i]>4)continue;
    total++;
    for(let j=i*4;j<i*4+3;j++)if(Math.abs(base[j]-frame[j])>1){changed++;break}
  }
  return {changed,total};
}
export function staticPass({changed,total}){return total>0 && changed===0}
export function hasHole(mask,w,h){
  // Flood exterior transparent pixels. A remaining transparent island is a hole.
  const seen=new Uint8Array(mask.length),queue=new Uint32Array(mask.length);
  let tail=0;
  function push(i){if(!seen[i]&&mask[i]<=8){seen[i]=1;queue[tail++]=i}}
  for(let x=0;x<w;x++){push(x);push((h-1)*w+x)}
  for(let y=0;y<h;y++){push(y*w);push(y*w+w-1)}
  for(let k=0;k<tail;k++){
    const i=queue[k];
    if(i%w)push(i-1);
    if(i%w<w-1)push(i+1);
    if(i>=w)push(i-w);
    if(i+w<mask.length)push(i+w);
  }
  return mask.some((a,i)=>a<=8&&!seen[i]);
}

async function setup(){
  const {stage:s,project:p,runtime,stop,warn}=window.inspector;
  stop();
  const {width:w,height:h,layers}=p;
  const view=document.getElementById('view');
  const gl=view.getContext('webgl2');
  const renderer=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL);
  if(!/RX\s*6800\s*XT/i.test(renderer))throw Error('Expected RX 6800 XT, got '+renderer);
  const legacy='legacy-single-uv-compare';
  const role=r=>{
    const layer=layers.find(l=>l.role===r);
    if(!layer)throw Error('Missing role '+r);
    return layer;
  };
  const bg=role('background_clean'),head=role('subject_body');
  function render(ids=[],angles={},time=0,mode='layered',hidden=[]){
    s.setIsolationOptions({soloDrivenLayerIds:ids,overrideAnglesDeg:angles,renderMode:mode,hiddenLayerIds:hidden});
    s.render(time);
  }
  const groups=['pendant','hair'].map((kind,row)=>{
    const parts=['left','right'].map(side=>{
      const l=role(kind+'_'+side);
      const roi=p.isolationRois.find(r=>r.id===(row?'hair_hole_':'cheek_')+side);
      if(!roi?.samplePointsPx.length||roi.targetLayerId!==l.id||roi.kind!==(row?'hair_hole_bg':'cheek_static'))
        throw Error('Missing/invalid ROI '+l.id);
      return {l,roi,layered:{total:0,changed:0},legacy:{total:0,changed:0},moving:0,emptyFrames:0};
    });
    return {parts,ids:parts.map(v=>v.l.id)};
  });
  function mad(a,b){
    let sum=0;
    for(let i=0;i<a.length;i++)if(i%4!==3)sum+=Math.abs(a[i]-b[i]);
    return sum/(a.length*.75);
  }
  render([],{},0,legacy);
  const source=s.readPixels(),refs=p.isolationRois.map(r=>s.readPixels(r.rectPx));
  render();
  function inspectAlpha(l,alpha){
    const [x,y,bw,bh]=l.bboxPx;
    const hair=l.motion.kind==='ribbon_chain';
    const hole=hair?window.hasHole(alpha,w,h):null;
    let solid=hair;
    for(let j=y;solid&&j<y+bh;j++){
      for(let i=x;i<x+bw;i++)if(alpha[j*w+i]<=8){solid=false;break}
    }
    const sideHair=l.role==='hair_left'||l.role==='hair_right';
    const pass=!l.holeAudit.filledHoleRisk&&!solid&&(!l.holeAudit.interiorHoleCount||hole===true)&&
      (!sideHair||(l.holeAudit.evaluated&&l.holeAudit.interiorHoleCount>0&&l.holeAudit.interiorHolePixels>0&&hole));
    return {hole,solid,pass};
  }
  const L0={fullMad:mad(source,s.readPixels()),roiMad:Object.fromEntries(p.isolationRois.map((r,i)=>
    [r.id,mad(refs[i],s.readPixels(r.rectPx))])),layers:[],visualReview:'PENDING'};
  for(const l of layers){
    const alpha=s.renderAlphaMaskForLayer(l.id);
    let x=w,y=h,u=-1,v=-1;
    for(let i=0;i<alpha.length;i++)if(alpha[i]){
      x=Math.min(x,i%w);u=Math.max(u,i%w);y=Math.min(y,Math.floor(i/w));v=Math.max(v,Math.floor(i/w));
    }
    const residual=l.registrationResidualPx;
    const audit=inspectAlpha(l,alpha);
    L0.layers.push({id:l.id,residual,warning:residual>2.5,bbox:[x,y,u-x+1,v-y+1],...audit,
      pass:residual<=1.5&&u>=0&&audit.pass});
  }
  L0.pass=L0.layers.every(l=>l.pass);
  const soloMask=(ids,rect)=>{
    const a=s.renderAlphaMaskForLayer(ids[0],rect),b=s.renderAlphaMaskForLayer(ids[1],rect);
    for(let i=0;i<a.length;i++)a[i]=Math.max(a[i],b[i]);
    return a;
  };
  for(const {parts,ids} of groups)for(const part of parts){
    const r=part.roi.rectPx;
    part.base=s.readPixels(r);
    part.mask=soloMask(ids,r);
    const body=s.renderAlphaMaskForLayer(head.id,r),sky=s.renderAlphaMaskForLayer(bg.id,r);
    if(!part.roi.samplePointsPx.every(([x,y])=>{
      const i=(y-r[1])*r[2]+x-r[0];
      return part.mask[i]===0&&(part.roi.kind==='cheek_static'?body[i]===255:body[i]===0&&sky[i]===255);
    }))throw Error('Impure ROI samples '+part.roi.id);
    render([],{},0,legacy);
    part.old=s.readPixels(r);
    render();
    part.rest=s.renderAlphaMaskForLayer(part.l.id,part.l.bboxPx);
  }
  function scan(row,time,angle){
    const {parts,ids}=groups[row];
    const angles=angle===undefined?{}:Object.fromEntries(ids.map(id=>[id,angle]));
    render(ids,angles,time);
    const data=parts.map(part=>{
      const r=part.roi.rectPx;
      const mask=soloMask(ids,r);
      const frame=s.readPixels(r);
      if(s.renderAlphaMaskForLayer(part.l.id,part.l.bboxPx).some((v,i)=>v!==part.rest[i]))part.moving++;
      return {mask,frame};
    });
    render(ids,angles,time,legacy);
    parts.forEach((part,i)=>{
      const {mask,frame}=data[i];
      for(const key of ['layered','legacy']){
        const old=key==='legacy';
        const result=window.comparePixels(old?part.old:part.base,old?s.readPixels(part.roi.rectPx):frame,part.mask,mask);
        if(!result.total)part.emptyFrames++;
        part[key].changed+=result.changed;
        part[key].total+=result.total;
        if(old&&result.total&&!window.staticPass(result))part.rejectedAt??=angle??time;
      }
    });
  }
  const onlyBg=layers.filter(l=>l!==bg).map(l=>l.id);
  render([],{},0,'layered',onlyBg);
  const bgBase=new Uint32Array(s.readPixels().buffer);
  const background={changed:0,total:w*h,frames:0};
  const changed=new Uint8Array(w*h);
  async function negatives(){
    const child=groups[0].parts[0].l;
    const prev=child.backingAudit;
    child.backingAudit={...prev,status:'NEEDS_INPAINT',maxAllowedSwingScale:1};
    warn();
    const opts={soloDrivenLayerIds:[child.id],overrideAnglesDeg:{[child.id]:30}};
    const swing=runtime.evaluateLayerMotion(p,child,0,opts).swing;
    render(opts.soloDrivenLayerIds,opts.overrideAnglesDeg);
    const limited=s.renderAlphaMaskForLayer(child.id);
    const hud=document.getElementById('warning');
    const visible=hud.getClientRects().length>0&&hud.textContent.includes('待补绘 · 摆幅已限 <= 25%');
    child.backingAudit={...prev,status:'VERIFIED_CLEAN',maxAllowedSwingScale:1};warn();
    render(opts.soloDrivenLayerIds,{[child.id]:7.5});
    const same=s.renderAlphaMaskForLayer(child.id).every((v,i)=>v===limited[i]);
    render();
    const moved=s.renderAlphaMaskForLayer(child.id).some((v,i)=>v!==limited[i]);
    child.backingAudit=prev;warn();
    function rejects(id,anchor){
      const copy={...p,layers:layers.map(l=>l.id===id?{...l,anchor}:l)};
      try{runtime.assertLayeredWallpaperProject(copy);return false}catch{return true}
    }
    let corrupt=false;
    const bad={...p,assets:{...p.assets,[bg.assetKey??bg.imagePath]:'data:image/png;base64,AAAA'}};
    try{(await runtime.mountLayeredWallpaperStage(document.createElement('canvas'),bad)).dispose()}
    catch(e){corrupt=String(e).includes('PNG decode failed')}
    const hair=groups[1].parts[0].l;
    render();
    const solid=s.renderAlphaMaskForLayer(hair.id);
    const [x,y,bw,bh]=hair.bboxPx;
    for(let j=y;j<y+bh;j++)solid.fill(255,j*w+x,j*w+x+bw);
    return {clamp:swing===7.5&&same&&visible&&moved,corrupt,
      cycle:rejects(head.id,{...head.anchor,parentLayerId:child.id}),
      bounds:rejects(child.id,{...child.anchor,pivotPx:[w,h]}),
      solid:!inspectAlpha(hair,solid).pass};
  }
  const L3=await negatives();
  const board=document.createElement('canvas');
  board.width=1280;board.height=720;
  const ctx=board.getContext('2d',{alpha:false});
  function movie(i){
    ctx.fillStyle='#101824';ctx.fillRect(0,0,1280,720);
    for(const [row,{ids,parts}] of groups.entries()){
      const [x,y,rw,rh]=parts[0].roi.rectPx;
      const [bx,by,bw,bh]=parts[0].l.bboxPx;
      // On a large original the center of a loop is all sky. Keep the
      // outer rim and the revealed background in the same 3x crop.
      const cx=row?x+Math.min(rw/2,60):(x+rw/2+bx+bw/2)/2;
      const cy=row?y+rh/2:(y+rh/2+by+bh/2)/2;
      for(let col=0;col<2;col++){
        render(ids,{},i/60,col?'layered':legacy);
        const left=col*640,top=row*360;
        ctx.drawImage(view,Math.max(0,Math.min(w-210,cx-105)),Math.max(0,Math.min(h-102,cy-51)),210,102,left+5,top+48,630,306);
        ctx.fillStyle=col?'#87f1dc':'#ffb49d';ctx.font='bold 21px "Microsoft YaHei",sans-serif';
        const offline=p.provenance.mode==='stub-offline';
        ctx.fillText((offline?'离线合成 · ':'')+(col?(offline?'分层补底':'Banana 3 分层补底'):'旧版单图 UV 扭曲'),left+16,top+32);
        ctx.fillStyle='#e7efff';ctx.font='18px "Microsoft YaHei",sans-serif';
        ctx.fillText(row?'发环透明孔洞与背景  ×3':'耳坠与脸颊  ×3',left+398,top+31);
      }
    }
    return board.toDataURL('image/png').split(',')[1];
  }
  function summary(row){
    const rois=groups[row].parts.map(({l,roi,layered,legacy,moving,emptyFrames,rejectedAt})=>({
      id:roi.id,layered,legacy,moving,emptyFrames,rejectedAt,
      pass:window.staticPass(layered)&&!emptyFrames&&moving>0&&legacy.changed>0&&
        (!row||(L0.layers.find(v=>v.id===l.id).hole&&l.holeAudit.interiorHoleCount>0&&
          !p.provenance.warnings.some(w=>w.startsWith(roi.id+': no clear hole'))))
    }));
    return {frames:row?360:61,rois,pass:rois.every(r=>r.pass)};
  }
  return {
    ears(){for(let a=-30;a<=30;a++)scan(0,0,a)},
    frame(i){
      scan(1,i/60);
      render(groups[1].ids,{},i/60,'layered',onlyBg);
      const now=new Uint32Array(s.readPixels().buffer);
      for(let j=0;j<now.length;j++)if(now[j]!==bgBase[j]&&!changed[j]){
        changed[j]=1;background.changed++;
      }
      background.frames++;
      return movie(i);
    },
    report(){
      const L1=summary(0),L2=summary(1);
      L2.background=background;
      L2.pass&&=background.changed===0&&background.frames===360;
      L3.singleUV=[L1,L2].every(g=>g.rois.every(r=>r.rejectedAt!==undefined));
      L3.pass=Object.values(L3).every(Boolean);
      return {renderer,provenance:p.provenance,L0,L1,L2,L3};
    }
  };
}

function verifyMovie(file){
  const stream=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-select_streams','v:0',
    '-show_streams','-of','json',file])).streams[0];
  const hashes=execFileSync('ffmpeg',['-v','error','-i',file,'-vf',
    'select=eq(n\\,0)+eq(n\\,17)+eq(n\\,83)+eq(n\\,211)','-fps_mode','passthrough','-f','framehash','-'],
    {encoding:'utf8'}).split(/\r?\n/).filter(l=>/^0,/.test(l)).map(l=>l.split(',').pop().trim());
  return {stream,hashes,pass:stream.codec_name==='h264'&&stream.pix_fmt==='yuv420p'&&
    stream.width===1280&&stream.height===720&&stream.avg_frame_rate==='60/1'&&stream.r_frame_rate==='60/1'&&
    +stream.nb_read_frames===360&&+stream.duration===6&&hashes.length===4&&new Set(hashes).size===4};
}

export async function verify({input,output,dir}){
  mkdirSync(dir,{recursive:true});
  const report={pass:false,externalRequests:0,consoleErrors:0,pageErrors:0,errors:[]};
  let browser,encoder;
  try{
    buildPreview(input,output);
    browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-gpu']});
    const page=await browser.newPage({offline:true,viewport:{width:1280,height:900}});
    page.on('console',m=>{if(m.type()==='error'){report.consoleErrors++;report.errors.push(m.text())}});
    page.on('pageerror',e=>{report.pageErrors++;report.errors.push(String(e))});
    page.on('request',r=>{if(!/^(file|data):/.test(r.url()))report.externalRequests++});
    await page.route(/^https?:/,r=>r.abort());
    await page.goto(pathToFileURL(output).href);
    if(!await page.evaluate(()=>window.ready))throw Error(await page.locator('#error').innerText());
    await page.keyboard.press('d');
    await page.locator('#panel').waitFor({state:'visible'});
    const ci=await page.evaluateHandle('(()=>{Object.assign(window,{'+
      [comparePixels,staticPass,hasHole].map(fn=>fn.name+':'+fn.toString()).join(',')+'});return ('+setup.toString()+')()})()');
    await ci.evaluate(c=>c.ears());
    const file=join(dir,'p7a_isolation_compare_60fps.mp4');
    encoder=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','60','-c:v','png','-i','pipe:0',
      '-an','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',file],
      {stdio:['pipe','ignore','inherit'],windowsHide:true});
    let failure;
    encoder.stdin.on('error',e=>{failure=e});
    const done=once(encoder,'close').catch(e=>{failure=e});
    for(let i=0;i<360;i++){
      const bytes=Buffer.from(await ci.evaluate((c,n)=>c.frame(n),i),'base64');
      if(i===17)writeFileSync(join(dir,'p7a_isolation_3x_compare.png'),bytes);
      if(failure||encoder.stdin.destroyed)throw failure??Error('encoder closed');
      if(!encoder.stdin.write(bytes))await once(encoder.stdin,'drain');
    }
    encoder.stdin.end();
    Object.assign(report,await ci.evaluate(c=>c.report()));
    if((await done)?.[0]!==0)throw failure??Error('ffmpeg failed');
    report.video=verifyMovie(file);
    report.pass=['L0','L1','L2','L3','video'].every(k=>report[k].pass)&&
      !report.externalRequests&&!report.consoleErrors&&!report.pageErrors;
  }catch(e){report.errors.push(String(e.stack??e))}
  finally{
    if(encoder?.exitCode===null)encoder.kill();
    await browser?.close();
    writeFileSync(join(dir,'p7a-isolation-report.json'),JSON.stringify(report,null,2));
  }
  return report;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const report=await verify(paths());
  console.log(JSON.stringify(report,null,2));
  if(!report.pass)process.exitCode=1;
}
