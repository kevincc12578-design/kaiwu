import {
  validatePosterDocument,
  type AiGenerationSettings,
  type BridgeStatusResponse,
  type BuiltinSampleId,
  type GeneratedSvgPayload,
  type PosterDocument,
} from './types.js'
import { analyzeImagePixels, generateAutoPosterDocument } from './analyzer.js'
import { BUILTIN_SAMPLES, createBuiltinSampleDocument } from './presets.js'
import { exportPosterPngDataUrl } from './renderer.js'
import { createStudio } from './ui.js'

declare global {
  interface Window {
    __KAIWU_BUILTIN_ASSETS__: Record<string,string>
    readonly __KAIWU_SWISS_STUDIO__: {
      getDocument():PosterDocument
      getStatus():{code:string|undefined,message:string|null}
      exportPngDataUrl(w:number,h:number):string
      getSvgState():{
        active:boolean
        svgText:string
        textNodes:Array<{index:number,text:string}>
        strippedCount:number
        warningCode:'SVG_XSS_STRIPPED'|null
      }
      exportSvgPngDataUrl(w?:number,h?:number):Promise<string>
    }
  }
}
const errorText=(err:unknown)=>err instanceof Error?err.message:String(err)
const ready=Promise.all(['Space Grotesk','Inter','JetBrains Mono'].map(async name=>{
  if(!(await document.fonts.load(`16px "${name}"`)).length) throw Error('离线字体缺失 '+name)
}))
const samples=new Map<string,HTMLImageElement>()
let revision=0
async function decode(url:string) {
  const image=new Image()
  image.src=url
  await image.decode()
  if(!image.naturalWidth) throw Error('图像尺寸无效')
  return image
}
async function builtin(id:string) {
  if(!samples.has(id)) {
    if(!Object.hasOwn(window.__KAIWU_BUILTIN_ASSETS__,id)) throw Error('样片不存在')
    samples.set(id,await decode(window.__KAIWU_BUILTIN_ASSETS__[id]!))
  }
  return samples.get(id)!
}
function analyze(image:HTMLImageElement) {
  const c=document.createElement('canvas')
  const ratio=Math.min(1,160/Math.max(image.width,image.height))
  c.width=Math.max(1,Math.round(image.width*ratio))
  c.height=Math.max(1,Math.round(image.height*ratio))
  const ctx=c.getContext('2d')!
  ctx.drawImage(image,0,0,c.width,c.height)
  return analyzeImagePixels(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height)
}
function pair(id:BuiltinSampleId){
  const sample=BUILTIN_SAMPLES.find(s=>s.id===id)!
  return Promise.all([builtin(id),builtin(sample.aiAssetKey)])
}
function readData(file:File){
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result))
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
}
async function load(source:File|BuiltinSampleId) {
  if(busy)return
  const ticket=++revision
  try {
    await ready
    if(typeof source!=='string'&&!/^image\/(png|jpeg|webp)$/i.test(source.type)) throw Error('请选择 PNG、JPEG 或 WebP')
    const [image,poster]=typeof source==='string'?await pair(source):[await decode(await readData(source))]
    if(ticket!==revision||busy) return
    const stats=analyze(image)
    const doc=typeof source==='string'?createBuiltinSampleDocument(source):
      generateAutoPosterDocument(structuredClone(stats),{sourceName:source.name})
    doc.studioMode=studio.getDocument()?.studioMode??'ai-studio'
    studio.setDocument(doc,image,stats,poster?[poster]:[])
    if(!poster&&doc.studioMode==='ai-studio'){
      studio.status('已提取 5 色 · 点击「✦ 用当前照片 AI 生成现代主义海报」立即重绘，或切换离线瑞士版画预览')
    }
  } catch(err) {
    if(ticket===revision) studio.status('无法读取照片，请检查图片格式或文件是否损坏。'+errorText(err),'IMG_DECODE_FAILED')
  }
}
async function recipe(file:File) {
  if(busy)return
  const ticket=++revision
  try {
    const doc:PosterDocument=JSON.parse(await file.text())
    if(ticket!==revision) return
    const result=validatePosterDocument(doc)
    if(!result.ok) {
      const issue=result.errors[0]!
      throw Error(`${issue.path} · ${issue.message}`)
    }
    const [image,poster]=doc.sampleId?await pair(doc.sampleId):[studio.getImage()]
    if(ticket!==revision||busy) return
    if(!image) throw Error('请先载入原图')
    const changed=!doc.sampleId && studio.getDocument().sourceName!==doc.sourceName
    if(changed) doc.sourceName=studio.getDocument().sourceName
    const sameSource=image===studio.getImage()
    studio.setDocument(doc,image,analyze(image),sameSource?studio.getVersions():poster?[poster]:[])
    studio.status(changed?'配方未含照片，已应用于当前底图':result.advisories[0]?.message??'已导入配方')
  } catch(err) {
    if(ticket===revision) studio.status('配方无效 $ · '+errorText(err),'DOC_SCHEMA_INVALID')
  }
}
function download(url:string,name:string) {
  const a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
}
function exportPngDataUrl(width=2000,height=3000) {
  try {
    const doc=studio.getDocument()
    if(doc.aiPolish)doc.aiPolish.aspectId=width===1800?'3:4':'2:3'
    const url=exportPosterPngDataUrl(studio.getImage(),doc,width,height,studio.artwork())
    if(!url.startsWith('data:image/png;base64,iVBORw0KGgo')) throw Error('PNG 编码失败')
    studio.status(`已生成 ${width} × ${height} PNG`)
    return url
  } catch(err) {
    studio.status(errorText(err),'EXPORT_PNG_FAILED')
    throw err
  }
}
function utf8ToBase64(text:string):string {
  const bytes=new TextEncoder().encode(text)
  let binary=''
  const chunk=0x8000
  for(let i=0;i<bytes.length;i+=chunk){
    binary+=String.fromCharCode(...bytes.subarray(i,i+chunk))
  }
  return btoa(binary)
}
async function rasterizeSvgToPngDataUrl(svgText:string,width=2000,height=3000):Promise<string> {
  if(!svgText.trim()) throw Error('当前没有可导出的分层 SVG')
  const svgDataUrl='data:image/svg+xml;base64,'+utf8ToBase64(svgText)
  const img=await decode(svgDataUrl)
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')!
  const doc=studio.getDocument()
  ctx.fillStyle=doc?.palette?.paper||'#F7F1E5'
  ctx.fillRect(0,0,width,height)
  const srcW=img.naturalWidth||width
  const srcH=img.naturalHeight||height
  const scale=Math.min(width/srcW,height/srcH)
  const drawW=srcW*scale
  const drawH=srcH*scale
  ctx.drawImage(img,(width-drawW)/2,(height-drawH)/2,drawW,drawH)
  const url=canvas.toDataURL('image/png')
  if(!url.startsWith('data:image/png;base64,iVBORw0KGgo')) throw Error('SVG 光栅化 PNG 编码失败')
  return url
}
async function exportSvgPngDataUrl(width=2000,height=3000):Promise<string> {
  try {
    const svgText=studio.getSvgState().svgText
    const url=await rasterizeSvgToPngDataUrl(svgText,width,height)
    studio.status(`已从分层 SVG 光栅化生成 ${width} × ${height} PNG`)
    return url
  } catch(err) {
    studio.status(errorText(err),'EXPORT_PNG_FAILED')
    throw err
  }
}

const fromFile=location.protocol==='file:'
const base=fromFile?'http://127.0.0.1:4388':''
const offline='双击「启动-现代主义海报工坊(含AI重绘).cmd」后点击状态徽章重连，或复制 AI 提示词。'
let state:'online'|'offline'|'auth-expired'='offline'
let guidance=offline
let busy=false, cancelRequested=false, probeId=0
function unavailable(){
  studio.status(guidance,state==='auth-expired'?'GFLOW_AUTH_EXPIRED':'AI_BRIDGE_OFFLINE')
}
function disconnected(code?:string|null,message?:string|null,remedy?:string|null){
  state=code==='GFLOW_AUTH_EXPIRED'?'auth-expired':'offline'
  guidance=state==='auth-expired'?[message,remedy||'在终端运行 gflow auth login --profile <name> 后重连'].join(' '):
    code?[code,message,remedy,offline].filter(Boolean).join(' · '):offline
  studio.bridge(state)
}
async function probe(manual=false){
  const id=++probeId
  if(manual&&state!=='online') unavailable()
  try {
    const r=await fetch(base+'/api/gflow/status',{cache:'no-store',signal:AbortSignal.timeout(fromFile?1200:15000)})
    const info:BridgeStatusResponse=await r.json()
    if(id!==probeId)return
    if(info.ok&&info.available&&info.authenticated){
      state='online'
      studio.bridge(state,info)
      if(manual)studio.status('本机 gflow 已连接')
      return
    }
    disconnected(info.errorCode|| (info.available&&!info.authenticated?'GFLOW_AUTH_EXPIRED':null),info.message,info.remediation)
  } catch {
    if(id!==probeId)return
    disconnected()
  }
  if(manual)unavailable()
}
interface Job {
  ok:boolean
  jobId:string
  kind?:'i2i'|'svg'
  state:'running'|'succeeded'|'failed'|'cancelled'
  stage:string
  images?:{dataUrl:string}[]
  svg?:GeneratedSvgPayload|null
  warningCode?:'SVG_XSS_STRIPPED'|null
  errorCode?:string|null
  message?:string|null
  remediation?:string|null
}
async function request(path:string,payload?:object):Promise<Job>{
  const res=await fetch(base+'/api/gflow/'+path,{
    cache:'no-store',signal:AbortSignal.timeout(20000),
    ...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})
  })
  return res.json()
}
function jobError(job:Job){
  const code=job.errorCode||'GFLOW_EXEC_FAILED'
  if(code==='GFLOW_AUTH_EXPIRED'){
    disconnected(code,job.message,job.remediation)
    unavailable()
  }else studio.status([job.message||'生成失败',job.remediation].filter(Boolean).join(' · '),code)
}
async function generate(settings:AiGenerationSettings,prompt:string){
  if(busy)return
  if(state!=='online')return unavailable()
  busy=true
  cancelRequested=false
  ++revision
  const start=Date.now()
  let stage='提交照片'
  const tick=()=>studio.progress((cancelRequested?'正在取消':stage)+' · '+Math.floor((Date.now()-start)/1000)+' s','i2i')
  const timer=setInterval(tick,500)
  tick()
  try{
    const {model,aspect,thinkingLevel,count,projectId}=settings
    const job=await request('generate',{
      imageDataUrl:studio.getImage().src,prompt,model,aspect,thinkingLevel,count,projectId
    })
    if(!job.ok||!job.jobId)return jobError(job)
    const id=encodeURIComponent(job.jobId)
    stage='正在重绘'
    while(true){
      const result=cancelRequested?await request('cancel/'+id,{}):await request('job/'+id)
      if(!result.ok||result.state==='failed')return jobError(result)
      if(result.state==='cancelled')return studio.status('已取消生成')
      if(result.state==='succeeded'){
        try{
          if(!result.images?.length)throw Error('未收到候选图')
          const images=await Promise.all(result.images.map(({dataUrl})=>{
            if(!/^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl))throw Error('候选格式无效')
            return decode(dataUrl)
          }))
          studio.addCandidates(images)
          studio.status('重绘完成 · '+images.length+' 张候选')
        }catch(err){studio.status(errorText(err),'GFLOW_EXEC_FAILED')}
        return
      }
      stage=result.stage||stage
      if(!cancelRequested)await new Promise(done=>setTimeout(done,600))
    }
  }catch{
    disconnected()
    unavailable()
  }finally{
    clearInterval(timer)
    busy=false
    studio.progress()
  }
}
async function generateSvg(settings:AiGenerationSettings,prompt:string){
  if(busy)return
  if(state!=='online')return unavailable()
  busy=true
  cancelRequested=false
  ++revision
  const start=Date.now()
  let stage='生成分层 SVG'
  const tick=()=>studio.progress((cancelRequested?'正在取消':stage)+' · '+Math.floor((Date.now()-start)/1000)+' s','svg')
  const timer=setInterval(tick,500)
  tick()
  try{
    const {aspect,projectId}=settings
    const job=await request('generate-svg',{
      imageDataUrl:studio.getImage().src,prompt,aspect,projectId
    })
    if(!job.ok||!job.jobId)return jobError(job)
    const id=encodeURIComponent(job.jobId)
    while(true){
      const result=cancelRequested?await request('cancel/'+id,{}):await request('job/'+id)
      if(!result.ok||result.state==='failed')return jobError(result)
      if(result.state==='cancelled')return studio.status('已取消 SVG 生成')
      if(result.state==='succeeded'){
        try{
          if(!result.svg?.svgText)throw Error('未收到有效分层 SVG')
          studio.setSvgResult({
            ...result.svg,
            warningCode: result.warningCode ?? result.svg.warningCode ?? null,
          })
        }catch(err){studio.status(errorText(err),'GFLOW_BAD_SVG')}
        return
      }
      stage=result.stage||stage
      if(!cancelRequested)await new Promise(done=>setTimeout(done,600))
    }
  }catch{
    disconnected()
    unavailable()
  }finally{
    clearInterval(timer)
    busy=false
    studio.progress()
  }
}

const studio=createStudio({
  generate, generateSvg, cancel:()=>{cancelRequested=true},check:()=>void probe(true),
  sample:load, upload:load, recipe,
  png(width) {
    try { download(exportPngDataUrl(width,width===1800?2400:3000),`kaiwu-${width}.png`) }
    catch(err) { studio.status(errorText(err),'EXPORT_PNG_FAILED') }
  },
  exportSvg(svgText) {
    try {
      if(!svgText.trim()) throw Error('当前没有可导出的分层 SVG')
      const blob=new Blob([svgText],{type:'image/svg+xml;charset=utf-8'})
      const url=URL.createObjectURL(blob)
      download(url,'kaiwu-layered-poster.svg')
      setTimeout(()=>URL.revokeObjectURL(url),30000)
      studio.status('已导出洁净分层 SVG')
    } catch(err) {
      studio.status(errorText(err),'EXPORT_SVG_FAILED')
    }
  },
  exportSvgPng(svgText,width,height) {
    void rasterizeSvgToPngDataUrl(svgText,width,height)
      .then(url=>{
        download(url,`kaiwu-svg-${width}x${height}.png`)
        studio.status(`已从分层 SVG 导出 ${width} × ${height} PNG`)
      })
      .catch(err=>studio.status(errorText(err),'EXPORT_PNG_FAILED'))
  },
  save() {
    const blob=new Blob([JSON.stringify(studio.getDocument(),null,2)],{type:'application/json'})
    const url=URL.createObjectURL(blob)
    download(url,'kaiwu-recipe.json')
    setTimeout(()=>URL.revokeObjectURL(url),30000)
    studio.status('配方已导出 · 自选照片与生成图需另行保留')
  },
  async copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      studio.status('已复制 Cooper AI 提示词')
    } catch(err) {
      studio.status('复制失败，可展开高清导出与配方手动复制。'+errorText(err),'COPY_FAILED')
    }
  }
})
Object.defineProperty(window,'__KAIWU_SWISS_STUDIO__',{value:Object.freeze({
  getDocument:studio.getDocument,
  getStatus:studio.getStatus,
  exportPngDataUrl,
  getSvgState:studio.getSvgState,
  exportSvgPngDataUrl,
})})
void probe()
void load('bridge-maples')
