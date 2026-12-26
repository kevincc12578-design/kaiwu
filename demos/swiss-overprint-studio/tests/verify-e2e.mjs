import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { startStudioServer } from '../studio-server.mjs'
const require=createRequire(import.meta.url)
const shared=path.dirname(execFileSync('git',['rev-parse','--path-format=absolute','--git-common-dir'],{encoding:'utf8',cwd:fileURLToPath(new URL('.',import.meta.url))}).trim())
const {chromium}=require(require.resolve('playwright-core',{paths:[fileURLToPath(new URL('.',import.meta.url)),shared]}))

const index=new URL('../index.html',import.meta.url)
const root=fileURLToPath(new URL('../../../',import.meta.url))
const arg=process.argv.indexOf('--out-dir')
const out=path.resolve(arg<0?path.join(os.tmpdir(),'kw-swiss-v25-verify'):process.argv[arg+1])
function outside(dir) {
  const rel=path.relative(root,dir)
  assert(path.isAbsolute(rel)||rel.startsWith('..'+path.sep),'测试输出目录必须在仓库外')
}
outside(out)
mkdirSync(out,{recursive:true})
outside(realpathSync(out))
const file=name=>path.join(out,name)
const executablePath='C:/Program Files/Google/Chrome/Application/chrome.exe'
assert(existsSync(executablePath),'找不到本机 Chrome')
const requests=[],errors=[],pageErrors=[],calls=[]
const hashes=new Set(), palettes=[]
const temp=mkdtempSync(path.join(os.tmpdir(),'swiss-stub-'))
const gflowStub=path.join(temp,'stub.mjs')
let server,browser
try {
  const bridgeAssetsDir = fileURLToPath(new URL('../assets/', import.meta.url))
  writeFileSync(gflowStub,`
    import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
    import path from 'node:path'
    const args=process.argv.slice(2)
    const flag=k=>{const i=args.indexOf(k);return i>=0?args[i+1]:undefined}
    const ok=data=>console.log(JSON.stringify({status:'ok',...data}))
    const project='00000000-0000-4000-8000-000000000001'
    switch(args.slice(0,2).join(' ')){
      case 'credits user':ok({authenticated:true,profile:'studio-test',credits:23613});break
      case 'project list':ok({projects:[{project_id:project,title:'Studio test',image_count:0}],total:1});break
      case 'image i2i':{
        if(flag('--model')!=='nano3'||flag('--aspect')!=='2:3'||flag('--thinking-level')!=='high'||
           flag('--count')!=='2'||flag('--project')!==project||!args.includes('--out')) {
          throw Error('invalid i2i arguments: ' + args.join(' '))
        }
        const dir=flag('--out')
        mkdirSync(dir,{recursive:true})
        const images=['window-cat','ginkgo-eaves'].map(id=>{
          const target=path.join(dir,id+'.jpg')
          copyFileSync(path.join(${JSON.stringify(bridgeAssetsDir)},id+'-ai.jpg'),target)
          return {path:target}
        })
        ok({images})
        break
      }
      case 'image svg':{
        const prompt=args[2]||''
        const outDir=flag('--out-dir')
        const img=flag('--image')
        if(!img||!outDir||!args.includes('--embed')||flag('--aspect')!=='3:4') {
          throw Error('invalid svg arguments: ' + args.join(' '))
        }
        mkdirSync(outDir,{recursive:true})
        const photoB64=readFileSync(img).toString('base64')
        const mime=img.endsWith('.jpg')?'image/jpeg':'image/png'
        const xssMode=prompt.includes('INJECT_XSS_TEST')
        const xssChunk=xssMode
          ?'<script>window.__SVG_XSS_EXECUTED__=true</script><iframe src="https://evil.invalid"></iframe><foreignObject width="10" height="10"><div>xss</div></foreignObject>'
          :''
        const svg=[
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1500"'+(xssMode?' onload="window.__SVG_XSS_EXECUTED__=true"':'')+'>',
          xssChunk,
          '<g id="paper-base" data-label="暖白纸底">',
          '<rect width="1000" height="1500" fill="#F7F1E5"/>',
          '</g>',
          '<g id="photo-plate" data-label="摄影底版">',
          '<image x="60" y="60" width="880" height="1140" preserveAspectRatio="xMidYMid slice" href="data:'+mime+';base64,'+photoB64+'"/>',
          '</g>',
          '<g id="overprint-shapes" data-label="专色套印几何">',
          '<circle cx="380" cy="360" r="240" fill="#A83220" opacity="0.62"'+(xssMode?' onclick="window.__SVG_XSS_EXECUTED__=true"':'')+'/>',
          '<rect x="60" y="960" width="880" height="72" fill="#C98A2E" opacity="0.78"/>',
          '<line x1="380" y1="60" x2="380" y2="1280" stroke="#F7F1E5" stroke-width="2"/>',
          '</g>',
          '<g id="typography" data-label="可编辑标题层">',
          '<text id="headline" x="64" y="1350" font-family="Space Grotesk, sans-serif" font-size="64" font-weight="500" letter-spacing="10" fill="#1F1C19">UNDER THE ARCH</text>',
          '<text id="subline" x="64" y="1420" font-family="Inter, sans-serif" font-size="24" letter-spacing="4" fill="#5C564E">SWISS OVERPRINT · V2.5</text>',
          '</g>',
          '</svg>',
        ].join('')
        const svgPath=path.join(outDir,'layered-poster.svg')
        writeFileSync(svgPath,svg)
        ok({svg_path:svgPath})
        break
      }
      default:throw Error('unexpected CLI operation: ' + args.join(' '))
    }
  `)
  server=await startStudioServer({port:0,gflowStub,gflowBin:path.join(temp,'no-live-gflow'),tempRoot:temp})
  const base='http://127.0.0.1:'+server.port
  const health=await (await fetch(base+'/api/health')).json()
  assert.equal(health.mode,'stub')
  assert.equal(health.ok,true)
  assert.equal(health.bridgeVersion,'2.5.0')
  browser=await chromium.launch({executablePath,headless:true})
  async function open(url){
    const context=await browser.newContext({acceptDownloads:true,viewport:{width:1440,height:900}})
    await context.route(/^https?:/,route=>{
      const endpoint=new URL(route.request().url())
      const allowed=url.startsWith('file:')?endpoint.href==='http://127.0.0.1:4388/api/gflow/status':endpoint.origin===base
      if(!allowed){
        requests.push(endpoint.href)
        return route.abort()
      }
      calls.push(endpoint.pathname)
      return route.continue()
    })
    const page=await context.newPage()
    page.setDefaultTimeout(15000)
    page.on('console',m=>{if(m.type()==='error'&&(!url.startsWith('file:')||!m.location().url.startsWith('http://127.0.0.1:4388/')))errors.push(m.text())})
    page.on('pageerror',e=>pageErrors.push(e.message))
    await page.goto(url)
    await page.waitForSelector('[data-status-code="OK"]')
    return page
  }
  let page=await open(base+'/')
  const by=id=>page.getByTestId(id)
  const current=()=>page.evaluate(()=>window.__KAIWU_SWISS_STUDIO__.getDocument())
  const settled=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  async function hash() {
    await settled()
    const data=await by('poster-canvas').evaluate(canvas=>{
      if(canvas.width!==1000||canvas.height!==1500) throw Error('预览尺寸错误')
      const pixels=canvas.getContext('2d').getImageData(0,0,1000,1500).data
      const colors=new Set()
      for(let i=0;i<pixels.length;i+=400) colors.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2])
      if(colors.size<16) throw Error('画布缺少有效像素')
      return canvas.toDataURL()
    })
    return createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex')
  }
  function ihdr(bytes,w,h) {
    assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
    assert.equal(bytes.toString('ascii',12,16),'IHDR')
    assert.equal(bytes.readUInt32BE(16),w)
    assert.equal(bytes.readUInt32BE(20),h)
  }
  async function verifyPngBytes(target,w,h,minBytes=80000){
    const png=readFileSync(target)
    ihdr(png,w,h)
    assert(png.length>minBytes,`PNG too small: ${png.length}`)
    assert(await page.evaluate(async data=>{
      const bitmap=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob())
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.drawImage(bitmap,0,0,300,150)
      bitmap.close()
      return new Set(new Uint32Array(ctx.getImageData(0,0,300,150).data.buffer)).size>64
    },png.toString('base64')))
    return png.length
  }
  async function screenshot(width,height,name,stageTestId='poster-canvas') {
    await page.setViewportSize({width,height})
    await settled()
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth))
    const box=await by(stageTestId).boundingBox()
    assert(box&&box.width>200&&Math.abs(box.width*1.5-box.height)<2&&box.y>=0&&box.y+box.height<=height)
    await page.screenshot({path:file(`v25-${name}-${width}.png`)})
  }
  await page.waitForSelector('[data-bridge-state="online"]')
  assert.match(await by('gflow-status-badge').innerText(),/23,613/)
  assert.equal((await current()).studioMode,'ai-studio')

  // v2.5 defaults & nano-pro deprecation reminder
  assert.equal(await by('ai-model-select').inputValue(),'nano3')
  assert.equal(await by('ai-aspect-select').inputValue(),'2:3')
  assert.equal(await by('ai-thinking-select').inputValue(),'medium')
  assert.equal(await by('model-deprecation-notice').isVisible(),false)
  await by('ai-model-select').selectOption('nano-pro')
  assert.equal(await by('model-deprecation-notice').isVisible(),true)
  assert.match(await by('model-deprecation-notice').innerText(),/2026-12-22/)
  await by('ai-model-select').selectOption('nano3')
  assert.equal(await by('model-deprecation-notice').isVisible(),false)

  async function sample(id){
    await by('sample-btn-'+id).click()
    await page.waitForFunction(expected=>window.__KAIWU_SWISS_STUDIO__.getDocument().sampleId===expected,id)
  }
  async function downloadPng(name,w=2000,h=3000){
    const download=page.waitForEvent('download')
    await by('export-png-2k').click()
    const target=file('v25-'+name+'.png')
    await (await download).saveAs(target)
    return verifyPngBytes(target,w,h,200000)
  }
  assert(await page.evaluate(async()=>{
    await document.fonts.ready
    return [...document.fonts].some(f=>f.family.replace(/["']/g,'')==='Space Grotesk'&&f.status==='loaded')
  }))
  for(const id of ['bridge-maples','window-cat','ginkgo-eaves','alpine-steeple']) {
    await sample(id)
    hashes.add(await hash())
    palettes.push((await current()).palette)
  }
  assert.equal(hashes.size,4)
  await sample('bridge-maples')
  await screenshot(1440,900,'desktop-ai-mode')
  const plain=await hash()
  await by('compare-toggle').click()
  await screenshot(1440,900,'desktop-compare')
  const curtain=await hash()
  assert.notEqual(curtain,plain)
  await page.locator('#size').press('Home')
  assert.notEqual(await hash(),curtain)
  await by('compare-toggle').click()
  assert.equal(await hash(),plain)
  await by('footer-cover-slider').fill('0.16')
  assert(await by('title-overlay-toggle').isChecked())
  const covered=await hash()
  await by('title-input').fill('SILENT HARBOR')
  assert.equal((await current()).title.text,'SILENT HARBOR')
  assert.notEqual(await hash(),covered)
  await downloadPng('ai-polished-2k')
  await by('mode-btn-local-collage').click()
  for(const [id,key] of [['bridge-maples','bridge'],['alpine-steeple','alpine']]){
    await sample(id)
    const doc=await current()
    assert.equal(doc.studioMode,'local-collage')
    assert(doc.photoClip&&doc.photoClip.kind!=='none')
    assert.equal(await by('topology-select').locator('option').count(),6)
    assert(!hashes.has(await hash()))
    await downloadPng('local-collage-'+key)
  }
  await by('mode-btn-ai-studio').click()
  const synthetic=await page.evaluate(()=>{
    const c=document.createElement('canvas')
    c.width=600
    c.height=900
    const ctx=c.getContext('2d')
    ctx.fillStyle='#389CD9'
    ctx.fillRect(0,0,600,900)
    ctx.fillStyle='#FF7124'
    ctx.beginPath()
    ctx.arc(410,212,92,0,Math.PI*2)
    ctx.fill()
    ctx.fillStyle='#138461'
    ctx.fill(new Path2D('M0 530 L160 295 L310 480 L520 350 L600 460 V900 H0 Z'))
    ctx.fillStyle='#C42B37'
    ctx.fillRect(212,380,96,330)
    ctx.fill(new Path2D('M170 390 L260 220 L350 390 Z'))
    ctx.fillStyle='#F8E9BF'
    for(let i=0;i<4;i++) ctx.fillRect(242,415+i*72,36,42)
    return c.toDataURL()
  })
  const input=path.join(temp,'synthetic-input.png')
  writeFileSync(input,Buffer.from(synthetic.split(',')[1],'base64'))
  ihdr(readFileSync(input),600,900)
  await by('upload-photo-input').setInputFiles(input)
  await page.waitForFunction(()=>window.__KAIWU_SWISS_STUDIO__.getDocument().sourceName==='synthetic-input.png')
  const uploaded=await current()
  assert(!uploaded.sampleId)
  const colors=Object.values(uploaded.palette)
  assert.equal(colors.length,5)
  assert(colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)))
  for(const palette of palettes) assert.notDeepEqual(uploaded.palette,palette)
  const before=await hash()
  assert(!hashes.has(before))

  // Test nano3 + 2:3 + thinkingLevel=high end-to-end
  await by('ai-thinking-select').selectOption('high')
  await by('ai-count-select').selectOption('2')
  await by('ai-generate-btn').click()
  const candidates=by('ai-candidates-bar').locator('button')
  await candidates.nth(1).waitFor()
  assert.equal(await candidates.count(),2)
  assert(calls.includes('/api/gflow/generate')&&calls.some(url=>url.startsWith('/api/gflow/job/')))
  assert.equal(await by('studio-status').getAttribute('data-status-code'),'OK')
  const first=await hash()
  assert.notEqual(first,before)
  await candidates.nth(1).click()
  const second=await hash()
  assert.notEqual(second,first)
  assert.equal((await current()).sourceName,'synthetic-input.png')
  const bytes=await downloadPng('ai-generated-2k')
  await by('output-aspect').selectOption('3:4')
  await downloadPng('ai-generated-3x4',1800,2400)
  await by('output-aspect').selectOption('2:3')

  // Test 0-credit layered SVG generation, in-place <text> editing, layer toggle, SVG & 2000x3000 PNG export
  await by('ai-generate-svg-btn').click()
  await by('svg-layer-editor').waitFor({state:'visible'})
  await by('svg-preview-stage').waitFor({state:'visible'})
  assert(calls.includes('/api/gflow/generate-svg'))
  assert.equal(await by('studio-status').getAttribute('data-status-code'),'OK')
  await by('svg-text-input-0').fill('ZURICH 2026')
  // In-place double-click editing on the second SVG <text> node
  await by('svg-preview-stage').locator('svg text').nth(1).dblclick()
  await by('svg-inline-editor').waitFor({state:'visible'})
  await by('svg-inline-editor').locator('input').fill('SWISS VECTOR EDITION')
  await by('svg-inline-editor').locator('input').press('Enter')
  assert.equal(await by('svg-text-input-1').inputValue(),'SWISS VECTOR EDITION')
  // Toggle geometry layer off and back on
  await by('svg-layer-toggle-2').uncheck()
  assert.equal(await by('svg-preview-stage').locator('svg g#overprint-shapes').getAttribute('display'),'none')
  await by('svg-layer-toggle-2').check()
  assert.equal(await by('svg-preview-stage').locator('svg g#overprint-shapes').getAttribute('display'),null)
  await screenshot(1440,900,'desktop-svg-editor','svg-preview-stage')

  // Verify EU 3.0 dark theme compatibility on SVG studio
  await page.evaluate(()=>{document.documentElement.dataset.theme='dark'})
  await screenshot(1440,900,'desktop-svg-dark','svg-preview-stage')
  await page.evaluate(()=>{delete document.documentElement.dataset.theme})

  // Export clean edited .svg
  const svgDownloadPromise=page.waitForEvent('download')
  await by('export-svg-btn').click()
  const exportedSvgPath=file('v25-layered-poster.svg')
  await (await svgDownloadPromise).saveAs(exportedSvgPath)
  const exportedSvgText=readFileSync(exportedSvgPath,'utf8')
  assert(exportedSvgText.includes('ZURICH 2026'))
  assert(exportedSvgText.includes('SWISS VECTOR EDITION'))
  assert(!/<script|<iframe|<foreignObject|\bon[a-z]+\s*=|javascript:/i.test(exportedSvgText))

  // Export edited SVG rasterized to 2000x3000 PNG
  const svgPngDownloadPromise=page.waitForEvent('download')
  await by('export-svg-png-btn').click()
  const exportedSvgPngPath=file('v25-svg-raster-2k.png')
  await (await svgPngDownloadPromise).saveAs(exportedSvgPngPath)
  const svgPngBytes=await verifyPngBytes(exportedSvgPngPath,2000,3000,60000)

  // Negative security test: malicious XSS SVG triggers SVG_XSS_STRIPPED and never executes
  await page.locator('#notes').fill('INJECT_XSS_TEST')
  await by('ai-generate-svg-btn').click()
  await page.waitForSelector('[data-testid="studio-status"][data-status-code="SVG_XSS_STRIPPED"]')
  assert.equal(await by('svg-xss-badge').isVisible(),true)
  assert.equal(await page.evaluate(()=>Boolean(window.__SVG_XSS_EXECUTED__)),false)
  assert.equal(await by('svg-preview-stage').locator('script, iframe, foreignObject').count(),0)
  await screenshot(1440,900,'desktop-svg-xss-stripped','svg-preview-stage')

  // Switch back to bitmap canvas & verify tablet layout
  await by('view-canvas-btn').click()
  await page.evaluate(()=>{document.querySelector('aside').scrollTop=0;window.scrollTo(0,0)})
  await screenshot(768,1024,'tablet')
  await page.context().close()
  await server.close()
  server=undefined

  // Offline file:/// entry verification
  const probeStart=calls.length
  page=await open(index.href)
  await page.waitForSelector('[data-bridge-state="offline"]')
  assert.deepEqual(calls.slice(probeStart),['/api/gflow/status'])
  await by('ai-generate-btn').click()
  assert.equal(await by('studio-status').getAttribute('data-status-code'),'AI_BRIDGE_OFFLINE')
  await by('ai-generate-svg-btn').click()
  assert.equal(await by('studio-status').getAttribute('data-status-code'),'AI_BRIDGE_OFFLINE')
  const titled=await hash()
  async function negative(id,name,mimeType,buffer,code) {
    const doc=await current()
    await by(id).setInputFiles({name,mimeType,buffer})
    await page.waitForSelector(`[data-testid="studio-status"][data-status-code="${code}"]`)
    assert.deepEqual(await current(),doc)
    assert.equal(await hash(),titled)
  }
  await negative('upload-photo-input','broken.png','image/png',Buffer.from(randomBytes(24).toString('hex')),'IMG_DECODE_FAILED')
  await negative('import-json-input','invalid.json','application/json',Buffer.from('{"schemaVersion":"9.9.9","palette":{"primary":"bad"}}'),'DOC_SCHEMA_INVALID')
  await page.context().close()
  assert.deepEqual({requests,errors,pageErrors},{requests:[],errors:[],pageErrors:[]})
  console.log(JSON.stringify({
    ok:true,
    executablePath,
    out,
    external:0,
    consoleErrors:0,
    pageErrors:0,
    distinctSamples:hashes.size,
    custom:[2000,3000,bytes],
    svgExport:{svgBytes:Buffer.byteLength(exportedSvgText,'utf8'),png2kBytes:svgPngBytes,xssStrippedVerified:true},
    negative:['AI_BRIDGE_OFFLINE','SVG_XSS_STRIPPED','IMG_DECODE_FAILED','DOC_SCHEMA_INVALID'],
  }))
} catch(error) {
  console.error(JSON.stringify({ok:false,error:String(error),requests,errors,pageErrors}))
  throw error
} finally {
  try { await browser?.close() }
  finally {
    try { await server?.close() }
    finally { rmSync(temp,{recursive:true,force:true,maxRetries:3}) }
  }
}
