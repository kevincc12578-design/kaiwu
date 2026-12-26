import {useState} from 'react';
import {loadBrand, type BrandContext, type BrandVersion} from '../brand/library';

type Size = {id:string; width:number; height:number};
type Row = {line:number; sku:string; name:string; model:string; date:string;
  parameter:string; photoId:string; qrId:string};
type Brand = Pick<BrandVersion, 'id'|'version'|'logoId'|'logoHash'|'primary'|'font'|
  'licenseRef'|'minWidthPx'|'clearSpacePx'>;
export type Plan = {projectId:string; baseRev:number; batchId:string; sourceRef:string;
  approvalRef:string; brand:Brand; rows:Row[]; sizes:[Size,Size,Size]};
const labels = {DONE:'已完成', QUEUED:'待续跑', MISSING_PARAMETER:'缺参数', RECONCILE:'待核账'};
export type Item = {line:number; sku:string; size:Size; requestId:string; retries:number;
  state:keyof typeof labels; output?:{id:string; sha256:string}};

// TSV from a spreadsheet. Keep empty cells and physical source line numbers.
export function importRows(tsv:string):Row[] {
  const lines = tsv.replace(/^\uFEFF/,'').split(/\r?\n/);
  if (lines.shift() !== 'sku\tname\tmodel\tdate\tparameter\tphotoId\tqrId')
    throw Error('表头应为 sku、name、model、date、parameter、photoId、qrId，用制表符分隔');
  const seen = new Set<string>();
  const rows:Row[] = [];
  lines.forEach((line,i)=>{
    if (!line.trim()) return;
    const fields = line.split('\t').map(v=>v.trim());
    const [sku,name,model,date,parameter,photoId,qrId] = fields;
    if (fields.length!==7 || !sku || !name || !model || !date || parameter===undefined ||
        !photoId || !qrId || seen.has(sku)) throw Error(`第 ${i+2} 行缺字段或编号重复`);
    seen.add(sku);
    rows.push({line:i+2,sku,name,model,date,parameter,photoId,qrId});
  });
  if (!rows.length) throw Error('没有产品记录');
  return rows;
}

export async function prepareBatch(workspace:string, context:BrandContext,
  meta:Pick<Plan,'batchId'|'sourceRef'|'approvalRef'|'sizes'>,
  brandId:string, version:number, tsv:string):Promise<Plan> {
  if (!context.canWrite) throw Error('DENIED');
  const rows = importRows(tsv);
  const {id,logoId,logoHash,primary,font,licenseRef,minWidthPx,clearSpacePx} =
    await loadBrand(workspace, context, brandId, version);
  return {...meta, projectId:context.projectId, baseRev:context.revision, rows,
    brand:{id,version,logoId,logoHash,primary,font,licenseRef,minWidthPx,clearSpacePx}};
}

// The host owns current revision, sample review, writes, and refreshing the returned manifest.
export function BatchPanel({items, resume, open}:{
  items:readonly Item[];
  resume:(fills:ReadonlyMap<number,string>)=>Promise<void>;
  open:(id:string)=>void;
}) {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const missing = new Map(items.filter(i=>i.state==='MISSING_PARAMETER').map(i=>[i.line,i.sku]));
  return <section aria-label="批次恢复">
    <h3>批次恢复</h3>
    <p>{(Object.keys(labels) as Item['state'][]).map(k=>
      `${labels[k]} ${items.filter(i=>i.state===k).length}`).join(' · ')}</p>
    <form onSubmit={async e=>{
      e.preventDefault();
      if (busy) return;
      const form = e.currentTarget;
      const data = new FormData(form);
      const fills = new Map<number,string>();
      for (const line of missing.keys()) {
        const value = String(data.get(String(line))??'').trim();
        if (value) fills.set(line,value);
      }
      setError(''); setBusy(true);
      try { await resume(fills); }
      catch { setError('续跑未完成，请重开批次核对修订、授权和作业记录。'); }
      finally { setBusy(false); }
    }}>
      {[...missing].map(([line,sku])=><label key={line}>第 {line} 行 · {sku} 参数
        <input name={String(line)} maxLength={256} disabled={busy}/></label>)}
      <button disabled={busy||!items.some(i=>i.state==='QUEUED'||i.state==='MISSING_PARAMETER')}>
        {busy?'处理中…':'补齐并续跑'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
    <table><thead><tr><th>行号</th><th>编号</th><th>规格</th><th>状态</th><th>重试</th><th>成品</th></tr></thead>
      <tbody>{items.map(i=><tr key={i.requestId}><td>{i.line}</td><td>{i.sku}</td>
        <td>{i.size.id} {i.size.width} × {i.size.height}</td><td>{labels[i.state]}</td>
        <td>{i.retries}</td><td>{i.output && <button type="button" title={i.output.sha256}
          onClick={()=>open(i.output!.id)}>打开</button>}</td></tr>)}</tbody>
    </table>
  </section>;
}