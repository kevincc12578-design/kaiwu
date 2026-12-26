import { useEffect, useRef, useState } from 'react';
import { ApiClientError } from '../../../lib/api-client.js';
import { useOptionalShellHost } from '../../../lib/pending-changeset.js';
import type { Props } from '../../providers/client.js';
import { BatchPanel, importRows, type Item, type Plan } from './BatchPanel.js';
import './workspace.css';

type Asset = { id: string; sha256: string };
type Brand = Plan['brand'];
type Rights = { basis: string; expiresAt: string };
type Draft = { plan: Plan; rights: Rights; limit: number };
type Manifest = Omit<Draft, 'limit'> & { items: Item[]; proof: string };
type Change = { type: 'install' | 'upgrade' | 'restore'; brand: Brand; fills?: string[] };
type Ticket = { ticket: string; digest: string };
type Review = Ticket &
  (
    | { draft: Draft; samples: string[] }
    | {
        change: Change;
        preview: {
          record: {
            impacts: { boardId: string; layerId: string; reason: string }[];
            from?: number;
          };
        };
        rights: Rights;
      }
  );

const header = 'sku\tname\tmodel\tdate\tparameter\tphotoId\tqrId';
const sizes: Plan['sizes'] = [
  { id: 'square', width: 1080, height: 1080 },
  { id: 'portrait', width: 1080, height: 1440 },
  { id: 'wide', width: 1920, height: 1080 },
];
const hints: Record<string, string> = {
  ID_REUSE: '批次或品牌版本已占用。请重开原批次，改版时使用新编号。',
  DENIED: '请核对本机权限、许可期限与终端码。核准码仅可使用一次。',
  RECHECK_REQUIRED: '请重开批次并重新核对素材、许可和样张。',
  STALE_BASE: '工程修订或品牌版本冲突，请保留表格并重新读取工程。',
  NEED_EVIDENCE: '未找到该批次、版本或获准素材。工程品牌迁移需要素材台已采用的标志。',
  BRAND_CLEARANCE: '标志过小或留白不足，请调整规格。',
  NEED_THREE_ROWS: '样张需要至少三行参数完整的产品。',
};

function picture(svg: string) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function hex(b: ArrayBuffer) {
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
}

export function BatchWorkspace(props: Props) {
  return (
    <section className="kw-batches" aria-label="品牌与批次 · 本机 SVG">
      <Workspace key={JSON.stringify([props.projectId, props.baseRev])} {...props} />
    </section>
  );
}

function Workspace({ api, projectId, baseRev }: Props) {
  const shellHost = useOptionalShellHost();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const [notice, say] = useState('');
  const [batchId, batch] = useState('');
  const [limit, setLimit] = useState(60);
  const [table, edit] = useState(header + '\n');
  const [assets, setAssets] = useState<Record<string, Asset>>({});
  const [licensed, license] = useState(false);
  const [brand, setBrand] = useState<Brand>({
    id: '',
    version: 1,
    primary: '#C84B31',
    logoId: '',
    logoHash: '',
    font: 'system-ui',
    minWidthPx: 32,
    clearSpacePx: 12,
    licenseRef: 'local.use',
  });
  const [rights, setRights] = useState<Rights>({ basis: '', expiresAt: '' });
  const [manifest, show] = useState<Manifest>();
  const [review, stage] = useState<Review>();
  const [code, typeCode] = useState('');
  const [output, open] = useState<{ svg: string; id: string }>();
  const [fills, bind] = useState('accent');

  // 受控折叠区状态（替代 5 处原生 <details>）
  const [showAssets, setShowAssets] = useState(false);
  const [showBrandMigrate, setShowBrandMigrate] = useState(false);
  const [showReviewRaw, setShowReviewRaw] = useState(false);
  const [showManifestRaw, setShowManifestRaw] = useState(false);

  const pending = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (review) pending.current?.scrollIntoView({ block: 'start' });
  }, [review]);

  function call<T>(op: object) {
    const body = { projectId, batch: { baseRev, op } };
    return api.studioCommand<T>(projectId, body);
  }
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    fail('');
    say('');
    try {
      await work();
    } catch (e) {
      const key =
        e instanceof ApiClientError ? e.code : e instanceof Error ? e.message : 'RECHECK_REQUIRED';
      fail(hints[key] ?? key);
    } finally {
      setBusy(false);
    }
  }
  function useManifest(m: Manifest) {
    show(m);
    open(undefined);
    batch(m.plan.batchId);
    setBrand(m.plan.brand);
    setRights(m.rights);
  }
  async function add(files: File[]) {
    if (!licensed) throw Error('DENIED');
    for (const f of files) {
      if (!f.size || f.size > 1000000) throw Error(f.name + ' 需为 1 MB 以内的静态 PNG');
      const bytes = await f.arrayBuffer();
      const { asset } = await call<{ asset: Asset }>({
        type: 'import',
        licensed,
        png: hex(bytes),
      });
      if (hex(await crypto.subtle.digest('SHA-256', bytes)) !== asset.sha256) {
        throw Error('RECHECK_REQUIRED');
      }
      setAssets((a) => ({ ...a, [f.name]: asset }));
    }
  }
  async function directory() {
    const { assets: versions } = await call<{ assets: Asset[] }>({ type: 'directory' });
    for (const asset of versions) setAssets((a) => ({ ...a, [asset.id]: asset }));
    say('素材台可用标志与图片 ' + versions.length + ' 项');
  }
  async function preview(plan: Plan, r: Rights) {
    open(undefined);
    const result = await call<Review>({ type: 'review', draft: { plan, rights: r, limit } });
    typeCode('');
    setShowReviewRaw(false);
    stage(result);
  }
  function prepare() {
    if (!licensed || !brand.logoId || !rights.basis.trim() || !rights.expiresAt) {
      throw Error('请先选择标志并填写许可依据与期限。');
    }
    const ref = (v: string) => (Object.hasOwn(assets, v) ? assets[v]!.id : v);
    const rows = importRows(table).map((r) => ({
      ...r,
      photoId: ref(r.photoId),
      qrId: ref(r.qrId),
    }));
    return preview(
      {
        projectId,
        baseRev,
        batchId,
        sourceRef: 'local.attachment',
        approvalRef: '',
        rows,
        brand,
        sizes,
      },
      rights,
    );
  }
  async function migrate(type: Change['type']) {
    const change: Change = {
      type,
      brand,
      ...(type === 'install'
        ? {
            fills: fills
              .split(',')
              .map((v) => v.trim())
              .filter(Boolean),
          }
        : {}),
    };
    const r = await call<Extract<Review, { change: Change }>>({ type: 'brandReview', change });
    stage({ ...r, change });
    setShowReviewRaw(false);
    typeCode('');
  }
  async function confirm(r: Review) {
    let batchCode = code.trim();
    if (!batchCode && shellHost) {
      const entered = await shellHost.requestApproval({
        kind: 'batch',
        title:
          'draft' in r
            ? `批次签发核准 · ${r.draft.plan.batchId}`
            : `工程品牌变更核准 · v${r.change.brand.version}`,
        projectId,
        baseRev,
        summary:
          'draft' in r
            ? `将按品牌 ${r.draft.plan.brand.id} v${r.draft.plan.brand.version} 执行最多 ${r.draft.limit} 项本机 SVG 生成。`
            : `品牌版本 ${r.preview.record.from ?? '首次'} → ${r.change.brand.version}，共涉及 ${r.preview.record.impacts.length} 项影响。`,
        digest: r.digest,
        codeLabel: '终端核准码',
        codeHint: '请在启动工作台的终端核对摘要，五分钟内输入一次性核准码。',
        confirmLabel: '确认写入',
        extraDetail: JSON.stringify('draft' in r ? r.draft : r, null, 2),
      });
      if (!entered) return;
      batchCode = entered;
    }
    if (!batchCode) return;
    const auth = { ticket: r.ticket, code: batchCode };
    typeCode('');
    stage(undefined);
    if ('draft' in r) {
      useManifest(await call<Manifest>({ type: 'execute', draft: r.draft, ...auth }));
      say('已写入本机账本。可按批次编号重开。');
    } else {
      const reply = await call<{ revision: number }>({
        type: 'brandApply',
        change: r.change,
        ...auth,
      });
      say('品牌已提交至修订 ' + reply.revision + '。请重新读取工程后继续。');
    }
  }
  async function read(m: Manifest, id: string) {
    const { svg } = await call<{ svg: string }>({
      type: 'read',
      batchId: m.plan.batchId,
      output: id,
    });
    const hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(svg)));
    if (!m.items.some((i) => i.output?.id === id && i.output.sha256 === hash)) {
      throw Error('RECHECK_REQUIRED');
    }
    open({ svg, id });
  }

  return (
    <section aria-label="批次工作台" aria-busy={busy}>
      <p>
        本机制作 · 每款方形、竖版、横版各一张 · 不外发、不计费。批次绑定工程修订 {baseRev}
        ，请在更新工程前保存所需成品。
      </p>
      <fieldset disabled={busy || !!review}>
        <div className="batch-line">
          <label>
            批次编号
            <input value={batchId} onChange={(e) => batch(e.target.value.trim())} />
          </label>
          <label>
            本次最多生成
            <input
              type="number"
              min="1"
              max="300"
              value={limit}
              onChange={(e) => setLimit(+e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={!batchId}
            onClick={() =>
              void run(async () => useManifest(await call<Manifest>({ type: 'reopen', batchId })))
            }
          >
            重开批次
          </button>
        </div>
        <div className="batch-line">
          <label>
            品牌编号
            <input
              value={brand.id}
              onChange={(e) => setBrand({ ...brand, id: e.target.value.trim() })}
            />
          </label>
          <label>
            品牌版本
            <input
              type="number"
              min="1"
              value={brand.version}
              onChange={(e) => setBrand({ ...brand, version: +e.target.value })}
            />
          </label>
          <button
            type="button"
            onClick={() =>
              void run(async () => {
                const kit = await call<{ brand: Brand; rights: Rights }>({
                  type: 'kit',
                  id: brand.id,
                  version: brand.version,
                });
                setBrand(kit.brand);
                setRights(kit.rights);
                say('已读取已核准版本。');
              })
            }
          >
            读取品牌版本
          </button>
        </div>
        <label>
          <input type="checkbox" checked={licensed} onChange={(e) => license(e.target.checked)} />
          我有权在本机使用所选图片、品牌与产品表
        </label>
        <div className="batch-line">
          <label>
            导入本机 PNG（每张 ≤ 1 MB）
            <input
              type="file"
              multiple
              accept="image/png"
              disabled={!licensed}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                void run(() => add(files));
              }}
            />
          </label>
          <button type="button" onClick={() => void run(directory)}>
            读取已采用素材
          </button>
          <label>
            品牌标志
            <select
              aria-label="品牌标志"
              value={brand.logoId}
              onChange={(e) => {
                const a = Object.values(assets).find((v) => v.id === e.target.value);
                setBrand({ ...brand, logoId: a?.id ?? '', logoHash: a?.sha256 ?? '' });
              }}
            >
              <option value="">选择图片</option>
              {brand.logoId && !Object.values(assets).some((a) => a.id === brand.logoId) && (
                <option value={brand.logoId}>{brand.logoId}</option>
              )}
              {Object.entries(assets).map(([name, a]) => (
                <option key={name} value={a.id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            主色
            <input
              type="color"
              value={brand.primary}
              onChange={(e) => setBrand({ ...brand, primary: e.target.value })}
            />
          </label>
        </div>
        <div className="batch-line">
          <label>
            本机许可依据
            <input
              value={rights.basis}
              onChange={(e) => setRights({ ...rights, basis: e.target.value })}
            />
          </label>
          <label>
            许可截止日（UTC）
            <input
              type="date"
              value={rights.expiresAt.slice(0, 10)}
              onChange={(e) => setRights({ ...rights, expiresAt: e.target.value + 'T23:59:59Z' })}
            />
          </label>
        </div>

        <div className="kw-fold-card">
          <button
            type="button"
            className="kw-fold-toggle"
            aria-expanded={showAssets}
            onClick={() => setShowAssets((v) => !v)}
          >
            素材编号 · {Object.keys(assets).length} 项
          </button>
          {showAssets && (
            <div className="kw-fold-body">
              {Object.entries(assets).map(([name, a]) => (
                <p key={name}>
                  {name} · {a.id}
                </p>
              ))}
            </div>
          )}
        </div>

        <label>
          产品表 TSV（最多 100 行）
          <input
            type="file"
            accept=".tsv,.txt"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void run(async () => {
                  if (file.size > 1000000) throw Error('表格过大');
                  edit(await file.text());
                });
              }
            }}
          />
        </label>
        <p>保留表头，可从表格粘贴。照片和二维码填导入文件名或素材编号。参数可空，至少三行完整。</p>
        <textarea
          aria-label="产品表内容"
          spellCheck={false}
          rows={5}
          value={table}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          type="button"
          className="batch-main"
          disabled={!batchId || !brand.id || !licensed}
          onClick={() => void run(prepare)}
        >
          预览三张样稿
        </button>

        <div className="kw-fold-card">
          <button
            type="button"
            className="kw-fold-toggle"
            aria-expanded={showBrandMigrate}
            onClick={() => setShowBrandMigrate((v) => !v)}
          >
            修改工程品牌与撤回
          </button>
          {showBrandMigrate && (
            <div className="kw-fold-body">
              <p>读取目标品牌版本后再预览。仅支持素材台已采用的标志，保留锁区。撤回使用历史版本号。</p>
              <label>
                首次绑定主色图层（逗号分隔）
                <input value={fills} onChange={(e) => bind(e.target.value)} />
              </label>
              <button type="button" onClick={() => void run(() => migrate('install'))}>
                预览首次绑定
              </button>
              <button type="button" onClick={() => void run(() => migrate('upgrade'))}>
                预览升级
              </button>
              <button type="button" onClick={() => void run(() => migrate('restore'))}>
                预览撤回
              </button>
            </div>
          )}
        </div>
      </fieldset>

      {busy && <p role="status">正在核对本机账本…</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}

      {review && (
        <div ref={pending} className="batch-review">
          {'draft' in review ? (
            <>
              <h3>
                {review.draft.plan.batchId} · {review.draft.plan.rows.length * 3} 项 · 本次最多生成{' '}
                {review.draft.limit} 项
              </h3>
              <p>
                品牌 {review.draft.plan.brand.id} v{review.draft.plan.brand.version} ·{' '}
                {review.draft.rights.basis} · 至 {review.draft.rights.expiresAt.slice(0, 10)}
              </p>
              <div className="batch-samples">
                {review.samples.map((svg, i) => (
                  <figure key={i}>
                    <img alt={'品牌样张 ' + (i + 1)} src={picture(svg)} />
                    <figcaption>{review.draft.plan.sizes[i]?.id}</figcaption>
                  </figure>
                ))}
              </div>
              <div className="batch-rows">
                <table>
                  <thead>
                    <tr>
                      {['行号', '编号', '名称', '型号', '日期', '参数'].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {review.draft.plan.rows.map((r) => (
                      <tr key={r.line}>
                        <td>{r.line}</td>
                        <td>{r.sku}</td>
                        <td>{r.name}</td>
                        <td>{r.model}</td>
                        <td>{r.date}</td>
                        <td>{r.parameter || '缺参数 · 暂停'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="kw-fold-card">
                <button
                  type="button"
                  className="kw-fold-toggle"
                  aria-expanded={showReviewRaw}
                  onClick={() => setShowReviewRaw((v) => !v)}
                >
                  逐行核对内容、规格和授权范围
                </button>
                {showReviewRaw && <pre>{JSON.stringify(review.draft, null, 2)}</pre>}
              </div>
            </>
          ) : (
            <>
              <h3>
                工程品牌 · {review.preview.record.from ?? '首次'} → {review.change.brand.version}
              </h3>
              {review.preview.record.impacts.map((i) => (
                <p key={i.boardId + i.layerId}>
                  {i.boardId} · {i.layerId} · {i.reason}
                </p>
              ))}
              <div className="kw-fold-card">
                <button
                  type="button"
                  className="kw-fold-toggle"
                  aria-expanded={showReviewRaw}
                  onClick={() => setShowReviewRaw((v) => !v)}
                >
                  核对变更与许可
                </button>
                {showReviewRaw && <pre>{JSON.stringify(review, null, 2)}</pre>}
              </div>
            </>
          )}
          <p>请在启动工作台的终端核对摘要，五分钟内输入一次性核准码。</p>
          <code>{review.digest}</code>
          <label>
            批次终端核准码
            <input
              type="password"
              autoComplete="off"
              value={code}
              onChange={(e) => typeCode(e.target.value.trim())}
            />
          </label>
          <button
            type="button"
            disabled={busy || (!code && !shellHost)}
            className="batch-main"
            onClick={() => void run(() => confirm(review))}
          >
            核准并执行
          </button>
          <button
            type="button"
            onClick={() => {
              stage(undefined);
              typeCode('');
            }}
          >
            放弃本次预览
          </button>
        </div>
      )}

      {manifest && (
        <fieldset disabled={busy || !!review}>
          <h3>
            {manifest.plan.batchId} · {manifest.plan.brand.id} v{manifest.plan.brand.version}
          </h3>
          <div className="kw-fold-card">
            <button
              type="button"
              className="kw-fold-toggle"
              aria-expanded={showManifestRaw}
              onClick={() => setShowManifestRaw((v) => !v)}
            >
              核准数据与素材编号
            </button>
            {showManifestRaw && (
              <pre>
                {JSON.stringify(
                  { plan: manifest.plan, rights: manifest.rights, proof: manifest.proof },
                  null,
                  2,
                )}
              </pre>
            )}
          </div>
          {output && (
            <figure>
              <img alt="已核验成品" src={picture(output.svg)} />
              <a href={picture(output.svg)} download={output.id + '.svg'}>
                保存 SVG
              </a>
            </figure>
          )}
          <div className="batch-results">
            <BatchPanel
              key={manifest.plan.batchId}
              items={manifest.items}
              open={(id) => void run(() => read(manifest, id))}
              resume={(values) =>
                run(() =>
                  preview(
                    {
                      ...manifest.plan,
                      rows: manifest.plan.rows.map((r) => ({
                        ...r,
                        parameter: values.get(r.line) ?? r.parameter,
                      })),
                    },
                    manifest.rights,
                  ),
                )
              }
            />
          </div>
        </fieldset>
      )}
    </section>
  );
}
