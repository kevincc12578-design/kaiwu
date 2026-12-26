import { useEffect, useState, type FormEvent } from 'react';
import { sha256Hex } from '@kaiwu/core-contracts';
import { listBrands, saveDraft, type BrandContext, type BrandVersion } from './library.js';
import './brand.css';

type ReadLogo = (projectId: string, assetId: string) => Promise<Uint8Array>;
type Props = {workspace: string; context: BrandContext; readLogo?: ReadLogo};

function Logo({brand:b,read}: {brand:BrandVersion; read:ReadLogo}) {
  const [url,setUrl] = useState('');
  const [bad,markBad] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setUrl('');
    markBad(false);
    void read(b.projectId,b.logoId).then(bytes => {
      if (!active) return;
      if (sha256Hex(bytes) !== b.logoHash) throw Error('LOGO_CHANGED');
      objectUrl = URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
      setUrl(objectUrl);
    }).catch(() => { if (active) markBad(true); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  },[read,b.projectId,b.logoId,b.logoHash]);
  if (bad) return <strong role="alert">标志读取或校验失败，请核对原件。</strong>;
  return url ? <img alt={b.name+'标志'} src={url} onError={() => markBad(true)}
    style={{maxWidth:'100%',maxHeight:64}}/> : null;
}
type Rows = Awaited<ReturnType<typeof listBrands>>;
const messages: Record<string,string> = {
  LICENSE_EXPIRED:'品牌许可已过期，请核实续期凭据。',
  LOGO_EXPIRED:'标志资产已过期，请重新选择已授权素材。',
  LOGO_CHANGED:'标志缺失、已替换或不属于当前项目，请重新选择。',
  STALE_BASE:'版本冲突，草稿未保存。请重新打开最新版本核对。',
  DENIED:'权限不足或许可未覆盖所选标志、字体和用途。',
  DAMAGED_LIBRARY:'品牌库校验失败，已暂停写入。请从备份恢复。',
};
function explain(code: string) {
  return messages[code] ?? '操作失败，请检查输入、UTC 日期和本地存储。';
}

export function BrandPanel(props: Props) {
  const {projectId,revision} = props.context;
  return <Library key={JSON.stringify([props.workspace,projectId,revision])} {...props}/>;
}

function Library({workspace,context:c,readLogo}: Props) {
  const [rows,setRows] = useState<Rows>();
  const [editing,edit] = useState<BrandVersion>();
  const [reload,refresh] = useState(0);
  const [error,fail] = useState('');
  const [notice,notify] = useState('');
  const [busy,saving] = useState(false);
  const logos = c.logos.filter(l => l.projectId === c.projectId && l.baseRev <= c.revision);
  const logoKey = (id:string,hash:string) => JSON.stringify([id,hash]);
  useEffect(() => {
    let active = true;
    const load = () => listBrands(workspace,c).then(data => {
      if (active) { setRows(data); fail(''); }
    }).catch(e => {
      if (active) { setRows(undefined); fail(explain(e.message)); }
    });
    void load();
    const timer = window.setInterval(load,30000);
    window.addEventListener('focus',load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus',load);
    };
  },[workspace,c,reload]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (key:string) => String(form.get(key) ?? '').trim();
    const logo = logos.find(l => logoKey(l.asset.id,l.asset.sha256) === field('logo'));
    if (!logo) return notify(explain('LOGO_CHANGED'));
    saving(true);
    try {
      await saveDraft(workspace,c,{
        id:field('id'), name:field('name'), logoId:logo.asset.id, logoHash:logo.asset.sha256,
        minWidthPx:Number(field('width')), clearSpacePx:Number(field('space')),
        primary:field('primary'), font:field('font'), usage:field('usage'),
        licenseRef:field('license'), expiresAt:field('expiry'),
      },editing?.version ?? 0);
      notify('已保存本机草稿，原画板保持不变。');
      edit(undefined);
      if (event.target instanceof HTMLFormElement) event.target.reset();
    } catch (e) {
      notify(explain(e instanceof Error ? e.message : ''));
    } finally {
      saving(false);
      refresh(n => n+1);
    }
  }

  return <section className="kw-brand" aria-label="品牌资产库">
    <h3>品牌资产库 · {c.projectId}</h3>
    <small>仅存本机草稿，使用前需重新核验许可。</small>
    {error && <p role="alert">{error}</p>}
    {rows?.map(({brand:b,issue}) => <article key={b.id}>
      {!issue && readLogo && <Logo key={b.version} brand={b} read={readLogo}/>}
      <button type="button" disabled={busy} onClick={() => { edit(b); notify(''); }}>
        <i style={{backgroundColor:b.primary}}/>{b.name} · v{b.version}
      </button>
      <small>{b.id} · {b.font} · {b.primary}</small>
      <small>{b.logoId} · 最小宽 {b.minWidthPx} px · 留白 {b.clearSpacePx} px</small>
      <small>{b.usage} · {b.licenseRef} · 截止 {b.expiresAt}</small>
      {issue && <strong role="alert">{explain(issue)}</strong>}
    </article>)}
    <button type="button" disabled={busy} onClick={() => { edit(undefined); notify(''); refresh(n=>n+1); }}>
      新建品牌
    </button>
    {!c.canWrite && <p>当前仅可查看</p>}
    {!logos.length && <p>请先在本项目入库已获许可的标志。</p>}
    <form key={JSON.stringify([editing?.id,editing?.version])} onSubmit={submit}>
      <fieldset disabled={!c.canWrite || !rows || !!error || busy}>
        <legend>{editing ? '从 v'+editing.version+' 新建版本' : '登记品牌'}</legend>
        <label>品牌编号<input required name="id" readOnly={!!editing} defaultValue={editing?.id}/></label>
        <label>品牌名称<input required name="name" defaultValue={editing?.name}/></label>
        <label>已入库标志<select required name="logo" defaultValue={editing ? logoKey(editing.logoId,editing.logoHash) : ''}>
          <option value="">选择项目标志</option>
          {logos.map(({asset:a,width,height}) => <option key={a.id} value={logoKey(a.id,a.sha256)}>
            {a.id} · {width}×{height} · {a.sha256.slice(0,10)} · {a.licenseRef}
            {a.retentionUntil && (Date.parse(a.retentionUntil)<=Date.now() ? ' 已过期' : ' 至 '+a.retentionUntil)}
          </option>)}
        </select></label>
        <label>最小宽度（px）<input name="width" required type="number" min="0.01" step="any" defaultValue={editing?.minWidthPx}/></label>
        <label>四周留白（px）<input name="space" required type="number" min="0.01" step="any" defaultValue={editing?.clearSpacePx}/></label>
        <label>主色<input type="color" name="primary" defaultValue={editing?.primary}/></label>
        <label>字体名称<input required name="font" defaultValue={editing?.font}/></label>
        <label>品牌与字体许可编号<input required name="license" defaultValue={editing?.licenseRef}/></label>
        <label>授权用途<input required name="usage" defaultValue={editing?.usage}/></label>
        <label>许可截止时间（UTC）<input required name="expiry" placeholder="YYYY-MM-DDT00:00:00Z" defaultValue={editing?.expiresAt}/></label>
        <button disabled={!logos.length} type="submit">保存草稿</button>
      </fieldset>
    </form>
    <output aria-live="polite">{notice}</output>
  </section>;
}
