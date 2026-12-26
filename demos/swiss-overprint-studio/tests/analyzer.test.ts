import { describe, expect, it } from 'vitest'
import { analyzeImagePixels, generateAutoPosterDocument, hexToRgb, oklabDistance, rgbToHex, rgbToOklab } from '../src/analyzer'
import { applyTopologyToDocument, buildGflowCooperPrompt, buildGflowSvgPrompt, BUILTIN_SAMPLES, createBuiltinSampleDocument, generateCooperPrompt, TOPOLOGY_META } from '../src/presets'
import { clonePosterDocument, DEFAULT_AI_POLISH, DEFAULT_AI_SETTINGS, DEFAULT_PHOTO_CLIP, getExportDimensions, isValidHex, resolveInkColor, validatePosterDocument, type PosterPalette } from '../src/types'

function landscape() {
  const rgba = new Uint8ClampedArray(240*360*4)
  for (let y=0;y<360;y++) for (let x=0;x<240;x++) {
    const rgb = y<120 ? [79,151,215] : y>270 ? [232,181,59] : x<95 ? [58,126,68] : [187,52,31]
    rgba.set([...rgb,255],4*(240*y+x))
  }
  return analyzeImagePixels(rgba,240,360)
}

const lab = (hex:string) => rgbToOklab(...hexToRgb(hex))
function checkPalette(p:PosterPalette) {
  expect(Object.values(p).every(isValidHex)).toBe(true)
  expect(new Set(Object.values(p)).size).toBe(5)
  expect(lab(p.primary)[0]).toBeGreaterThanOrEqual(.36)
  expect(lab(p.primary)[0]).toBeLessThanOrEqual(.72)
  expect(lab(p.deep)[0]).toBeLessThanOrEqual(.24)
  expect(oklabDistance(lab(p.primary),lab(p.secondary))).toBeGreaterThanOrEqual(.14)
}

describe('offline analysis',()=>{
  it('matches OKLab reference red and converts RGB triplets',()=>{
    const red=rgbToOklab(255,0,0)
    expect(red[0]).toBeCloseTo(.62795536,7)
    expect(red[1]).toBeCloseTo(.22486306,7)
    expect(red[2]).toBeCloseTo(.12584630,7)
    expect(rgbToHex(...hexToRgb('#0abcde'))).toBe('#0ABCDE')
  })
  it('extracts stable landscape inks, sky and horizontal structure',()=>{
    const a=landscape()
    expect(a).toEqual(landscape())
    checkPalette(a.palette)
    expect(a.skyCoverage).toBeGreaterThan(.4)
    expect(a.skyBackdropHex).toBe('#4F97D7')
    expect(a.dominantAngleDeg).toBe(0)
    expect(TOPOLOGY_META.map(t=>t.id)).toContain(a.recommendedTopology)
    expect(isValidHex(a.suggestedBoundaryTargetHex)).toBe(true)
    for (const point of [a.focalPoint,a.suggestedBoundaryAnchor]) {
      for (const n of Object.values(point)) expect(n>=0 && n<=1).toBe(true)
    }
  })
  it('completes grayscale, transparent and monochrome palettes',()=>{
    for (const color of ['#808080','#000000','#FFFFFF','#00FF00','#FF0000','#0000FF']) {
      const pixels=new Uint8ClampedArray([...hexToRgb(color),255])
      checkPalette(analyzeImagePixels(pixels,1,1).palette)
    }
    checkPalette(analyzeImagePixels(new Uint8ClampedArray(64),4,4).palette)
  })
  it('rejects incomplete buffers and invalid dimensions',()=>{
    for (const [w,h] of [[0,1],[1,-1],[1,2],[NaN,1],[.5,1]]) {
      expect(()=>analyzeImagePixels(new Uint8ClampedArray(4),w,h)).toThrow('[ANALYZER_INVALID_INPUT]')
    }
  })
})

describe('poster recipes',()=>{
  it('validates four independent samples and all 24 topology changes',()=>{
    expect(BUILTIN_SAMPLES).toHaveLength(4)
    expect(TOPOLOGY_META).toHaveLength(6)
    const a=landscape()
    for (const sample of BUILTIN_SAMPLES) {
      const doc=createBuiltinSampleDocument(sample.id)
      expect(validatePosterDocument(doc).ok).toBe(true)
      expect(doc.title.text).toBe(sample.titleEn)
      expect(doc.topologyId).toBe(sample.defaultTopology)
      const original=clonePosterDocument(doc)
      for (const topology of TOPOLOGY_META) {
        const next=applyTopologyToDocument(doc,topology.id,a)
        expect(validatePosterDocument(next).ok).toBe(true)
        expect(next.palette).toEqual(doc.palette)
        expect(next.title.text).toBe(doc.title.text)
        expect(next.title.anchorPreset).toBe(a.quietCorner)
        expect(next.boundaryZones[0].targetHex).toBe(a.suggestedBoundaryTargetHex)
        expect(next.title).toMatchObject({fontWeight:400,trackingEm:.20,fontSizeNorm:.045})
        expect(next.photoClip?.kind).not.toBe('none')
        expect(next.boundaryZones.map(z=>z.effectMode)).toEqual(['duotone-print'])
        for (const shape of next.shapes) {
          expect(shape.layer).toBe('overprint')
          expect(shape.opacity).toBeGreaterThanOrEqual(.42)
          expect(shape.opacity).toBeLessThanOrEqual(.62)
          expect(shape.textureBleed).toBeGreaterThanOrEqual(.55)
          expect(shape.textureBleed).toBeLessThanOrEqual(.75)
        }
      }
      expect(doc).toEqual(original)
    }
  })
  it('pairs the four artwork keys and creates independent v2 settings',()=>{
    const clips={'bridge-maples':'arch-portal','window-cat':'step-frame','ginkgo-eaves':'diagonal-split','alpine-steeple':'twin-disc'}
    for (const sample of BUILTIN_SAMPLES) {
      expect(sample.assetKey).toBe(sample.id)
      expect(sample.aiAssetKey).toBe(sample.id+'-ai')
      const doc=createBuiltinSampleDocument(sample.id)
      expect(doc).toMatchObject({schemaVersion:'2.0.0',studioMode:'ai-studio',aiPolish:DEFAULT_AI_POLISH,
        photoClip:{kind:clips[sample.id]},title:{fontWeight:400,fontSizeNorm:.045,trackingEm:.20}})
      expect(doc.aiPolish).not.toBe(DEFAULT_AI_POLISH)
      expect(doc.photoClip).not.toBe(DEFAULT_PHOTO_CLIP)
      doc.studioMode='local-collage'
      doc.aiPolish!.aspectId='3:4'
      expect(applyTopologyToDocument(doc,'axial-medallion')).toMatchObject({studioMode:'local-collage',aiPolish:{aspectId:'3:4'}})
    }
    expect(getExportDimensions('2:3')).toEqual({width:2000,height:3000})
    expect(getExportDimensions('3:4')).toEqual({width:1800,height:2400})
  })
  it('accepts legacy recipes without v2 fields and validates optional blocks on either version',()=>{
    const {studioMode,aiPolish,photoClip,...legacy}=createBuiltinSampleDocument('bridge-maples')
    for (const schemaVersion of ['1.0.0','2.0.0']) {
      const doc={...legacy,schemaVersion}
      expect(validatePosterDocument({...doc,title:{...doc.title,fontWeight:700}}).ok).toBe(true)
      expect(validatePosterDocument({...doc,studioMode,photoClip,aiPolish:{...aiPolish,frameMargin:.15,footerCoverHeight:.28}}).ok).toBe(true)
      for (const change of [
        {studioMode:'studio'}, {aiPolish:null}, {photoClip:[]},
        ...[{kind:'oval'},{inset:.019},{inset:.141},{cutStrength:0},{cutStrength:1.1},{flipX:1}]
          .map(value=>({photoClip:{...photoClip,...value}})),
        ...[{aspectId:'1:1'},{frameMargin:-.01},{frameMargin:.151},{footerCoverHeight:-1},{footerCoverHeight:.281},
          {extraPaperGrain:NaN},{extraPaperGrain:.61},{titleOverlayEnabled:null},{hairlinesOverlayEnabled:1}]
          .map(value=>({aiPolish:{...aiPolish,...value}}))
      ]) expect(validatePosterDocument({...doc,...change}).ok).toBe(false)
    }
  })
  it('switches the final Cooper section, preserves all six sections and trims overrides',()=>{
    const doc=createBuiltinSampleDocument('alpine-steeple')
    const a=landscape()
    const settings={...DEFAULT_AI_SETTINGS,customTitleHint:'  SILENT HARBOR  ',customNotes:'  保留松林倒影。  '}
    const prompt=buildGflowCooperPrompt(doc,settings,a)
    const clean=buildGflowCooperPrompt(doc,{...settings,noEmbeddedText:true},a)
    expect(generateCooperPrompt(doc,a)).toBe(buildGflowCooperPrompt(doc,DEFAULT_AI_SETTINGS,a))
    expect(buildGflowCooperPrompt(doc,{...settings,customTitleHint:'   '})).toContain('“STEEPLE AND SNOW”')
    expect(prompt).toContain('“SILENT HARBOR”')
    expect(prompt).toContain('纤细优雅的现代几何无衬线字体（Light/Regular 细体 + 宽字距），与画面边线对齐')
    expect(prompt).not.toContain('STEEPLE AND SNOW')
    expect(clean.split('\n\n')).toHaveLength(6)
    expect(clean.split('\n\n').slice(0,5)).toEqual(prompt.split('\n\n').slice(0,5))
    expect(clean).toContain('【完成印刷与排版】在自然形成的暖白纸留白区保持完全纯净空白，不要渲染任何文字、字母或编号，以便后期独立排版。')
    expect(clean).not.toMatch(/SILENT HARBOR|STEEPLE AND SNOW|英文标题/)
    expect(DEFAULT_AI_SETTINGS).toMatchObject({model:'nano3',aspect:'2:3',thinkingLevel:'medium',count:1})
    for (const token of ['2:3','保留松林倒影。','仅作风格参考',...Object.values(doc.palette),...Object.values(a.palette)]) expect(clean).toContain(token)
    const svgPrompt=buildGflowSvgPrompt(doc,settings,a)
    expect(svgPrompt).toContain('SVG')
    expect(svgPrompt).toContain('“SILENT HARBOR”')
    expect(svgPrompt).toContain(doc.palette.primary)
    expect(buildGflowSvgPrompt(doc,{...settings,noEmbeddedText:true},a)).not.toContain('SILENT HARBOR')
  })
  it('builds an upload recipe and binds all six prompt sections to it',()=>{
    const a=landscape()
    const doc=generateAutoPosterDocument(a,{sourceName:'summer.png',titleText:'SUMMER LIGHT',paperPreset:'sand-litho'})
    expect(doc.sampleId).toBeUndefined()
    expect(doc).toMatchObject({schemaVersion:'2.0.0',studioMode:'ai-studio',title:{fontWeight:400,trackingEm:.2}})
    expect(doc.topologyId).toBe(a.recommendedTopology)
    expect(doc.palette.paper).toBe('#E8DAC2')
    expect(validatePosterDocument(doc).ok).toBe(true)
    const prompt=generateCooperPrompt(doc,a)
    expect(prompt.split('\n\n')).toHaveLength(6)
    for (const token of ['Cooper','瑞士现代主义','跨界材质突变','SUMMER LIGHT',doc.topologyId,
      doc.boundaryZones[0].effectMode,...Object.values(doc.palette)]) expect(prompt).toContain(token)
  })
  it('reports invalid schema, missing blocks, hex, opacity, scale and polygon points',()=>{
    const doc=createBuiltinSampleDocument('ginkgo-eaves')
    for (const change of [
      {schemaVersion:'2'}, {paper:null}, {title:undefined}, {palette:{...doc.palette,deep:'#fff'}},
      {shapes:[{...doc.shapes[0],opacity:1.1}]}, {lines:[{...doc.lines[0],opacity:-1}]},
      {boundaryZones:[{...doc.boundaryZones[0],targetHex:'zzzzzz'}]},
      {shapes:[{...doc.shapes[1],points:[]}]}, ...[.49,4.1,NaN].map(scale=>({crop:{...doc.crop,scale}}))
    ]) {
      const result=validatePosterDocument({...doc,...change})
      expect(result.ok).toBe(false)
      expect(result.errors.length).toBeGreaterThan(0)
    }
  })
  it('keeps advisories nonblocking and resolves custom inks',()=>{
    const doc=createBuiltinSampleDocument('window-cat')
    doc.title.text='A'.repeat(27)
    doc.shapes.forEach(s=>s.enabled=false)
    const result=validatePosterDocument(doc)
    expect(result.ok).toBe(true)
    expect(result.advisories).toHaveLength(2)
    expect(resolveInkColor(doc.palette,'deep','#123456')).toBe('#123456')
    expect(resolveInkColor(doc.palette,'deep','red')).toBe(doc.palette.deep)
  })
})
