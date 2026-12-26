import {
  clonePosterDocument, SCHEMA_VERSION, DEFAULT_AI_POLISH, DEFAULT_AI_SETTINGS, DEFAULT_PHOTO_CLIP,
  type AiGenerationSettings, type GflowAspectId, type GflowModelId, type GflowThinkingLevel,
  type PhotoClipConfig, type BuiltinSample, type BuiltinSampleId, type PosterDocument,
  type TopologyId, type OverprintShape, type BoundaryZone, type ConstructionLine, type ImageAnalysisResult,
  type InkRole, type PosterPalette, type TitleSpec
} from './types'

export const GFLOW_MODEL_OPTIONS: readonly {
  id: GflowModelId
  labelZh: string
  deprecated?: boolean
  deprecationNoteZh?: string
}[] = [
  { id: 'nano3', labelZh: 'Nano Banana 3 · 推荐' },
  { id: 'nano2', labelZh: 'Nano Banana 2.1' },
  { id: 'nano2-lite', labelZh: 'Nano Banana 2 · 极速轻享' },
  {
    id: 'nano-pro',
    labelZh: 'Nano Banana Pro（将于 2026-12-22 退役）',
    deprecated: true,
    deprecationNoteZh: 'Nano Banana Pro 将于 2026-12-22 退役，建议默认使用 Nano Banana 3。',
  },
]

export const GFLOW_ASPECT_OPTIONS: readonly { id: GflowAspectId; labelZh: string }[] = [
  { id: '2:3', labelZh: '2:3 · 原生海报' },
  { id: '3:4', labelZh: '3:4 · 竖幅' },
  { id: '9:16', labelZh: '9:16 · 长竖幅' },
  { id: '1:1', labelZh: '1:1 · 方幅' },
  { id: '4:3', labelZh: '4:3 · 横幅' },
]

export const GFLOW_THINKING_OPTIONS: readonly { id: GflowThinkingLevel; labelZh: string }[] = [
  { id: 'low', labelZh: '低 · 快速响应' },
  { id: 'medium', labelZh: '中 · 平衡（默认）' },
  { id: 'high', labelZh: '高 · 深度构图' },
]

export const TOPOLOGY_META: readonly {id:TopologyId; nameZh:string; nameEn:string; descZh:string}[] = [
  {id:'arch-disc',nameZh:'拱圆套印',nameEn:'Arch & Disc',descZh:'拱形纸窗内的朱红圆盘切过枝叶，窄金带穿过水面。'},
  {id:'fenestration-step',nameZh:'窗框折阶',nameEn:'Stepped Window',descZh:'两层直角色块框住主体，右上阶梯留白。'},
  {id:'diagonal-fan',nameZh:'折扇斜切',nameEn:'Diagonal Fan',descZh:'扇面自右侧展开，斜线顺势延伸到纸边。'},
  {id:'twin-orb-horizon',nameZh:'双圆叙事',nameEn:'Twin Orb Horizon',descZh:'双圆在天际线交叠，水平线牵引倒影。'},
  {id:'stepped-waterline',nameZh:'水岸阶梯',nameEn:'Stepped Waterline',descZh:'水平长条与岸边短阶相接，突出水岸层次。'},
  {id:'axial-medallion',nameZh:'中心构图',nameEn:'Axial Medallion',descZh:'中轴贯穿圆章，双侧窄条平衡中央主体。'}
]

function sample(id:BuiltinSampleId,nameZh:string,titleEn:string,subtitleZh:string,defaultTopology:TopologyId,recommendedPromptHint:string):BuiltinSample {
  return {id,nameZh,titleEn,subtitleZh,assetKey:id,aiAssetKey:id+'-ai',defaultTopology,recommendedPromptHint}
}
export const BUILTIN_SAMPLES:readonly BuiltinSample[]=[
  sample('bridge-maples','枫下石桥','UNDER THE ARCH','江南石拱桥与游船','arch-disc','让枫叶越过半圆，桥洞与水纹保持清晰。'),
  sample('window-cat','窗前黑猫','THE WINDOW WATCH','青漆古窗与红果','fenestration-step','避开黑猫的面部和琥珀眼，保留红果枝条。'),
  sample('ginkgo-eaves','银杏飞檐','GINKGO EAVES','金叶与红墙古阁','diagonal-fan','让天空版藏在飞檐之后，银杏梢转为双色版画。'),
  sample('alpine-steeple','雪山尖塔','STEEPLE\nAND SNOW','湖面倒影与秋林','twin-orb-horizon','太阳藏在尖塔之后，保留湖面松林倒影。')
]

function palette(primary:string,secondary:string,accent:string,deep:string,paper='#F7F1E5'):PosterPalette {
  return {primary,secondary,accent,deep,paper}
}
const palettes:Record<BuiltinSampleId,PosterPalette>={
  'bridge-maples':palette('#A83220','#24585D','#C98A2E','#1F1C19'),
  'window-cat':palette('#BA2E1E','#2B6E68','#DF8B1C','#201D1A'),
  'ginkgo-eaves':palette('#E6B92B','#5D8A7D','#B74128','#24201B'),
  'alpine-steeple':palette('#D96B34','#5B8498','#27596B','#26231E')
}

function shape(id:string,label:string,kind:OverprintShape['kind'],inkRole:InkRole,x:number,y:number,opacity:number,extra:Partial<OverprintShape>):OverprintShape {
  return {id,label,kind,inkRole,x,y,opacity,enabled:true,layer:'overprint',blendMode:'multiply',textureBleed:.66,
    w:0,h:0,r:0,startAngleDeg:0,endAngleDeg:360,rotationDeg:0,...extra}
}
function rect(id:string,label:string,role:InkRole,x:number,y:number,w:number,h:number,opacity:number,extra:Partial<OverprintShape>={}) {
  return shape(id,label,'rect',role,x,y,opacity,{w,h,...extra})
}
function polygon(id:string,label:string,role:InkRole,coords:[number,number][],opacity:number,extra:Partial<OverprintShape>={}) {
  const xs=coords.map(p=>p[0]), ys=coords.map(p=>p[1])
  const x=Math.min(...xs), y=Math.min(...ys)
  return shape(id,label,'polygon',role,x,y,opacity,{w:Math.max(...xs)-x,h:Math.max(...ys)-y,
    points:coords.map(([x,y])=>({x,y})),...extra})
}
function zone(label:string,x:number,y:number,w:number,h:number,targetHex:string,extra:Partial<BoundaryZone>={}):BoundaryZone {
  return {id:'crossing',label,x,y,w,h,targetHex,threshold:.5,crispness:.65,enabled:true,shape:'rect',r:0,
    effectMode:'duotone-print',targetMode:'color',invert:false,fillBackdrop:false,backdropInkRole:'primary',
    backdropOpacity:.6,duotoneLightRole:'paper',duotoneDarkRole:'secondary',silhouetteInkRole:'paper',strength:.94,...extra}
}
function line(id:string,label:string,kind:ConstructionLine['kind'],x1:number,y1:number,x2:number,y2:number,extra:Partial<ConstructionLine>={}):ConstructionLine {
  return {id,label,kind,x1,y1,x2,y2,enabled:true,colorRole:'paper',widthPx:1.1,opacity:.8,dashed:false,
    r:0,startAngleDeg:0,endAngleDeg:360,rayCount:4,dotRadius:.006,endDots:false,...extra}
}
const vertical=(x:number,y1=.04,y2=.88)=>line('v'+x,'垂直轴','vertical',x,y1,x,y2)
const horizontal=(y:number,x1=.04,x2=.96)=>line('h'+y,'水平轴','horizontal',x1,y,x2,y)
const arc=(x:number,y:number,r:number,startAngleDeg:number,endAngleDeg:number)=>
  line('arc','延伸圆弧','arc',x,y,x,y,{r,startAngleDeg,endAngleDeg})

function layout(id:TopologyId, colors:PosterPalette) {
  let shapes:OverprintShape[], lines:ConstructionLine[], crossing:BoundaryZone
  const clip:PhotoClipConfig={...DEFAULT_PHOTO_CLIP}
  const title:Partial<TitleSpec>={x:.05,align:'left',anchorPreset:'bottom-left',fontSizeNorm:.045,
    trackingEm:.20,fontWeight:400,ruleStyle:'none'}
  switch(id) {
    case 'arch-disc':
      shapes=[
        shape('arch','朱砂半圆','semicircle','primary',.38,.225,.54,{r:.32,startAngleDeg:-90,endAngleDeg:90}),
        rect('water','松石水面','secondary',0,.67,.38,.33,.58,{blendMode:'normal'}),
        rect('band','琥珀光带','accent',.38,.67,.62,.054,.55,{blendMode:'normal'})
      ]
      crossing=zone('枫枝朱砂版',.38,.225,0,0,colors.primary,{shape:'circle',r:.32,duotoneDarkRole:'primary',strength:.88})
      lines=[arc(.38,.225,.352,-90,126),vertical(.38,.04,.9),horizontal(.67)]
      break
    case 'fenestration-step':
      clip.kind='step-frame'
      shapes=[
        rect('wall','朱红墙面','primary',.735,0,.265,.72,.49,{blendMode:'normal'}),
        rect('frame','青漆窗棂','secondary',0,0,.19,1,.55),
        rect('sill','青漆窗台','secondary',.19,.72,.545,.28,.52)
      ]
      crossing=zone('窗棂与果枝',.52,0,.215,.72,colors.primary)
      lines=[vertical(.19,.04,.9),vertical(.735,.3,.9),horizontal(.72),
        line('dot','琥珀圆点','accent-dot',.845,.11,.845,.11,{dotRadius:.033,colorRole:'accent',opacity:1})]
      Object.assign(title,{x:.11,ruleStyle:'accent-block'})
      break
    case 'diagonal-fan':
      clip.kind='diagonal-split'
      shapes=[
        shape('fan','银杏扇面','sector','primary',.83,.48,.48,{r:.57,startAngleDeg:204,endAngleDeg:266,blendMode:'normal'}),
        polygon('slope','青瓷斜面','secondary',[[0,.68],[1,.28],[1,.39],[0,.79]],.53)
      ]
      crossing=zone('银杏石版',.13,.22,0,0,colors.primary,{shape:'circle',r:.41,duotoneDarkRole:'accent',duotoneLightRole:'primary',strength:.84})
      lines=[line('eaves','飞檐斜线','diagonal',.04,.664,.96,.296),arc(.13,.22,.45,-25,74),vertical(.83,.32,.9)]
      break
    case 'twin-orb-horizon':
      clip.kind='twin-disc'
      clip.inset=.028
      shapes=[
        shape('glacier','冰川圆盘','circle','secondary',.25,.25,.46,{r:.36}),
        shape('sun','山间暖阳','circle','primary',.63,.187,.62,{r:.157,blendMode:'normal',textureBleed:.56}),
        polygon('lake','深湖斜面','accent',[[0,.518],[.63,.518],[0,.91]],.49)
      ]
      crossing=zone('松林倒影',0,.518,1,.482,colors.deep,{duotoneDarkRole:'accent',strength:.82})
      lines=[vertical(.63,.06,.84),horizontal(.518),arc(.63,.187,.183,-162,48)]
      Object.assign(title,{x:.5,align:'center',anchorPreset:'bottom-center',ruleStyle:'flank-lines'})
      break
    case 'stepped-waterline':
      clip.kind='step-frame'
      clip.flipX=true
      clip.cutStrength=.76
      shapes=[
        rect('tide','潮线','primary',0,.58,1,.075,.52),
        shape('steps','退潮石阶','step-corner','secondary',0,.655,.56,{w:.61,h:.26,steps:4,corner:'bl'}),
        rect('pier','岸标','accent',.78,.48,.045,.42,.59,{blendMode:'normal'})
      ]
      crossing=zone('岸线石版',.61,.655,.39,.345,colors.deep,{duotoneDarkRole:'deep'})
      lines=[horizontal(.58),horizontal(.655,.38,.96),vertical(.78,.39,.9)]
      title.ruleStyle='underline'
      break
    case 'axial-medallion':
      clip.kind='medallion-oval'
      clip.inset=.02
      clip.cutStrength=.2
      shapes=[
        shape('seal','中轴圆章','circle','primary',.5,.45,.45,{r:.405,blendMode:'soft-light'}),
        rect('left','左翼','secondary',0,.25,.18,.5,.56),
        rect('right','右翼','accent',.82,.25,.18,.5,.52)
      ]
      crossing=zone('圆章边缘',.82,.56,0,0,colors.primary,{shape:'circle',r:.21,duotoneDarkRole:'primary'})
      lines=[arc(.5,.45,.405,0,360),vertical(.5,.04,.16),horizontal(.79,.21,.79)]
      Object.assign(title,{align:'center',anchorPreset:'bottom-center',x:.5,ruleStyle:'flank-lines'})
      break
  }
  return {shapes,lines,crossing,clip,title}
}

export function createBuiltinSampleDocument(sampleId:BuiltinSampleId):PosterDocument {
  const sample=BUILTIN_SAMPLES.find(s=>s.id===sampleId)
  if (!sample) throw new Error('[UNKNOWN_SAMPLE]')
  return applyTopologyToDocument({
    schemaVersion:SCHEMA_VERSION,id:'sample-'+sampleId,sampleId,sourceName:sample.assetKey+'.jpg',
    topologyId:sample.defaultTopology,palette:{...palettes[sampleId]},
    crop:{scale:1,offsetX:0,offsetY:0,marginTop:0,marginRight:0,marginLeft:0,marginBottom:.1},
    shapes:[],boundaryZones:[],lines:[],
    paper:{paperPreset:'ivory-gallery',fiberStrength:.28,inkGrain:.19,photoFilmTone:.21,edgeCrispness:.85},
    title:{enabled:true,text:sample.titleEn,uppercase:true,fontFamily:'Space Grotesk',fontWeight:400,fontSizeNorm:.045,
      trackingEm:.20,lineHeight:1.12,align:'left',anchorPreset:'bottom-left',x:.05,y:.96,
      colorRole:'deep',ruleStyle:'none',ruleInkRole:'primary'}
  },sample.defaultTopology)
}

export function applyTopologyToDocument(doc:PosterDocument,topologyId:TopologyId,analysis?:ImageAnalysisResult|null):PosterDocument {
  const next=clonePosterDocument(doc)
  const design=layout(topologyId,next.palette)
  next.studioMode ??= 'ai-studio'
  next.aiPolish ??= {...DEFAULT_AI_POLISH}
  next.topologyId=topologyId
  next.photoClip=design.clip
  next.shapes=design.shapes
  next.lines=design.lines
  next.boundaryZones=[design.crossing]
  const title=Object.assign(next.title,design.title)
  if (analysis) {
    design.crossing.targetHex=analysis.suggestedBoundaryTargetHex
    const corner=analysis.quietCorner==='custom'?'bottom-left':analysis.quietCorner
    title.anchorPreset=corner
    title.align=corner.endsWith('right')?'right':corner.endsWith('center')?'center':'left'
    title.x=title.align==='right' ? .95 : title.align==='center' ? .5 : title.ruleStyle==='accent-block' ? .11 : .05
  }
  const top=title.anchorPreset.startsWith('top')
  const multiline=title.text.includes('\n')
  const band=multiline && topologyId!=='axial-medallion' ? .121 : .1
  // The oval needs its full width even with the analyzer's legacy 3% side margins.
  if (topologyId==='axial-medallion') {
    next.crop.marginLeft=Math.min(next.crop.marginLeft,design.clip.inset)
    next.crop.marginRight=Math.min(next.crop.marginRight,design.clip.inset)
  }
  next.crop.marginTop=top?band:0
  next.crop.marginBottom=top?0:band
  title.y=(top?0:1-band)+band/2+.011-(multiline ? .017 : 0)
  return next
}

export function buildGflowCooperPrompt(doc:PosterDocument,settings:AiGenerationSettings,analysis?:ImageAnalysisResult|null):string {
  const meta=TOPOLOGY_META.find(m=>m.id===doc.topologyId)!
  const p=doc.palette
  const hint=BUILTIN_SAMPLES.find(s=>s.id===doc.sampleId)?.recommendedPromptHint ?? ''
  const title=settings.customTitleHint.trim() || doc.title.text.replace(/\n/g,' ')
  const extracted=analysis ? Object.values(analysis.palette).filter(color=>!Object.values(p).includes(color)) : []
  const suggestions=extracted.length ? '原片提取的补充专色建议为 '+extracted.join('、')+'。' : ''
  const type=settings.noEmbeddedText
    ? '在自然形成的暖白纸留白区保持完全纯净空白，不要渲染任何文字、字母或编号，以便后期独立排版。'
    : '只排英文标题 “'+title+'”，逐字准确，使用纤细优雅的现代几何无衬线字体（Light/Regular 细体 + 宽字距），与画面边线对齐。禁止额外文案或标志。'
  const zones=doc.boundaryZones.filter(z=>z.enabled).map(z=>
    z.label+'（'+z.effectMode+'，'+({'paper-knockout':'暖白纸镂空','duotone-print':'双色版画','flat-silhouette':'平涂剪影'})[z.effectMode]+'）')
  const notes=settings.customNotes.trim().replace(/\r?\n+/g,' ')
  return [
    '01  【Cooper · Swiss Modernism】以原照片为唯一摄影底版，创作 '+settings.aspect+' 瑞士现代主义旅行海报，融合二十世纪中叶平面设计与实验摄影拼贴。保留主体比例、透视和真实细节。'+hint+(notes?' 补充要求：'+notes:''),
    '02  【提炼构图】'+meta.nameZh+' / '+meta.nameEn+' ('+meta.id+')。'+meta.descZh+
      '从画面中的主要曲线、斜面与轴线生长出两三个大几何形，让摄影边缘自然过渡为大片暖白纸，避免等宽四边框。'+
      (analysis?'顺应 '+analysis.dominantAngleDeg+'° 主边缘，保护焦点 ('+analysis.focalPoint.x.toFixed(2)+', '+analysis.focalPoint.y.toFixed(2)+')。':''),
    '03  【专色套印】主墨 '+p.primary+'，副墨 '+p.secondary+'，点色 '+p.accent+'，炭墨 '+p.deep+'，纸白 '+p.paper+'。'+suggestions+'以上仅作风格参考，保留原图自然色彩。让远景色版藏在主体之后，沿遮挡关系精确收边，前景清透套印透出摄影纹理。',
    '04  【跨界材质突变】'+(zones.length?zones.join('，')+'。枝叶、倒影或建筑细部跨越几何边界时由实拍转为版画，位置和轮廓严丝合缝，保持细枝连贯，避免碎点、白斑和锯齿。':'保持摄影轮廓原貌，关闭局部突变。'),
    '05  【延伸几何网格】顺应原景结构，用极细圆弧、对齐线和微点接续几何边缘，疏密有别，留出呼吸空间，避开主体面部。',
    '06  【完成印刷与排版】'+type+'哑光棉纸、细纤维与轻微丝网油墨颗粒，边缘精确锐利，摄影暗部通透。输出满幅平面成稿，避免做旧滤镜、立体样机、投影和水印。'
  ].join('\n\n')
}

export function generateCooperPrompt(doc:PosterDocument,analysis?:ImageAnalysisResult|null):string {
  return buildGflowCooperPrompt(doc,DEFAULT_AI_SETTINGS,analysis)
}

export function buildGflowSvgPrompt(doc:PosterDocument,settings:AiGenerationSettings,analysis?:ImageAnalysisResult|null):string {
  const meta=TOPOLOGY_META.find(m=>m.id===doc.topologyId)!
  const p=doc.palette
  const title=settings.customTitleHint.trim() || doc.title.text.replace(/\n/g,' ')
  const notes=settings.customNotes.trim().replace(/\r?\n+/g,' ')
  const typeInstruction=settings.noEmbeddedText
    ? '留白区保持干净无字，仅输出结构化背景、主体、色块与辅助线图层。'
    : '将标题文字 “'+title+'” 独立为可编辑的 SVG <text> 图层（现代无衬线字体，清晰对齐），禁止把标题栅格化进图片层。'
  return [
    '以参考照片为基础生成结构化分层 SVG 瑞士现代主义套印海报（'+meta.nameZh+' / '+meta.nameEn+'）。',
    '按语义拆分独立 <g> 图层：底纸/摄影主体层、几何专色套印层（主墨 '+p.primary+' / 副墨 '+p.secondary+' / 点色 '+p.accent+' / 深墨 '+p.deep+' / 纸白 '+p.paper+'）、网格细线层与独立文字层。',
    typeInstruction,
    analysis ? '顺应原片 '+analysis.dominantAngleDeg+'° 结构轴线并保护主体焦点。' : '',
    notes ? '补充要求：'+notes : ''
  ].filter(Boolean).join(' ')
}
