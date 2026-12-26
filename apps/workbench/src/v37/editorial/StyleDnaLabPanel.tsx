import { useRef, useState } from 'react';
import type { Services, StyleDnaProfileV1, Doc } from './EditorialStudio';
import { Drop, blends } from './LayerInspectorPanel';
type Props = { services: Services; attempt: (fn: () => unknown) => void; create: (d: Doc) => void };
const percent = (n: number) => Math.round(n * 100) + '%';
export default function Lab({ services, attempt, create }: Props) {
  const [dna, set] = useState<StyleDnaProfileV1>(),
    [subject, upload] = useState(''),
    [seed, roll] = useState(0),
    [expandedMatch, setExpandedMatch] = useState<string | null>(null);
  const [copy, edit] = useState({ title: '精密纪元', subtitle: 'INDUSTRIAL FORM', backdropWord: 'FORM' });
  const [pending, wait] = useState(false),
    ticket = useRef(0);
  function compose(n: number) {
    if (!dna) return;
    attempt(async () => {
      wait(true);
      try {
        const doc = await services.compose(dna, {
          ...copy,
          subjectDataUri: subject || undefined,
          autoMatte: true,
          seed: n,
        });

        const hero = doc.layers.find((l) => l.kind === 'subject-image');
        if (subject && hero) {
          doc.assets['original_' + hero.id] = subject;
        }
        create(doc);
        roll(n);
      } finally {
        wait(false);
      }
    });
  }
  const p = dna?.palette,
    c = dna?.composition,
    s = dna?.synthesis;
  return (
    <>
      <small>STYLE LAB　/　离线分析</small>
      <h2>风格 DNA</h2>
      <Drop
        name="拖入参考图 · PNG / JPG / WebP"
        load={(file) =>
          attempt(async () => {
            const id = ++ticket.current;
            set(undefined);
            roll(0);
            const next = await services.analyze(file);
            if (ticket.current === id) set(next);
          })
        }
      />
      {dna && p && c && s && (
        <div data-polarity={p.polarity} className="ed-dna">
          <h3>12 维指纹 · {{ dark: '暗调', inverted: '亮调', vivid: '撞色' }[p.polarity]}</h3>
          <div className="ed-colors">
            {[p.dominantBackdrop, p.secondaryBackdrop, p.primaryAccent, p.secondaryAccent, p.ink].map(
              (color, i) => (
                <i key={i} style={{ background: color }} title={color} />
              ),
            )}
          </div>
          <p>
            对比 {p.contrastRatio.toFixed(2)}　饱和 {percent(p.saturationScore)}
            <br />
            {(
              {
                'central-symmetrical': '中轴对称',
                'diagonal-split': '斜向分割',
                'band-collage': '横向分栏',
                'radial-burst': '放射',
                'framed-editorial': '画框留白',
                'depth-character-kv': '角色景深',
              } as Record<string, string>
            )[c.skeleton] ?? c.skeleton}
            　对称 {percent(c.symmetryScore)}　留白 {percent(c.whitespaceRatio)}
          </p>
          {Object.entries(dna.texture).map(([k, v], i) => (
            <label key={k}>
              {['边线', '半调', '扫描', '网格'][i]}
              <meter min="0" max="1" value={v} />
              {percent(v)}
            </label>
          ))}
          <p>
            推荐 {blends[s.recommendedBlendMode]} · {s.recommendedPrimitives.join(' / ')}
          </p>
          <div className="ed-dna-matches">
            {s.topMatches.map((m, i) => {
              const isOpen = expandedMatch === null ? i === 0 : expandedMatch === m.templateId;
              return (
                <div key={m.templateId} className="ed-match-card" data-open={isOpen ? 'true' : 'false'}>
                  <button
                    type="button"
                    className="ed-match-card__head"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedMatch(isOpen ? '' : m.templateId)}
                  >
                    <span>
                      {i + 1}　{services.catalog.find((x) => x.id === m.templateId)?.title} ·{' '}
                      {percent(m.similarity)}
                    </span>
                    <small>{isOpen ? '收起' : '详情'}</small>
                  </button>
                  {isOpen && <p className="ed-match-card__body">{m.reason}</p>}
                </div>
              );
            })}
          </div>
          <button onClick={() => services.save(JSON.stringify(dna, null, 2), '风格基因.json')}>
            导出风格基因 JSON
          </button>
        </div>
      )}
      <h3>我的内容</h3>
      <Drop
        name="上传产品或角色 · 自动去背"
        load={(file) =>
          attempt(async () => {
            wait(true);
            try {
              upload(await services.read(file));
              roll(0);
            } finally {
              wait(false);
            }
          })
        }
      >
        {subject && <img src={subject} alt="原图" />}
      </Drop>
      {Object.entries(copy).map(([key, v], i) => (
        <label key={key}>
          {['主标题', '副标题', '后景巨字'][i]}
          <input value={v} onChange={(e) => edit({ ...copy, [key]: e.target.value })} />
        </label>
      ))}
      <button className="primary" disabled={!dna || pending} onClick={() => compose(1)}>
        按此风格一键再创造
      </button>
      <button disabled={!seed || pending} onClick={() => compose(seed + 1)}>
        再裂变一版（换构图种子）
      </button>
      {seed > 0 && <p>已生成第 {seed} 版 · 在画布点选后可编辑</p>}
    </>
  );
}
