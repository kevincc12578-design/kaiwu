import cyberSource from '../../../assets/v37/editorial/headrig-cyber/headrig-project.json' with {type:'json'};
import { assertHeadRigProject, HEADRIG_DEFAULT_PENDULUM, type HeadRigParamState,
  type HeadRigStyleRecipe, type HeadRigProjectV1 } from './headrig-schema.js';

const neutral: HeadRigParamState = {
  angleX:0,angleY:0,angleZ:0,eyeLOpen:.85,eyeROpen:.85,eyeLSmile:0,eyeRSmile:0,eyeBallX:0,eyeBallY:0,
  browLY:0,browRY:0,browLAngle:0,browRAngle:0,mouthOpen:0,mouthForm:.15,mouthSkew:0,
};
export const HEADRIG_EXPRESSION_PRESETS = {
  neutral,
  'vowel-a':{...neutral,mouthOpen:1,mouthForm:.22},
  'vowel-i':{...neutral,mouthOpen:.23,mouthForm:.96},
  'vowel-u':{...neutral,mouthOpen:.36,mouthForm:-.46,mouthPucker:1},
  'vowel-e':{...neutral,mouthOpen:.58,mouthForm:.66},
  'vowel-o':{...neutral,mouthOpen:.89,mouthForm:-.38,mouthFunnel:1},
  'happy-fang':{...neutral,mouthOpen:.92,mouthForm:1,eyeLOpen:.7,eyeROpen:.7,eyeLSmile:.32,eyeRSmile:.32},
  'wink-l':{...neutral,eyeLOpen:0,eyeLSmile:1,mouthForm:.8},
  'wink-r':{...neutral,eyeROpen:0,eyeRSmile:1,mouthForm:.8},
  'smug-skew':{...neutral,eyeLOpen:.46,eyeROpen:.65,browLY:.5,browRAngle:-.65,mouthForm:.38,mouthSkew:1},
  'surprised-o':{...neutral,eyeLOpen:1,eyeROpen:1,browLY:.75,browRY:.75,mouthForm:-.69,mouthOpen:1},
  'pout-angry':{...neutral,eyeLOpen:.6,eyeROpen:.6,browLAngle:-1,browRAngle:-1,mouthForm:-1},
  'sleepy-smile':{...neutral,eyeLOpen:.04,eyeROpen:.04,eyeLSmile:1,eyeRSmile:1,mouthForm:.96,mouthOpen:.6},
} satisfies Record<string,HeadRigParamState>;
export type HeadRigExpression = keyof typeof HEADRIG_EXPRESSION_PRESETS;
export type HeadRigPresetId = Exclude<HeadRigStyleRecipe['presetId'],'custom'>;

const studio: HeadRigStyleRecipe = {
  presetId:'bald-studio',seed:101,skinBaseHex:'#FFF2ED',skinShadowHex:'#E2A2AF',blushHex:'#FF91AB',
  blushOpacity:.65,irisPrimaryHex:'#56489C',irisSecondaryHex:'#D3BDFF',pupilStyle:'round',
  lashHex:'#464061',browHex:'#807896',browThickness:.94,lipHex:'#AA5466',mouthInnerHex:'#762F48',
  fangsEnabled:true,earringStyle:'silver-drop',earringHex:'#646F91',earringSide:'right',hairStyle:'bald',
  hairHex:'#B4AED4',chinSharpness:.56,eyeScale:1.04,
};
export const HEADRIG_STYLE_PRESETS: Record<HeadRigPresetId,HeadRigStyleRecipe> = {
  'cyber-rain-live2d':{...cyberSource.recipe as HeadRigStyleRecipe,presetId:'cyber-rain-live2d'},
  'bald-studio':studio,
  'silver-frost':{...studio,presetId:'silver-frost',seed:202,skinBaseHex:'#FFF6F0',skinShadowHex:'#D3AAC2',
    blushHex:'#EB9BA7',blushOpacity:.44,irisPrimaryHex:'#A34D15',irisSecondaryHex:'#FFDE78',pupilStyle:'star',
    lashHex:'#25334F',browHex:'#738FB6',browThickness:1.21,lipHex:'#935771',mouthInnerHex:'#643142',
    fangsEnabled:false,earringStyle:'ring-chain',earringHex:'#9A703A',earringSide:'both',hairStyle:'short-bob',
    hairHex:'#DFEFFF',chinSharpness:.85,eyeScale:.96},
  'cherry-vamp':{...studio,presetId:'cherry-vamp',seed:303,skinBaseHex:'#FFE6D9',skinShadowHex:'#D98083',
    blushHex:'#FF6985',blushOpacity:.78,irisPrimaryHex:'#A01C58',irisSecondaryHex:'#FFA0B8',pupilStyle:'heart',
    lashHex:'#451D30',browHex:'#683348',browThickness:1.08,lipHex:'#AC3855',mouthInnerHex:'#701D37',
    earringStyle:'gem-heart',earringHex:'#DC1E55',earringSide:'both',hairStyle:'twin-side',hairHex:'#B96553',
    chinSharpness:.33,eyeScale:1.1},
};

function randomStyle(seed: number): HeadRigStyleRecipe {
  let state = 2166136261;
  for (const ch of String(seed)) state = Math.imul(state^ch.charCodeAt(0),16777619);
  function random() {
    state = (state+0x6D2B79F5)|0;
    let v = Math.imul(state^(state>>>15),state|1);
    v ^= v+Math.imul(v^(v>>>7),v|61);
    return ((v^(v>>>14))>>>0)/4294967296;
  }
  const pick = <T>(a: readonly T[]) => a[Math.floor(random()*a.length)]!;
  const color = (hue: number,s: number,v: number) => '#'+[5,3,1].map(n => {
    const k = (n+hue*6)%6, rgb = v*(1-s*Math.max(0,Math.min(k,4-k,1)));
    return Math.round(rgb*255).toString(16).padStart(2,'0');
  }).join('');
  const h = random(), hair = (h+.2+random()*.6)%1, skin = random(), rose = .93+random()*.1;
  return {...studio,presetId:'custom',seed,skinBaseHex:color(.053,.06+skin*.31,1-.26*skin),
    skinShadowHex:color(.01,.28+skin*.25,.93-.31*skin),blushHex:color(rose,.51,.98),
    blushOpacity:.46+.38*random(),irisPrimaryHex:color(h,.76,.58),irisSecondaryHex:color(h+.05,.38,1),
    pupilStyle:pick(['star','heart','cat','round'] as const),lashHex:color(hair,.44,.27),
    browHex:color(hair,.53,.45+random()*.18),browThickness:.7+.94*random(),lipHex:color(rose,.57,.62),
    mouthInnerHex:color(rose,.72,.38),fangsEnabled:random()>.48,
    earringStyle:pick(['gem-heart','ring-chain','silver-drop','none'] as const),
    earringHex:color(h,.53,.74),earringSide:pick(['left','both','right'] as const),
    hairStyle:pick(['bald','short-bob','twin-side'] as const),hairHex:color(hair,.22+random()*.47,.63+.37*random()),
    eyeScale:.87+.26*random(),chinSharpness:random()};
}

// A named recipe deliberately keeps its palette. Omit presetId to roll a new character.
export function regenerateHeadRigProject(seed: number, overrides: Partial<HeadRigStyleRecipe> = {}): HeadRigProjectV1 {
  const id = overrides.presetId;
  const base = id && id !== 'custom' ? HEADRIG_STYLE_PRESETS[id] : randomStyle(seed);
  const recipe = {...base,...overrides,seed};
  if (id==='cyber-rain-live2d') {
    const project = {...structuredClone(cyberSource),recipe,projectId:id,title:'赛博雨夜 · 映画厚涂 Live2D'};
    assertHeadRigProject(project);
    return project;
  }
  const project: HeadRigProjectV1 = {
    schemaVersion:'3.7.5-headrig',projectId:'headrig-'+recipe.presetId+'-'+seed,title:recipe.presetId+' · '+seed,
    width:720,height:720,fps:60,durationSec:8,backgroundHex:'#E1E3F3',recipe,defaultParams:{...neutral},
    pendulum:{...HEADRIG_DEFAULT_PENDULUM},sourceProvenance:{mode:'procedural-regen'},
  };
  assertHeadRigProject(project);
  return project;
}

export function createHeadRigPreset(id: HeadRigPresetId = 'bald-studio', files?: Record<string,string>) {
  const project = regenerateHeadRigProject(HEADRIG_STYLE_PRESETS[id].seed,{presetId:id});
  if (files && project.layeredPack) {
    for (const part of Object.values(project.layeredPack.parts)) {
      part.dataUri = files[part.path!];
      if (!part.dataUri) throw Error('MISSING_HEADRIG_TEXTURE '+part.path);
    }
    assertHeadRigProject(project);
  }
  return project;
}
