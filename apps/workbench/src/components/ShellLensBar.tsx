import type { ShellLens } from '../lib/pending-changeset.js';

export interface ShellLensDefinition {
  readonly id: ShellLens;
  readonly label: string;
  readonly title: string;
}

export const SHELL_LENSES: readonly ShellLensDefinition[] = [
  {
    id: 'web',
    label: '工作台',
    title: '工作台项目 · Web / 3D 契约与隔离预览',
  },
  {
    id: 'registry',
    label: '组件库',
    title: '活体组件库 · 68 枚可交互组件试玩',
  },
  {
    id: 'graphic',
    label: '创作工程',
    title: '创作工程 · 海报 / 标准图形 / 多尺寸矩阵',
  },
  {
    id: 'editorial',
    label: '平面母版',
    title: '平面母版 · 16 套母版与风格 DNA 工坊',
  },
  {
    id: 'motion',
    label: '动态角色',
    title: '动态与角色 · 时间轴 / 场景动效 / HeadRig / 角色舞台',
  },
  {
    id: 'govern',
    label: '治理',
    title: '治理中心 · 错题本 / 知识指标 / 品牌批次 / 外发授权',
  },
] as const;

export interface ShellLensBarProps {
  activeLens: ShellLens;
  onSelectLens: (lens: ShellLens) => void;
  registerLensButton?: (lens: ShellLens, el: HTMLButtonElement | null) => void;
  pendingCount?: number;
  incidentCount?: number;
}

export function ShellLensBar({
  activeLens,
  onSelectLens,
  registerLensButton,
  pendingCount = 0,
  incidentCount = 0,
}: ShellLensBarProps) {
  return (
    <nav className="kw-lens-bar kw-pill-group" aria-label="工作台镜头切换">
      {SHELL_LENSES.map((lens) => {
        const active = activeLens === lens.id;
        return (
          <button
            key={lens.id}
            ref={(el) => registerLensButton?.(lens.id, el)}
            type="button"
            className="kw-pill-btn kw-lens-btn"
            data-lens-trigger={lens.id}
            aria-pressed={active}
            aria-current={active ? 'page' : undefined}
            title={lens.title}
            onClick={() => onSelectLens(lens.id)}
          >
            <span>{lens.label}</span>
            {lens.id === 'graphic' && pendingCount > 0 && (
              <span className="kw-lens-dot" aria-hidden="true" title={`待提交变更 ${pendingCount} 项`} />
            )}
            {lens.id === 'govern' && incidentCount > 0 && (
              <span className="kw-lens-count kw-mono" aria-hidden="true">
                {incidentCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
