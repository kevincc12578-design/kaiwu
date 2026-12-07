import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { AETHER_MATERIALS, type AetherPalette } from './aether-theme.js';

export const AETHER_CHAPTERS = [
  { id: 'overview', label: '工作室' }, { id: 'sculpture', label: '棱晶实验' },
  { id: 'projects', label: '空间作品' }, { id: 'commission', label: '委托咨询' },
] as const;

export function readAetherNarrative(content?: SemanticContentPayload) {
  function read(id: string, fallback: string) {
    const value = content?.narrativeAtoms[id];
    return typeof value === 'string' && value.trim() ? value : fallback;
  }
  return {
    title: read('ae.narrative.hero_title', 'Space takes\nshape.'),
    summary: read('ae.narrative.manifesto_summary', '从第一道截面到最后一束光，设计建筑展陈、场地装置与数字交互空间。'),
  };
}

export const AETHER_PARAMETERS = [
  { id: 'speed', label: '旋转速率', unit: '°/s', min: 0, max: 60, step: 1 },
  { id: 'metal', label: '金属度', unit: '%', min: 0, max: 100, step: 1 },
  { id: 'roughness', label: '粗糙度', unit: '%', min: 0, max: 100, step: 1 },
  { id: 'lightAngle', label: '光照仰角', unit: '°', min: 0, max: 85, step: 1 },
  { id: 'temperature', label: '光照色温', unit: ' K', min: 2400, max: 8500, step: 100 },
] as const;
export type AetherTuning = Record<typeof AETHER_PARAMETERS[number]['id'], number>;

export function aetherTuning(palette: AetherPalette, speed = 18): AetherTuning {
  const { metal, roughness, lightAngle, temperature } = AETHER_MATERIALS[palette];
  return { speed, metal, roughness, lightAngle, temperature };
}

export const AETHER_CATEGORIES = { all: '全部', flagship: '旗舰展厅', installation: '建筑装置', digital: '数字交互空间' } as const;
export type AetherCategory = keyof typeof AETHER_CATEGORIES;
export interface AetherCase {
  id: string; title: string; category: Exclude<AetherCategory, 'all'>; city: string; year: number;
  area: string; areaLabel: string; designer: string; description: string; credit: string;
}
export const AETHER_CASES: AetherCase[] = [
  { id: 'westlake', title: 'Apple Westlake', category: 'flagship', city: '杭州', year: 2015, area: '2,896 m²', areaLabel: '项目面积',
    designer: 'Foster + Partners', credit: 'Foster + Partners · Structural Engineering Models',
    description: '通高玻璃将西湖街景引入大厅。钢夹层悬挑 12 米，边缘收薄至约 10 厘米，调谐质量阻尼器控制夹层振动。' },
  { id: 'marina', title: 'Apple Marina Bay Sands', category: 'flagship', city: '新加坡', year: 2020, area: '2,575 m²', areaLabel: '项目面积',
    designer: 'Foster + Partners', credit: 'Foster + Partners 与 Apple · 滨海湾金沙门店资料',
    description: '玻璃球冠立于滨水平台，沿海湾展开环形视野。自承重穹顶由 114 片玻璃组成，10 根细竖梃连接结构。' },
  { id: 'serpentine', title: 'Serpentine Pavilion', category: 'installation', city: '伦敦', year: 2016, area: '300 m²', areaLabel: '展亭面积',
    designer: 'Bjarke Ingels Group', credit: 'Bjarke Ingels Group · Serpentine Pavilion',
    description: '中空玻璃纤维框逐层堆叠，墙体近地面处向两侧拉开，形成可穿行的展亭。日光穿过缝隙，在内部投下网格。' },
  { id: 'seed', title: 'Seed Cathedral', category: 'installation', city: '上海', year: 2010, area: '6,000 m²', areaLabel: '展馆场地面积',
    designer: 'Heatherwick Studio', credit: 'Heatherwick Studio · UK Pavilion',
    description: '上海世博会英国馆将种子封存在放射状透明杆件末端。杆件从立面延伸至展馆内部，把日光引向种子与参观路径。' },
  { id: 'borderless', title: 'teamLab Borderless 台场馆', category: 'digital', city: '东京', year: 2018, area: '约 10,000 m²', areaLabel: '原馆楼面面积',
    designer: 'teamLab / Mori Building', credit: 'Mori Building 与 teamLab · 2018 年台场馆开馆资料',
    description: '台场原馆以连续动线连接投影、声音与感应装置。作品跨过展室边界相互影响，观众的停留改变局部画面。' },
  { id: 'future', title: 'Future World', category: 'digital', city: '新加坡', year: 2016, area: '1,500 m²', areaLabel: '展览面积',
    designer: 'ArtScience Museum / teamLab', credit: 'ArtScience Museum · 2016 年 Future World 开幕资料',
    description: '艺术科学博物馆与 teamLab 联合策划常设展。首展布置 15 组互动装置，通过感应回应参观者的移动与参与。' },
];

export function matchesAetherQuery(query: string, text: string) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/);
  const haystack = text.toLocaleLowerCase();
  return terms.every((term) => haystack.includes(term));
}
export function matchAetherCase(item: AetherCase, query: string) {
  return matchesAetherQuery(query, [item.title, item.city, item.designer, item.year, AETHER_CATEGORIES[item.category]].join(' '));
}
export const AETHER_PROCESS = [
  ['SURVEY', '读场地', '勘查动线、采光与结构界面，确定空间的使用场景。'],
  ['PROTOTYPE', '做原型', '制作材质与光学样件，实测反射、色温和观看距离。'],
  ['ENGINEER', '定构造', '确定节点和机电接口，协调加工、进场与安装顺序。'],
  ['DELIVER', '联调交付', '校准光源与传感器，沿参观动线验收并移交维护手册。'],
] as const;
