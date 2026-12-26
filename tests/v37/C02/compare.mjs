// I10 local probe. Compare the same clipped Chinese labels at a fixed viewport and DPR.
import { chromium } from 'playwright-core';
import { mkdtempSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
const out=mkdtempSync(join(process.env.ORCA_CHAT_SCRATCH_DIR,'C02-compare-'));
process.env.TEMP=process.env.TMP=out;
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try {
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  const result=await page.evaluate(async()=>{
    const font='16px "Microsoft YaHei"';
    await document.fonts.load(font,'开物');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('width','1280');
    svg.setAttribute('height','720');
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext('2d');
    ctx.font=font;
    const labels=Array.from({length:200},(_,i)=>[i%16*80,Math.floor(i/16)*50,'开物图层'+i]);
    svg.innerHTML='<defs><clipPath id="clip"><rect width="60" height="32"/></clipPath></defs>'+
      labels.map(([x,y,t])=>`<g transform="translate(${x} ${y})" clip-path="url(#clip)"><text y="22" style='font:${font}'>${t}</text></g>`).join('');
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    async function probe(el,paint) {
      document.body.replaceChildren(el);
      document.body.style.margin='0';
      const times=[];
      let prev=await frame();
      for(let i=0;i<130;i++){
        paint(i%40);
        const now=await frame();
        if(i>=10) times.push(+(now-prev).toFixed(2));
        prev=now;
      }
      return {times,p95:[...times].sort((a,b)=>a-b)[113]};
    }
    const svgRun=await probe(svg,x=>svg.children[1].setAttribute('transform',`translate(${x} 0)`));
    const canvasRun=await probe(canvas,offset=>{
      ctx.clearRect(0,0,1280,720);
      labels.forEach(([x,y,t],i)=>{
        ctx.save();ctx.translate(i?x:offset,y);ctx.beginPath();ctx.rect(0,0,60,32);
        ctx.clip();ctx.fillText(t,0,22);ctx.restore();
      });
    });
    return {font,svgRun,canvasRun};
  });
  writeFileSync(join(out,'compare.json'),JSON.stringify(result));
  console.log(out,result.svgRun.p95,result.canvasRun.p95);
} finally {await browser.close()}
