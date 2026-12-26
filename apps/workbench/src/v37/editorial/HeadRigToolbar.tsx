import { useState } from 'react';
import {
  DEFAULT_SKULL_SURFACE, createHeadRigPreset,
  regenerateHeadRigProject,
  assertHeadRigProject,
  HEADRIG_EXPRESSION_PRESETS as expressions,
  type HeadRigProjectV1 as Project,
  type HeadRigParamState as Pose,
  type HeadRigStyleRecipe as Recipe,
} from '@kaiwu/live2d-runtime';

const styles = {
  'bald-studio': '光头标杆 Bald',
  'silver-frost': '银蓝冷系 Silver',
  'cherry-vamp': '樱桃甜系 Cherry',
};
const names = {
  neutral: '默认',
  'happy-fang': '虎牙笑',
  'wink-l': '左 Wink',
  'wink-r': '右 Wink',
  'smug-skew': '歪嘴邪笑',
  'surprised-o': '惊讶 O',
  'pout-angry': '委屈撇嘴',
  'sleepy-smile': '弯月笑',
};
const controls = {
  angleX: '左右',
  angleY: '仰俯',
  angleZ: '侧倾',
  eyeLOpen: '左眼',
  eyeROpen: '右眼',
  mouthOpen: '开口',
  mouthForm: '嘴型',
  mouthSkew: '偏斜',
};
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];

export default function HeadRigToolbar({
  project,
  cyber,
  change,
  pose,
  setPose,
  attempt,
  linked, setLinked, damped, setDamped, output,
}: {
  project: Project;
  cyber: () => Project;
  change: (p: Project) => void;
  pose: Pose;
  setPose: (p: Pose) => void;
  attempt: (fn: () => unknown) => void;
  damped: boolean; setDamped: (v: boolean) => void;
  linked: boolean; setLinked: (v: boolean) => void; output: (type: string) => void;
}) {
  const r = project.recipe;
  const skull = project.skullSurface ?? DEFAULT_SKULL_SURFACE;
  const through = !!(skull.translucentBrowAlpha || skull.translucentLashAlpha || skull.bangsShadowOpacity);
  const bald = project.layeredPack ? !project.layeredPack.parts.hairFront : r.hairStyle === 'bald';
  const [showProcedural, setShowProcedural] = useState(!project.layeredPack);
  function patch(delta: Partial<Recipe>) {
    change({ ...project, recipe: { ...r, ...delta, presetId: 'custom' } });
  }
  function load(p: Project) {
    change(p);
    setPose(p.defaultParams);
  }
  function importFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    const f = files.find(file => file.name === 'headrig-project.json')
      ?? files.find(file => file.name === 'manifest.json')
      ?? files.find(file => /\.json$/i.test(file.name));
    input.value = '';
    if (f)
      attempt(async () => {
        const source = JSON.parse(await f.text());
        const p: unknown = source?.schemaVersion === '3.7.6-nb3-pack'
          ? { ...createHeadRigPreset('silver-frost'), title: f.name, width: source.canvasWidth, height: source.canvasHeight, ccsAnchors: source.ccsAnchors, layeredPack: source }
          : source;
        assertHeadRigProject(p);
        for (const part of Object.values(p.layeredPack?.parts ?? {})) {
          if (part.dataUri) continue;
          const base = f.webkitRelativePath.slice(0, -f.name.length);
          const matches = files.filter(file => base ? file.webkitRelativePath === base + part.path
            : file.name === part.path?.split('/').pop());
          if (matches.length !== 1) throw Error('请同时选择工程与对应贴图 · ' + part.path);
          part.dataUri = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(matches[0]!);
          });
        }
        assertHeadRigProject(p);
        load(p);
      });
  }
  return (
    <aside className="sm-tools hr-tools">
      <b>01　角色与作品</b>
      <div data-section="headrig-regen">
        <button data-preset-id="cyber-rain-live2d" aria-pressed={r.presetId==='cyber-rain-live2d'}
          onClick={() => load(cyber())}>映画厚涂标杆 · 赛博雨夜</button>
        <section className="hr-import">
          <label className="ed-file">
            导入 NB3 拆层文件夹
            <input hidden type="file" data-input="nb3-folder" multiple
              ref={node => node?.setAttribute('webkitdirectory', '')}
              onChange={e => importFiles(e.currentTarget)} />
          </label>
          <label className="ed-file">
            导入工程 JSON
            <input hidden type="file" data-input="headrig" multiple accept=".json,.png,.jpg,.jpeg"
              onChange={e => importFiles(e.currentTarget)} />
          </label>
        </section>
        <div className="hr-collapsible" data-open={showProcedural ? 'true' : 'false'}>
          <button
            type="button"
            className="hr-collapsible__toggle"
            aria-expanded={showProcedural}
            onClick={() => setShowProcedural((v) => !v)}
          >
            <span>程序骨架预设与随机生成</span>
            <small>{showProcedural ? '收起' : '展开'}</small>
          </button>
          {showProcedural && (
            <div className="hr-collapsible__body">
              <section>
                {keys(styles).map((id) => (
                  <button key={id} aria-pressed={id === r.presetId} onClick={() => load(createHeadRigPreset(id))}>
                    {styles[id]}
                  </button>
                ))}
              </section>
              <button
                className="hr-generate"
                data-action="regenerate-character"
                onClick={() => load(regenerateHeadRigProject(crypto.getRandomValues(new Uint32Array(1))[0]!))}
              >
                再次生成随机新角色
              </button>
              {!project.layeredPack && <>
                <section>
                  {(['bald', 'short-bob', 'twin-side'] as const).map((hairStyle, i) => (
                    <button
                      key={hairStyle}
                      aria-pressed={hairStyle === r.hairStyle}
                      onClick={() => patch({ hairStyle })}
                    >
                      {['光头', '短发', '双侧发'][i]}
                    </button>
                  ))}
                </section>
                <section>
                  {(['round', 'heart', 'star', 'cat'] as const).map((pupilStyle, i) => (
                    <button
                      key={pupilStyle}
                      aria-pressed={pupilStyle === r.pupilStyle}
                      onClick={() => patch({ pupilStyle })}
                    >
                      {['圆瞳', '心瞳', '星瞳', '猫瞳'][i]}
                    </button>
                  ))}
                </section>
                <section>
                  <button aria-pressed={r.fangsEnabled} onClick={() => patch({ fangsEnabled: !r.fangsEnabled })}>
                    虎牙
                  </button>
                  <button
                    aria-pressed={r.earringStyle !== 'none'}
                    onClick={() => patch({ earringStyle: r.earringStyle === 'none' ? 'silver-drop' : 'none' })}
                  >
                    耳饰
                  </button>
                </section>
              </>}
            </div>
          )}
        </div>
        <section>
          <button data-action="bangs" disabled={bald} aria-pressed={!bald && through}
            onClick={() => change({ ...project, skullSurface: { ...skull, translucentBrowAlpha: through ? 0 : .68, translucentLashAlpha: through ? 0 : .28, bangsShadowOpacity: through ? 0 : .22 } })}>
            透刘海眉睫</button>
          <button data-action="motion-chain" aria-pressed={damped} onClick={() => setDamped(!damped)}>主次阻尼追踪</button>
          <button data-action="body-link" aria-pressed={linked} onClick={() => setLinked(!linked)}>6DoF 身体联动</button>
        </section>
      </div>
      <b>02　表情与姿态　·　AIUEO 六口型</b>
      <section className="hr-vowels" aria-label="AIUEO">
        {(['REST', 'A', 'I', 'U', 'E', 'O'] as const).map((v, i) => {
          const target: Pose = expressions[(['neutral', 'vowel-a', 'vowel-i', 'vowel-u', 'vowel-e', 'vowel-o'] as const)[i]!];
          const mouth = { mouthOpen: target.mouthOpen, mouthForm: target.mouthForm, mouthPucker: target.mouthPucker ?? 0, mouthFunnel: target.mouthFunnel ?? 0, mouthSkew: 0 };
          return <button key={v} data-vowel={v}
            aria-pressed={keys(mouth).every(k => (pose[k] ?? 0) === mouth[k])}
            onClick={() => setPose({ ...pose, ...mouth })}>
            {i ? v : '闭'}
          </button>;
        })}
      </section>
      <section className="hr-expressions">
        <button data-expression="smile" onClick={() => setPose({ ...pose, mouthForm: .9, mouthOpen: 0,
          mouthSkew: 0, mouthPucker: 0, mouthFunnel: 0, eyeLSmile: .24, eyeRSmile: .24 })}>微笑</button>
        {keys(names).map((id) => (
          <button
            key={id}
            data-expression={id}
            onClick={() =>
              setPose({ ...expressions[id], angleX: pose.angleX, angleY: pose.angleY, angleZ: pose.angleZ })
            }
          >
            {names[id]}
          </button>
        ))}
      </section>
      {keys(controls).map((k) => (
        <label className="hr-axis" key={k}>
          {controls[k]}
          <input
            type="range"
            aria-label={k}
            min={k.endsWith('Open') ? 0 : -1}
            max={1}
            step={0.01}
            value={pose[k]}
            onChange={(e) => setPose({ ...pose, [k]: +e.target.value })}
          />
          <span>{pose[k].toFixed(2)}</span>
        </label>
      ))}
      <b>03　离线导出</b>
      {Object.entries({
        audit: '导出 12 格质检表 PNG',
        html: '导出独立动态 HTML',
        cpp: '导出 C++ 引擎工程 ZIP',
      }).map(([k, label]) => (
        <button key={k} data-export={k} onClick={() => attempt(() => output(k))}>
          {label}
        </button>
      ))}
    </aside>
  );
}
