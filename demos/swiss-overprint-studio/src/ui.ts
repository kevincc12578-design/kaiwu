import {
  type AiGenerationSettings,
  type BridgeStatusResponse,
  type BuiltinSampleId,
  type DraggableTarget,
  type GeneratedSvgPayload,
  type ImageAnalysisResult,
  PAPER_PRESETS,
  type PosterDocument,
  type StudioMode,
  type TopologyId,
} from './types.js'
import {
  BUILTIN_SAMPLES,
  GFLOW_ASPECT_OPTIONS,
  GFLOW_MODEL_OPTIONS,
  GFLOW_THINKING_OPTIONS,
  TOPOLOGY_META,
  applyTopologyToDocument,
  buildGflowCooperPrompt,
  buildGflowSvgPrompt,
} from './presets.js'
import { renderPosterToCanvas, hitTestPosterElement, samplePosterSourceHex } from './renderer.js'

const inks = { primary:'主色', secondary:'次色', accent:'点色', deep:'深墨', paper:'纸白' }
const clamp = (n:number, min=0, max=1) => Math.min(max, Math.max(min,n))
const test = (id:string) => `data-testid="${id}"`

const DANGEROUS_SVG_TAGS = new Set(['script', 'iframe', 'foreignobject', 'object', 'embed'])
const SMIL_SVG_TAGS = new Set(['animate', 'set', 'animatemotion', 'animatetransform'])

function isDangerousSvgAttrValue(value: string): boolean {
  const compact = value.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase()
  return /^(?:javascript|vbscript):/.test(compact)
    || /^data:text\/html/.test(compact)
    || compact.includes('javascript:')
    || compact.includes('vbscript:')
}

function isDangerousSvgStyle(value: string): boolean {
  const compact = value.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[\u0000-\u0020]+/g, '').toLowerCase()
  return /javascript:|vbscript:|expression\(|@import\b|data:text\/html/.test(compact)
}

function parseSafeSvgElement(rawSvg: string): {
  svg: SVGSVGElement
  clientStripped: number
  exportWidth: number
  exportHeight: number
} {
  const parser = new DOMParser()
  const parsed = parser.parseFromString(rawSvg, 'image/svg+xml')
  if (parsed.querySelector('parsererror')) {
    throw new Error('SVG 解析失败，XML 结构无效')
  }
  const root = parsed.documentElement
  if (!root || root.localName.toLowerCase() !== 'svg') {
    throw new Error('缺少有效的 <svg> 根节点')
  }
  let clientStripped = 0
  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.localName.toLowerCase()
      if (DANGEROUS_SVG_TAGS.has(tag)) {
        child.remove()
        clientStripped++
        continue
      }
      if (SMIL_SVG_TAGS.has(tag)) {
        const attrName = (child.getAttribute('attributeName') || '').trim().toLowerCase()
        const badSmil = attrName === 'href' || attrName === 'xlink:href' || /^on[a-z]/.test(attrName)
          || Array.from(child.attributes).some(a => isDangerousSvgAttrValue(a.value))
        if (badSmil) {
          child.remove()
          clientStripped++
          continue
        }
      }
      walk(child)
    }
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase()
      if (/^on[a-z]/.test(name) || isDangerousSvgAttrValue(attr.value) || (name === 'style' && isDangerousSvgStyle(attr.value))) {
        node.removeAttribute(attr.name)
        clientStripped++
      }
    }
  }
  walk(root)
  const imported = document.importNode(root, true) as unknown as SVGSVGElement
  if (!imported.getAttribute('xmlns')) imported.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const vb = imported.getAttribute('viewBox')
  let exportWidth = 1000
  let exportHeight = 1500
  if (vb) {
    const nums = vb.trim().split(/[\s,]+/).map(Number)
    if (nums.length === 4 && Number.isFinite(nums[2]) && Number.isFinite(nums[3]) && nums[2]! > 0 && nums[3]! > 0) {
      exportWidth = nums[2]!
      exportHeight = nums[3]!
    }
  } else {
    const w = Number.parseFloat(imported.getAttribute('width') || '')
    const h = Number.parseFloat(imported.getAttribute('height') || '')
    if (Number.isFinite(w) && w > 0) exportWidth = w
    if (Number.isFinite(h) && h > 0) exportHeight = h
    imported.setAttribute('viewBox', `0 0 ${exportWidth} ${exportHeight}`)
  }
  imported.setAttribute('width', '100%')
  imported.setAttribute('height', '100%')
  return { svg: imported, clientStripped, exportWidth, exportHeight }
}

function setSvgTextElementContent(textEl: SVGTextElement, value: string) {
  const tspans = Array.from(textEl.querySelectorAll('tspan'))
  if (tspans.length === 1) {
    tspans[0]!.textContent = value
    return
  }
  if (tspans.length > 1) {
    const lines = value.split('\n')
    tspans.forEach((span, idx) => {
      span.textContent = idx === tspans.length - 1
        ? lines.slice(idx).join(' ')
        : (lines[idx] ?? '')
    })
    return
  }
  textEl.textContent = value
}

export function createStudio(actions:{
  generate(settings:AiGenerationSettings,prompt:string):void
  generateSvg(settings:AiGenerationSettings,prompt:string):void
  cancel():void
  check():void
  sample(id:BuiltinSampleId):void
  upload(file:File):void
  recipe(file:File):void
  save():void
  png(width:number):void
  exportSvg(svgText:string):void
  exportSvgPng(svgText:string,width:number,height:number):void
  copy(text:string):void
}) {
  const modelOptionsHtml = GFLOW_MODEL_OPTIONS
    .map(m => `<option value="${m.id}"${m.id === 'nano3' ? ' selected' : ''}>${m.labelZh}</option>`)
    .join('')
  const aspectOptionsHtml = GFLOW_ASPECT_OPTIONS
    .map(a => `<option value="${a.id}"${a.id === '2:3' ? ' selected' : ''}>${a.labelZh}</option>`)
    .join('')
  const thinkingOptionsHtml = GFLOW_THINKING_OPTIONS
    .map(t => `<option value="${t.id}"${t.id === 'medium' ? ' selected' : ''}>${t.labelZh}</option>`)
    .join('')

  document.body.innerHTML = `
    <header>
      <div class="brand">开物 · 现代主义套印海报工坊 v2.5<small>SWISS OVERPRINT STUDIO</small></div>
      <nav></nav>
      <div class="modes">
        <button id="ai-studio" data-testid="mode-btn-ai-studio">✦ AI 重绘与精修</button>
        <button id="local-collage" data-testid="mode-btn-local-collage">离线瑞士版画</button>
      </div>
      <button id="badge" data-testid="gflow-status-badge">连接 gflow…</button>
      <div class="actions">
        <button id="upload">＋ 上传照片</button>
        <input hidden type="file" accept="image/jpeg,image/png,image/webp" ${test('upload-photo-input')} id="photo">
        <button id="compare" ${test('compare-toggle')}>原图对比</button>
        <button id="copy" ${test('copy-prompt-btn')}>复制 AI 提示词</button>
        <input hidden type="file" accept=".json,application/json" ${test('import-json-input')} id="json">
        <button id="png" class="primary" ${test('export-png-2k')}>导出高清 PNG ↓</button>
      </div>
    </header>
    <main>
      <section class="stage">
        <div class="caption">
          <span id="source"></span>
          <div hidden id="svg-mode-bar" class="svg-mode-bar">
            <button id="view-canvas-btn" ${test('view-canvas-btn')}>位图画布</button>
            <button id="view-svg-btn" ${test('view-svg-btn')}>分层 SVG 预览</button>
          </div>
          <span id="resolution"></span>
        </div>
        <div class="frame">
          <canvas width="1000" height="1500" aria-label="海报预览" ${test('poster-canvas')}></canvas>
          <div hidden class="svg-stage-host" id="svg-stage" ${test('svg-preview-stage')} aria-label="分层 SVG 海报预览"></div>
        </div>
        <div hidden id="versions" data-testid="ai-candidates-bar"></div>
        <div class="tools">
          <button id="pointer">↖ 拖拽</button><button id="pick">⊙ 吸管</button>
          <button id="reset">↺ 重置配方</button>
          <label><b></b><input id="size" type="range"><output></output></label>
        </div>
        <div class="status" role="status" ${test('studio-status')}></div>
      </section>
      <aside aria-label="工艺控制">
        <details open id="generation">
          <summary><small>01</small>✦ 本机 gflow AI 重绘</summary>
          <div class="fields">
            <label>模型<select id="model" data-testid="ai-model-select">${modelOptionsHtml}</select></label>
            <p hidden id="deprecation" class="deprecation-note" data-testid="model-deprecation-notice"></p>
            <div class="pair">
              <label>比例<select id="aspect" data-testid="ai-aspect-select">${aspectOptionsHtml}</select></label>
              <label>候选<select id="count" data-testid="ai-count-select"><option value="1">1 张</option><option value="2">2 张</option></select></label>
            </div>
            <label>思考档<select id="thinking" data-testid="ai-thinking-select">${thinkingOptionsHtml}</select></label>
            <label>Flow 项目<select id="project"><option value="">默认项目</option></select></label>
            <label>AI 出纯净无字海报（由我本地精排标题）<input type="checkbox" id="clean" data-testid="ai-no-text-toggle"></label>
            <input id="hint" aria-label="英文标题提示" placeholder="英文标题提示 · 可选">
            <input id="notes" aria-label="构图修饰" placeholder="构图修饰 · 如保留五官，右侧树枝转纸白剪影">
            <button class="primary" id="generate" disabled data-testid="ai-generate-btn">✦ 用当前照片 AI 生成现代主义海报</button>
            <button id="generate-svg" disabled data-testid="ai-generate-svg-btn">✦ 0 积分生成可编辑分层 SVG 海报</button>
            <button hidden id="cancel">取消生成</button>
          </div>
        </details>
        <details hidden open id="svg-editor" class="svg-editor" data-testid="svg-layer-editor">
          <summary><small>SVG</small>分层 SVG 原地编辑与导出</summary>
          <div class="fields" id="svg-editor-fields"></div>
        </details>
      </aside>
    </main>`
  const el = <T extends HTMLElement = HTMLElement>(s:string) => document.querySelector<T>(s)!
  const canvas = el<HTMLCanvasElement>('canvas')
  const svgStage = el<HTMLDivElement>('#svg-stage')
  const svgModeBar = el<HTMLDivElement>('#svg-mode-bar')
  const svgEditor = el<HTMLDetailsElement>('#svg-editor')
  const svgEditorFields = el<HTMLDivElement>('#svg-editor-fields')
  const stage = el('.stage'), panel = el('aside'), size = el<HTMLInputElement>('#size')
  const needsDocument = ['#compare','#copy','#png','#pointer','#pick','#reset','#size']
  needsDocument.forEach(id=>el(id).setAttribute('disabled',''))
  let doc:PosterDocument, original:PosterDocument, image:HTMLImageElement, analysis:ImageAnalysisResult
  let versions:HTMLImageElement[]=[], active=0
  let svgRoot:SVGSVGElement|null = null
  let svgTextElements:SVGTextElement[] = []
  let svgExportWidth = 1000
  let svgExportHeight = 1500
  let svgStrippedCount = 0
  let svgWarningCode:'SVG_XSS_STRIPPED'|null = null
  let svgRasterCount = 0
  let svgViewActive = false
  let inlineEditorHost:HTMLDivElement|null = null

  const ai=()=>doc?.studioMode==='ai-studio'
  const artwork=()=>ai()?versions[active]??image:undefined
  const input=(id:string)=>el<HTMLInputElement>('#'+id)
  const settings=():AiGenerationSettings=>({
    model:input('model').value as AiGenerationSettings['model'],
    aspect:input('aspect').value as AiGenerationSettings['aspect'],
    thinkingLevel:input('thinking').value as AiGenerationSettings['thinkingLevel'],
    count:input('count').value==='2'?2:1,
    noEmbeddedText:input('clean').checked,customTitleHint:input('hint').value.trim(),
    customNotes:input('notes').value.trim(),projectId:input('project').value||null
  })
  function refreshDeprecationNotice(){
    const selectedModel = GFLOW_MODEL_OPTIONS.find(m => m.id === input('model').value)
    const notice = el<HTMLParagraphElement>('#deprecation')
    if (selectedModel?.deprecated && selectedModel.deprecationNoteZh) {
      notice.hidden = false
      notice.textContent = '⚠ ' + selectedModel.deprecationNoteZh
    } else {
      notice.hidden = true
      notice.textContent = ''
    }
  }
  function refreshPrompt(){
    input('hint').disabled=input('clean').checked
    refreshDeprecationNotice()
    if(doc && prompt) prompt.value=buildGflowCooperPrompt(doc,settings(),analysis)
  }
  el('#generation').oninput=refreshPrompt
  el('#badge').onclick=actions.check
  el('#generate').onclick=()=>actions.generate(settings(),prompt.value)
  el('#generate-svg').onclick=()=>{
    if (!doc) return
    actions.generateSvg(settings(), buildGflowSvgPrompt(doc, settings(), analysis))
  }
  el('#cancel').onclick=actions.cancel
  const generate=el<HTMLButtonElement>('#generate'), caption=generate.textContent
  const generateSvgBtn=el<HTMLButtonElement>('#generate-svg'), svgCaption=generateSvgBtn.textContent
  function progress(message='', kind:'i2i'|'svg'='i2i'){
    const running = !!message
    generate.disabled=running||!doc
    generateSvgBtn.disabled=running||!doc
    generate.textContent=running && kind==='i2i'?message:caption
    generateSvgBtn.textContent=running && kind==='svg'?message:svgCaption
    el('#cancel').hidden=!running
    for(const b of document.querySelectorAll<HTMLButtonElement>('nav button,#upload,#import,.modes button')) b.disabled=running
  }
  function bridge(state:'online'|'offline'|'auth-expired',info?:BridgeStatusResponse){
    const badge=el('#badge')
    badge.dataset.bridgeState=state
    badge.textContent=state==='online'?'gflow 就绪'+(info?.credits!=null?' · '+info.credits.toLocaleString('en-US')+' 积分':''):
      state==='auth-expired'?'gflow · 登录已过期':'离线模式 · 未连 gflow'
    if(info&&state==='online'){
      const select=el<HTMLSelectElement>('#project'), previous=select.value
      select.replaceChildren(new Option('默认项目',''))
      for(const p of info.projects) select.add(new Option(p.title||p.projectId,p.projectId))
      if(info.defaultProjectId&&!info.projects.some(p=>p.projectId===info.defaultProjectId))
        select.add(new Option('当前项目',info.defaultProjectId))
      select.value=info.projects.some(p=>p.projectId===previous)?previous:info.defaultProjectId||''
      refreshPrompt()
    }
  }
  function serializeCleanSvg():string {
    if (!svgRoot) return ''
    const clone = svgRoot.cloneNode(true) as SVGSVGElement
    clone.setAttribute('width', String(svgExportWidth))
    clone.setAttribute('height', String(svgExportHeight))
    for (const textEl of Array.from(clone.querySelectorAll('text'))) {
      textEl.removeAttribute('tabindex')
      textEl.removeAttribute('data-svg-text-index')
      textEl.classList.remove('kw-editable-svg-text')
      if (textEl.getAttribute('class') === '') textEl.removeAttribute('class')
    }
    return new XMLSerializer().serializeToString(clone)
  }
  function syncSvgViewVisibility() {
    const hasSvg = !!svgRoot
    svgModeBar.hidden = !hasSvg
    svgEditor.hidden = !hasSvg
    const showSvg = hasSvg && svgViewActive
    canvas.hidden = showSvg
    svgStage.hidden = !showSvg
    const portrait = doc?.aiPolish?.aspectId === '3:4' && ai()
    svgStage.classList.toggle('portrait', !!portrait)
    el('#view-canvas-btn').setAttribute('aria-pressed', String(!showSvg))
    el('#view-svg-btn').setAttribute('aria-pressed', String(showSvg))
    if (showSvg) {
      el('#resolution').textContent = 'SVG VECTOR   /   2000 × 3000 PNG'
    } else if (doc) {
      el('#resolution').textContent = portrait ? '03 : 04   /   1800 × 2400' : '02 : 03   /   2000 × 3000'
    }
  }
  function closeInlineEditor() {
    inlineEditorHost?.remove()
    inlineEditorHost = null
  }
  function openInlineTextEditor(index: number) {
    const textEl = svgTextElements[index]
    if (!textEl || !svgViewActive) return
    closeInlineEditor()
    const box = document.createElement('div')
    box.className = 'svg-inline-editor'
    box.dataset.testid = 'svg-inline-editor'
    const field = document.createElement('input')
    field.type = 'text'
    field.value = (textEl.textContent || '').trim()
    field.setAttribute('aria-label', '原地编辑 SVG 文字 #' + (index + 1))
    const doneBtn = document.createElement('button')
    doneBtn.className = 'primary'
    doneBtn.textContent = '完成'
    const sync = () => {
      setSvgTextElementContent(textEl, field.value)
      const sidebarInput = svgEditorFields.querySelector<HTMLInputElement>(`[data-testid="svg-text-input-${index}"]`)
      if (sidebarInput && sidebarInput.value !== field.value) sidebarInput.value = field.value
    }
    field.oninput = sync
    field.onkeydown = e => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault()
        closeInlineEditor()
      }
    }
    doneBtn.onclick = () => closeInlineEditor()
    box.append(field, doneBtn)
    svgStage.append(box)
    inlineEditorHost = box
    field.focus()
    field.select()
  }
  function renderSvgEditorPanel() {
    svgEditorFields.replaceChildren()
    if (!svgRoot) return
    if (svgStrippedCount > 0) {
      const alert = document.createElement('div')
      alert.className = 'svg-xss-alert'
      alert.dataset.testid = 'svg-xss-badge'
      alert.textContent = `⚠ 已拦截并剥离 ${svgStrippedCount} 处不安全 SVG 脚本或事件属性（SVG_XSS_STRIPPED）`
      svgEditorFields.append(alert)
    }
    const layerGroups = Array.from(svgRoot.children).filter(
      (child): child is SVGGElement => child.localName.toLowerCase() === 'g'
    )
    const meta = document.createElement('p')
    meta.className = 'svg-meta'
    meta.textContent = `文字节点 ${svgTextElements.length} · 语义图层 ${layerGroups.length}`
      + (svgRasterCount ? ` · 光栅层 ${svgRasterCount}` : '')
      + ` · ${Math.max(1, Math.round(new Blob([serializeCleanSvg()]).size / 1024))} KB`
    svgEditorFields.append(meta)

    const textHeading = document.createElement('div')
    textHeading.className = 'svg-subtitle'
    textHeading.textContent = '可编辑文字节点（支持双击舞台原地改写）'
    svgEditorFields.append(textHeading)

    const textList = document.createElement('div')
    textList.className = 'svg-text-list'
    if (!svgTextElements.length) {
      const empty = document.createElement('p')
      empty.textContent = '当前 SVG 未包含 <text> 节点，可直接导出或切换图层显隐。'
      textList.append(empty)
    } else {
      svgTextElements.forEach((textEl, idx) => {
        const row = document.createElement('label')
        row.className = 'svg-text-row'
        const tag = document.createElement('span')
        tag.textContent = textEl.id ? `#${idx + 1} · ${textEl.id}` : `文字 #${idx + 1}`
        const field = document.createElement('input')
        field.type = 'text'
        field.value = (textEl.textContent || '').trim()
        field.dataset.testid = `svg-text-input-${idx}`
        field.setAttribute('aria-label', `SVG 文字节点 ${idx + 1}`)
        field.oninput = () => {
          setSvgTextElementContent(textEl, field.value)
          status(`已更新 SVG 文字 #${idx + 1}`, svgWarningCode || 'OK')
        }
        field.onfocus = () => {
          if (!svgViewActive) {
            svgViewActive = true
            syncSvgViewVisibility()
          }
        }
        row.append(tag, field)
        textList.append(row)
      })
    }
    svgEditorFields.append(textList)

    if (layerGroups.length) {
      const layerHeading = document.createElement('div')
      layerHeading.className = 'svg-subtitle'
      layerHeading.textContent = '图层显隐控制'
      svgEditorFields.append(layerHeading)
      const layerList = document.createElement('div')
      layerList.className = 'svg-layer-list'
      layerGroups.forEach((group, idx) => {
        const row = document.createElement('label')
        row.className = 'svg-layer-row'
        const name = document.createElement('span')
        name.textContent = group.getAttribute('data-label') || group.id || `图层 ${idx + 1}`
        const toggle = document.createElement('input')
        toggle.type = 'checkbox'
        toggle.checked = group.getAttribute('display') !== 'none'
        toggle.dataset.testid = `svg-layer-toggle-${idx}`
        toggle.onchange = () => {
          if (toggle.checked) group.removeAttribute('display')
          else group.setAttribute('display', 'none')
          status(`已${toggle.checked ? '显示' : '隐藏'}图层 ${name.textContent}`, svgWarningCode || 'OK')
        }
        row.append(name, toggle)
        layerList.append(row)
      })
      svgEditorFields.append(layerList)
    }

    const exportRow = document.createElement('div')
    exportRow.className = 'svg-export-row'
    const svgBtn = button(exportRow, '导出洁净 SVG ↓', () => actions.exportSvg(serializeCleanSvg()))
    svgBtn.className = 'primary'
    svgBtn.dataset.testid = 'export-svg-btn'
    const pngBtn = button(exportRow, 'SVG → 2000×3000 PNG', () => actions.exportSvgPng(serializeCleanSvg(), 2000, 3000))
    pngBtn.dataset.testid = 'export-svg-png-btn'
    svgEditorFields.append(exportRow)
  }
  function clearSvgResult() {
    closeInlineEditor()
    svgRoot = null
    svgTextElements = []
    svgStrippedCount = 0
    svgWarningCode = null
    svgRasterCount = 0
    svgViewActive = false
    svgStage.replaceChildren()
    svgEditorFields.replaceChildren()
    syncSvgViewVisibility()
  }
  function setSvgResult(payload: GeneratedSvgPayload) {
    closeInlineEditor()
    const parsed = parseSafeSvgElement(payload.svgText)
    svgRoot = parsed.svg
    svgExportWidth = parsed.exportWidth
    svgExportHeight = parsed.exportHeight
    svgStrippedCount = (payload.strippedCount || 0) + parsed.clientStripped
    svgWarningCode = svgStrippedCount > 0 || payload.warningCode === 'SVG_XSS_STRIPPED'
      ? 'SVG_XSS_STRIPPED'
      : null
    svgRasterCount = payload.rasterLayers?.length || 0
    svgTextElements = Array.from(svgRoot.querySelectorAll('text')) as SVGTextElement[]
    svgTextElements.forEach((textEl, idx) => {
      textEl.classList.add('kw-editable-svg-text')
      textEl.setAttribute('tabindex', '0')
      textEl.dataset.svgTextIndex = String(idx)
      textEl.ondblclick = e => {
        e.preventDefault()
        e.stopPropagation()
        openInlineTextEditor(idx)
      }
    })
    svgStage.replaceChildren(svgRoot)
    svgViewActive = true
    svgEditor.open = true
    renderSvgEditorPanel()
    syncSvgViewVisibility()
    if (svgWarningCode === 'SVG_XSS_STRIPPED') {
      status(`已拦截并剥离 ${svgStrippedCount} 处不安全 SVG 脚本或事件属性，当前预览已安全清洗`, 'SVG_XSS_STRIPPED')
    } else {
      status(`分层 SVG 已生成 · 共 ${svgTextElements.length} 处可编辑文字，可双击舞台或侧栏改写`)
    }
  }
  el('#view-canvas-btn').onclick = () => {
    closeInlineEditor()
    svgViewActive = false
    syncSvgViewVisibility()
    draw()
  }
  el('#view-svg-btn').onclick = () => {
    if (!svgRoot) return
    svgViewActive = true
    syncSvgViewVisibility()
  }

  function thumbnails(){
    const bar=el('#versions')
    bar.replaceChildren()
    bar.hidden=!ai()||versions.length<2
    if(bar.hidden)return
    versions.forEach((pic,i)=>{
      const b=button(bar,'',()=>{
        active=i
        mode='pointer'
        svgViewActive=false
        syncSvgViewVisibility()
        thumbnails()
        update()
      })
      b.setAttribute('aria-pressed',String(i===active))
      const thumb=pic.cloneNode() as HTMLImageElement
      b.append(thumb)
      thumb.alt='候选 '+(i+1)
    })
  }
  function addCandidates(images:HTMLImageElement[]){
    versions.unshift(...images)
    active=0
    selected=null
    mode='pointer'
    svgViewActive=false
    syncSvgViewVisibility()
    thumbnails()
    update()
    draw()
  }
  let selected:DraggableTarget|null = null
  let mode:'pointer'|'pick'|'compare' = 'pointer', split=.5
  let zoneIndex=0, shapeIndex=0, lineIndex=0
  let prompt:HTMLTextAreaElement
  let frame=0
  function status(message:string, code='OK') {
    const bar=el('.status')
    bar.dataset.statusCode=code
    bar.textContent=(code==='OK'?'':`[${code}] `)+message
  }
  function getStatus() {
    return {code:el('.status').dataset.statusCode, message:el('.status').textContent}
  }
  function draw() {
    cancelAnimationFrame(frame)
    frame=0
    const portrait=doc.aiPolish?.aspectId==='3:4'&&ai()
    canvas.classList.toggle('portrait',portrait)
    if (!svgViewActive) {
      el('#resolution').textContent=portrait?'03 : 04   /   1800 × 2400':'02 : 03   /   2000 × 3000'
    }
    renderPosterToCanvas(canvas,image,doc,{
      width:portrait?900:1000,height:portrait?1200:1500,aiArtworkImage:artwork(),selectedTarget:selected,
      showGuides:mode==='pointer' && !!selected, compareSplit:mode==='compare'?split:null
    })
  }
  function update(rebuild=false) {
    if(rebuild) controls()
    refreshPrompt()
    toolbar()
    status(mode==='pick'?'点击画面取色':mode==='compare'?'左右拖动卷帘 · 左侧原图 / 右侧海报':
      doc.title.text.length>24?'建议标题控制在 24 个字符内':selected?'拖动位置 · 滚轮调节尺寸':ai()?'拖入照片 · 调高底栏盖字条后可拖动标题':'拖入照片 · 点击图层拖动 · 滚轮调整取景')
    if(!frame) frame=requestAnimationFrame(draw)
  }
  function setDocument(next:PosterDocument, source:HTMLImageElement, stats:ImageAnalysisResult,pics:HTMLImageElement[]=[]) {
    clearSvgResult()
    doc=next
    doc.schemaVersion='2.0.0'
    doc.studioMode??='ai-studio'
    doc.aiPolish??={aspectId:'2:3',frameMargin:0,footerCoverHeight:0,titleOverlayEnabled:false,hairlinesOverlayEnabled:false,extraPaperGrain:0}
    doc.photoClip??={kind:'arch-portal',inset:.05,cutStrength:.7,flipX:false}
    versions=pics
    active=0
    generate.disabled=false
    generateSvgBtn.disabled=false
    image=source
    analysis=stats
    original=structuredClone(doc)
    needsDocument.forEach(id=>el(id).removeAttribute('disabled'))
    selected=null
    mode='pointer'
    zoneIndex=shapeIndex=lineIndex=0
    split=.5
    document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.id===doc.sampleId)))
    el('#source').textContent=doc.sourceName
    showMode()
    draw()
    if(!ai()&&image.width/image.height>1.3) status('横幅照片 · 拖动画面空处或调整取景平移')
  }
  function button(parent:HTMLElement,label:string,click:()=>void) {
    const b=document.createElement('button')
    b.textContent=label
    b.onclick=click
    parent.append(b)
    return b
  }
  for(const sample of BUILTIN_SAMPLES) {
    const b=button(el('nav'),sample.nameZh,()=>actions.sample(sample.id))
    b.id=sample.id
    b.dataset.testid='sample-btn-'+sample.id
    b.title=sample.subtitleZh
  }
  function fileInput(trigger:string,id:string,consume:(file:File)=>void) {
    const input=el<HTMLInputElement>(id)
    el(trigger).onclick=()=>input.click()
    input.onchange=()=>{
      const file=input.files?.[0]
      input.value=''
      if(file) consume(file)
    }
  }
  fileInput('#upload','#photo',actions.upload)
  input('json').onchange=()=>{
    const file=input('json').files?.[0]
    input('json').value=''
    if(file)actions.recipe(file)
  }

  stage.ondragover=e=>{e.preventDefault();stage.classList.add('drag')}
  stage.ondragleave=()=>stage.classList.remove('drag')
  stage.ondrop=e=>{
    e.preventDefault()
    stage.classList.remove('drag')
    const file=e.dataTransfer?.files[0]
    if(file) actions.upload(file)
  }
  el('#png').onclick=()=>{
    if (svgViewActive && svgRoot) {
      actions.exportSvgPng(serializeCleanSvg(), 2000, 3000)
      return
    }
    actions.png(ai()&&doc.aiPolish?.aspectId==='3:4'?1800:2000)
  }
  const copy=()=>actions.copy(prompt.value)
  el('#copy').onclick=copy
  el('#reset').onclick=()=>{clearSvgResult();doc={...structuredClone(original),studioMode:doc.studioMode};showMode()}
  el('#compare').onclick=()=>{
    if (svgViewActive) { svgViewActive = false; syncSvgViewVisibility() }
    mode=mode==='compare'?'pointer':'compare'
    update()
  }
  el('#pointer').onclick=()=>{mode='pointer';update()}
  el('#pick').onclick=()=>{
    if (svgViewActive) { svgViewActive = false; syncSvgViewVisibility() }
    mode='pick'
    update()
  }

  const sections=['构图拓扑与取景','专色油墨与色块层','双色丝网版画','精密细线与暖白纸纹','标题排版','高清导出与配方'].map((name,i)=>{
    const section=document.createElement('details')
    section.innerHTML=`<summary><small>0${i+1}</small>${name}</summary><div class="fields"></div>`
    section.open=i===0||i>=4
    panel.append(section)
    return section
  })
  function showMode(){
    selected=null
    mode='pointer'
    zoneIndex=shapeIndex=lineIndex=0
    panel.scrollTop=0
    if (!ai() && svgViewActive) {
      svgViewActive = false
      syncSvgViewVisibility()
    }
    el('#generation').hidden=!ai()
    sections.forEach((section,i)=>{
      section.hidden=ai()&&i<4
      section.querySelector('small')!.textContent='0'+(ai()?i-2:i+1)
    })
    sections[4]!.querySelector('summary')!.lastChild!.textContent=ai()?'本地精修与标题重排':'标题排版'
    for(const id of ['ai-studio','local-collage']) el('#'+id).setAttribute('aria-pressed',String(doc.studioMode===id))
    thumbnails()
    update(true)
  }
  for(const id of ['ai-studio','local-collage'] as StudioMode[]) el('#'+id).onclick=()=>{
    if(doc){doc.studioMode=id;showMode()}
  }
  function controls() {
    const promptOpen=!!prompt?.closest('details')?.open
    const fields=sections.map(s=>s.querySelector<HTMLElement>('.fields')!)
    fields.forEach(f=>f.replaceChildren())
    let parent:HTMLElement=fields[0]!
    function row(cls='') {
      const div=document.createElement('div')
      div.className='row '+cls
      parent.append(div)
      return div
    }
    function label(name:string,control:HTMLElement,host=parent) {
      const l=document.createElement('label'), span=document.createElement('span')
      span.textContent=name
      l.append(span,control)
      host.append(l)
      return l
    }
    function select<T extends object>(obj:T,key:keyof T,name:string,choices:Record<string,string>,after?:()=>void) {
      const s=document.createElement('select')
      for(const [v,text] of Object.entries(choices)) s.add(new Option(text,v))
      s.value=String(obj[key])
      s.onchange=()=>{
        Reflect.set(obj,key,s.value)
        after?.()
        update(true)
      }
      label(name,s)
      return s
    }
    function toggle<T extends object>(obj:T,key:keyof T,name:string) {
      const input=document.createElement('input')
      input.type='checkbox'
      input.checked=Boolean(obj[key])
      input.onchange=()=>{Reflect.set(obj,key,input.checked);update(key==='fillBackdrop'||key==='enabled')}
      label(name,input)
      return input
    }
    function color<T extends object>(obj:T,key:keyof T,name:string,host=parent) {
      const input=document.createElement('input')
      input.type='color'
      input.value=String(obj[key])
      input.title=input.value
      input.oninput=()=>{input.title=input.value;Reflect.set(obj,key,input.value);update()}
      input.onchange=()=>{if(key==='targetHex') controls()}
      label(name,input,host)
    }
    function range<T extends object>(obj:T,key:keyof T,name:string,min=0,max=1,step=.01) {
      const input=document.createElement('input'), out=document.createElement('output')
      Object.assign(input,{type:'range',min,max,step,value:obj[key]})
      label(name,input).append(out)
      out.value=input.value
      input.oninput=()=>{out.value=input.value;Reflect.set(obj,key,input.valueAsNumber);update()}
      return input
    }
    function list(items:{id:string,label:string,enabled:boolean}[],kind:'shape'|'boundary'|'line',index:number,add:()=>void) {
      const tabs=row('tabs')
      items.forEach((item,i)=>{
        const b=button(tabs,(item.enabled?'':'○ ')+item.label,()=>choose({kind,id:item.id}))
        b.setAttribute('aria-pressed',String(i===index))
      })
      const r=row()
      button(r,'＋ 新增',()=>{add();choose({kind,id:items[items.length-1]!.id})})
      if(items[index]) {
        button(r,'删除当前',()=>{
          items.splice(index,1)
          zoneIndex=shapeIndex=lineIndex=0
          choose(null)
        })
        toggle(items[index]!,'enabled','启用')
      }
    }
    const geometry=()=>({id:crypto.randomUUID(),enabled:true,x:.32,y:.34,w:.36,h:.26,r:.2})
    const polygon=(s:{points?:{x:number,y:number}[],x:number,y:number,w:number,h:number})=>{
      const x=Math.min(.8,s.x), y=Math.min(.8,s.y)
      const w=Math.min(1-x,s.w||.3), h=Math.min(1-y,s.h||.3)
      s.points??=[{x,y:y+h*.36},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
    }
    function dimensions(s:PosterDocument['shapes'][number]|PosterDocument['boundaryZones'][number]) {
      const kind='shape' in s?s.shape:s.kind
      if(kind==='rect'||kind==='step-corner') {
        range(s,'w','宽度',.01)
        range(s,'h','高度',.01)
      } else if(kind!=='polygon') range(s,'r','半径',.01)
    }
    function topology(id:TopologyId) {
      doc={...applyTopologyToDocument(doc,id,analysis),studioMode:'local-collage',aiPolish:doc.aiPolish}
      zoneIndex=shapeIndex=lineIndex=0
      selected=null
    }
    if(!ai()){
      select(doc.photoClip!,'kind','照片裁切',{'arch-portal':'拱门','twin-disc':'双圆','diagonal-split':'斜切','step-frame':'阶梯框','medallion-oval':'椭圆形',none:'全幅'})
      range(doc.photoClip!,'inset','纸边',.02,.14)
      range(doc.photoClip!,'cutStrength','裁切强度',.1,1)
      toggle(doc.photoClip!,'flipX','镜像裁切')
      const choice={id:doc.topologyId}
      const topo=select(choice,'id','构图拓扑',Object.fromEntries(TOPOLOGY_META.map(t=>[t.id,t.nameZh])),()=>topology(choice.id))
      topo.dataset.testid='topology-select'
      button(row(),'按当前照片智能重排构图',()=>{topology(analysis.recommendedTopology);update(true)})
      range(doc.crop,'scale','竖幅缩放',1,2.5)
      range(doc.crop,'offsetX','平移 X',-.5,.5)
      range(doc.crop,'offsetY','平移 Y',-.5,.5)
      range(doc.crop,'marginTop','上边距',0,.15,.005)
      range(doc.crop,'marginRight','右边距',0,.15,.005)
      range(doc.crop,'marginBottom','下边距',0,.24,.005)
      range(doc.crop,'marginLeft','左边距',0,.15,.005)

      parent=fields[1]!
      const palette=row('palette'), p=doc.palette
      for(const key of Object.keys(inks) as (keyof typeof inks)[]) color(p,key,inks[key],palette)
      const paletteActions=row()
      button(paletteActions,'从原图重新提色',()=>{Object.assign(p,analysis.palette);update(true)})
      button(paletteActions,'轮转主次色',()=>{[p.primary,p.secondary,p.accent]=[p.secondary,p.accent,p.primary];update(true)})
      list(doc.shapes,'shape',shapeIndex,()=>doc.shapes.push({
        ...geometry(),label:'色块 '+(doc.shapes.length+1),kind:'rect',layer:'overprint',
        inkRole:'primary',blendMode:'multiply',opacity:.75,textureBleed:.3,startAngleDeg:0,endAngleDeg:180,rotationDeg:0
      }))
      const s=doc.shapes[shapeIndex]
      if(s) {
        select(s,'layer','层级',{behind:'藏于主体后',overprint:'半透明套印','paper-cutout':'暖白纸切角'},()=>{
          if(s.layer==='behind') s.backdropKey??={enabled:true,targetHex:analysis.skyBackdropHex,tolerance:.34,minLuminance:.25,softness:.1,invert:false}
        })
        select(s,'kind','形状',{circle:'圆形',semicircle:'半圆',rect:'矩形',sector:'扇形',polygon:'斜切','step-corner':'阶梯角'},()=>{
          if(s.kind==='polygon') polygon(s)
          if(s.kind==='step-corner'){s.steps??=3;s.corner??='br'}
        })
        dimensions(s)
        select(s,'inkRole','专色',inks,()=>{delete s.customHex})
        if(s.customHex) color(s,'customHex','自定色')
        select(s,'blendMode','混合',{multiply:'正片叠底',normal:'正常','soft-light':'柔光',screen:'滤色'})
        range(s,'opacity','透明度')
        range(s,'textureBleed','透底纹理')
      }
      parent=fields[2]!
      list(doc.boundaryZones,'boundary',zoneIndex,()=>doc.boundaryZones.push({
        ...geometry(),label:'跨界区 '+(doc.boundaryZones.length+1),shape:'rect',effectMode:'duotone-print',
        targetMode:'color',targetHex:analysis.suggestedBoundaryTargetHex,threshold:.36,crispness:.88,
        invert:false,fillBackdrop:false,backdropInkRole:'primary',backdropOpacity:.8,duotoneLightRole:'paper',
        duotoneDarkRole:'deep',silhouetteInkRole:'paper',strength:1
      }))
      const z=doc.boundaryZones[zoneIndex]
      if(z) {
        select(z,'shape','区域',{rect:'矩形',circle:'圆弧',polygon:'斜切'},()=>{if(z.shape==='polygon') polygon(z)})
        toggle(z,'fillBackdrop','填充专色底')
        if(z.fillBackdrop) {
          select(z,'backdropInkRole','底色',inks)
          range(z,'backdropOpacity','底色浓度')
        }
        select(z,'duotoneLightRole','亮部',inks)
        select(z,'duotoneDarkRole','暗部',inks)
        range(z,'strength','效果强度')
        dimensions(z)
      }

      parent=fields[3]!
      select(doc.paper,'paperPreset','纸张',Object.fromEntries(Object.entries(PAPER_PRESETS).map(([key,v])=>[key,v.labelZh])),
        ()=>{doc.palette.paper=PAPER_PRESETS[doc.paper.paperPreset].hex})
      range(doc.paper,'fiberStrength','棉纸纤维')
      range(doc.paper,'inkGrain','油墨微粒')
      range(doc.paper,'photoFilmTone','胶片光影')
      list(doc.lines,'line',lineIndex,()=>doc.lines.push({
        id:crypto.randomUUID(),enabled:true,label:'细线 '+(doc.lines.length+1),kind:'horizontal',colorRole:'paper',
        widthPx:1.5,opacity:1,dashed:false,x1:.1,y1:.5,x2:.9,y2:.5,r:.25,startAngleDeg:0,endAngleDeg:180,
        rayCount:4,dotRadius:.008,endDots:false
      }))
      const l=doc.lines[lineIndex]
      if(l) {
        select(l,'kind','线型',{arc:'圆弧',vertical:'竖线',horizontal:'横线',diagonal:'斜线','radial-bundle':'放射线','accent-dot':'微点'},()=>{
          if(l.kind==='vertical'){l.x2=l.x1;l.y2=l.y1>.5 ? .1 : .9}
          if(l.kind==='horizontal'){l.y2=l.y1;l.x2=l.x1>.5 ? .1 : .9}
          if(l.kind==='diagonal'){l.x2=l.x1>.5 ? .1 : .9;l.y2=l.y1>.5 ? .1 : .9}
        })
        select(l,'colorRole','线色',{primary:'主色',accent:'点色',deep:'深墨',paper:'纸白'})
        range(l,'widthPx','线宽',.75,4,.05)
        range(l,'opacity','浓度',.15)
        toggle(l,'dashed','虚线')
        toggle(l,'endDots','端头圆点')
        range(l,'dotRadius','点半径',.004,.05,.001)
        if(l.kind==='arc') range(l,'r','圆弧半径',.01)
      }
    }
    parent=fields[4]!
    const t=doc.title
    if(ai()){
      const p=doc.aiPolish!
      select(p,'aspectId','输出画幅',{'2:3':'2:3 · 2000 × 3000','3:4':'3:4 · 1800 × 2400'}).dataset.testid='output-aspect'
      range(p,'frameMargin','暖白纸框',0,.09,.005)
      const footer=range(p,'footerCoverHeight','底栏盖字条',0,.2,.005)
      footer.dataset.testid='footer-cover-slider'
      const overlay=toggle(p,'titleOverlayEnabled','叠加本地标题')
      overlay.dataset.testid='title-overlay-toggle'
      overlay.addEventListener('change',()=>{t.enabled=overlay.checked;selected=null;update()})
      footer.addEventListener('input',()=>{
        if(p.footerCoverHeight>0){
          overlay.checked=p.titleOverlayEnabled=t.enabled=true
          Object.assign(t,{anchorPreset:'custom',align:'center',x:.5,y:Math.min(.96,1-p.footerCoverHeight/2),colorRole:'deep'})
          update()
        }
      })
      toggle(p,'hairlinesOverlayEnabled','叠加瑞士细线')
      range(p,'extraPaperGrain','轻棉纸纹',0,.6)
    }else toggle(t,'enabled','显示标题')
    const title=document.createElement('textarea')
    title.rows=2
    title.dataset.testid='title-input'
    title.setAttribute('aria-label','中英文标题')
    title.value=t.text
    title.oninput=()=>{t.text=title.value=title.value.split('\n').slice(0,2).join('\n');update()}
    parent.append(title)
    toggle(t,'uppercase','自动大写')
    select(t,'fontFamily','字体',{'Space Grotesk':'Space Grotesk',Inter:'Inter'})
    range(t,'fontWeight','字重',300,500,100)
    range(t,'fontSizeNorm','字号',.032,.095,.001)
    range(t,'trackingEm','字距',.02,.32)
    range(t,'lineHeight','行距',.92,1.35)
    select(t,'align','对齐',{left:'左对齐',center:'居中',right:'右对齐'},()=>{
      t.anchorPreset='custom'
      t.x={left:.05,center:.5,right:.95}[t.align]
    })
    select(t,'colorRole','字色',inks)
    select(t,'ruleStyle','边线',{none:'无','flank-lines':'两侧细线',underline:'底线','accent-block':'左侧色块'})
    select(t,'ruleInkRole','边线颜色',inks)
    parent=fields[5]!
    const downloads=row()
    button(downloads,'PNG · 2000×3000',()=>actions.png(2000))
    if(ai())button(downloads,'PNG · 1800×2400',()=>actions.png(1800))
    const files=row()
    button(files,'导出工程 JSON',actions.save)
    button(files,'导入工程 JSON',()=>input('json').click()).id='import'
    const details=document.createElement('details')
    details.innerHTML='<summary>Cooper AI 提示词</summary><textarea aria-label="Cooper AI 提示词" readonly rows="8"></textarea>'
    prompt=details.querySelector('textarea')!
    details.open=promptOpen
    button(details,'复制 AI 提示词',copy)
    parent.append(details)
  }

  function choose(target:DraggableTarget|null,pick=false) {
    selected=target
    mode=pick?'pick':'pointer'
    if(target) {
      const index={shape:1,boundary:2,line:3,title:4}[target.kind]
      sections[index]!.open=true
      if(target.kind==='shape') shapeIndex=doc.shapes.findIndex(s=>s.id===target.id)
      if(target.kind==='boundary') zoneIndex=doc.boundaryZones.findIndex(s=>s.id===target.id)
      if(target.kind==='line') lineIndex=doc.lines.findIndex(s=>s.id===target.id)
    }
    update(true)
  }
  const activeShape=()=>selected?.kind==='shape'?doc.shapes[shapeIndex]:
    selected?.kind==='boundary'?doc.boundaryZones[zoneIndex]:undefined

  function toolbar() {
    for(const name of ['pointer','pick','compare']) el('#'+name).setAttribute('aria-pressed',String(mode===name))
    canvas.className=mode+(ai()&&doc.aiPolish?.aspectId==='3:4'?' portrait':'')
    function scale(name:string,val:number,min:number,max:number,step:number,set:(v:number)=>void) {
      el('.tools b').textContent=name
      Object.assign(size,{min,max,step,value:val})
      el<HTMLOutputElement>('.tools output').value=size.value
      size.oninput=()=>{set(size.valueAsNumber);update()}
    }
    const s=activeShape()
    if(mode==='compare') scale('卷帘',split,0,1,.01,v=>split=v)
    else if(selected?.kind==='title') scale('字号',doc.title.fontSizeNorm,.032,.095,.001,v=>doc.title.fontSizeNorm=v)
    else if(selected?.kind==='line') {
      const l=doc.lines[lineIndex]!
      if(l.kind==='accent-dot') scale('半径',l.dotRadius,.004,.05,.001,v=>l.dotRadius=v)
      else if(l.kind==='arc') scale('半径',l.r,.01,1,.01,v=>l.r=v)
      else scale('线宽',l.widthPx,.75,4,.05,v=>l.widthPx=v)
    } else if(s) {
      const kind='shape' in s?s.shape:s.kind
      if(kind==='polygon'&&s.points) {
        const points=s.points, xs=points.map(p=>p.x), left=Math.min(...xs)
        const w=Math.max(...xs)-left
        scale('宽度',w,.01,1-left,.005,v=>{for(const p of points) p.x=clamp(left+(p.x-left)*v/(w||1))})
      } else if(kind==='rect'||kind==='step-corner') scale('宽度',s.w,.01,1,.005,v=>s.w=v)
      else scale('半径',s.r,.01,1,.005,v=>s.r=v)
    } else if(ai()) scale('纸框',doc.aiPolish!.frameMargin,0,.09,.005,v=>doc.aiPolish!.frameMargin=v)
    else scale('取景',doc.crop.scale,1,2.5,.01,v=>doc.crop.scale=v)
  }
  size.onchange=controls
  canvas.onwheel=e=>{
    if(!doc) return
    e.preventDefault()
    if(e.deltaY>0) size.stepDown(2)
    else size.stepUp(2)
    size.dispatchEvent(new Event('input'))
    controls()
  }
  function position(e:PointerEvent) {
    const b=canvas.getBoundingClientRect()
    return {x:clamp((e.clientX-b.left)/b.width),y:clamp((e.clientY-b.top)/b.height)}
  }
  let drag:{id:number,x:number,y:number}|undefined
  canvas.onpointerdown=e=>{
    if(!doc||!e.isPrimary) return
    const {x,y}=position(e)
    if(mode==='pick') {
      if(ai()){
        const rgb=canvas.getContext('2d')!.getImageData(Math.min(canvas.width-1,x*canvas.width),Math.min(canvas.height-1,y*canvas.height),1,1).data
        doc.palette.deep='#'+Array.from(rgb.slice(0,3),n=>n.toString(16).padStart(2,'0')).join('')
        doc.title.colorRole='deep'
        mode='pointer'
        update(true)
        status('已采集标题墨色 '+doc.palette.deep)
        return
      }
      const s=doc.shapes[shapeIndex], z=doc.boundaryZones[zoneIndex]
      const hex=samplePosterSourceHex(image,doc,x,y)
      if(selected?.kind==='shape'&&s&&s.layer==='behind'&&s.backdropKey) {
        s.backdropKey.enabled=true
        s.backdropKey.targetHex=hex
      } else if(z) {
        doc.palette[z.duotoneDarkRole]=hex
        z.targetHex=hex
        z.targetMode='color'
        selected={kind:'boundary',id:z.id}
      } else return status('请先新增跨界区或选择背景色块')
      mode='pointer'
      update(true)
      status('已采集原图靶色 '+hex)
      return
    }
    drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    canvas.setPointerCapture(e.pointerId)
    if(mode==='compare'){split=x;update()}
    else choose(hitTestPosterElement(doc,x,y,Boolean(ai()&&artwork())))
  }
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId||!canvas.hasPointerCapture(e.pointerId)) return
    const {x}=position(e)
    const b=canvas.getBoundingClientRect()
    const dx=(e.clientX-drag.x)/b.width, dy=(e.clientY-drag.y)/b.height
    drag.x=e.clientX
    drag.y=e.clientY
    function shift(d:number,values:number[]) {return clamp(d,-Math.min(...values),1-Math.max(...values))}
    const s=activeShape()
    if(mode==='compare') split=x
    else if(s) {
      if(('shape' in s?s.shape:s.kind)==='polygon'&&s.points) {
        const mx=shift(dx,s.points.map(p=>p.x)), my=shift(dy,s.points.map(p=>p.y))
        for(const p of s.points){p.x+=mx;p.y+=my}
        s.x=clamp(s.x+mx);s.y=clamp(s.y+my)
      } else {s.x=clamp(s.x+dx);s.y=clamp(s.y+dy)}
    } else if(selected?.kind==='line') {
      const l=doc.lines[lineIndex]!
      if(l.kind==='arc'||l.kind==='accent-dot') {
        l.x1=clamp(l.x1+dx);l.y1=clamp(l.y1+dy)
      } else {
        const mx=shift(dx,[l.x1,l.x2]), my=shift(dy,[l.y1,l.y2])
        l.x1+=mx;l.x2+=mx;l.y1+=my;l.y2+=my
      }
    } else if(selected?.kind==='title') {
      doc.title.anchorPreset='custom'
      doc.title.x=clamp(doc.title.x+dx);doc.title.y=clamp(doc.title.y+dy)
    } else {
      if(ai())return
      doc.crop.offsetX=clamp(doc.crop.offsetX+dx,-.5,.5)
      doc.crop.offsetY=clamp(doc.crop.offsetY+dy,-.5,.5)
    }
    update()
  }
  canvas.onlostpointercapture=e=>{
    if(drag?.id===e.pointerId){drag=undefined;controls()}
  }
  refreshDeprecationNotice()
  return {
    bridge,
    progress,
    addCandidates,
    setSvgResult,
    clearSvgResult,
    getSvgState: () => ({
      active: svgViewActive,
      svgText: serializeCleanSvg(),
      textNodes: svgTextElements.map((t, index) => ({ index, text: (t.textContent || '').trim() })),
      strippedCount: svgStrippedCount,
      warningCode: svgWarningCode,
    }),
    artwork,
    getVersions:()=>[...versions.slice(active),...versions.slice(0,active)],
    setDocument,
    status,
    getStatus,
    getDocument:()=>structuredClone(doc),
    getImage:()=>image,
  }
}
