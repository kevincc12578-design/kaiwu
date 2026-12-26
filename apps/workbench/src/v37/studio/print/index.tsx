import { useRef, useState } from 'react';
import { sha256Hex, type v37 } from '@kaiwu/core-contracts';
import { openGraphic, packGraphic, type GraphicInput, type GraphicAccess } from '@kaiwu/graphic-engine/archive';
import { boardLosses, renderTypographyBoard } from '@kaiwu/graphic-engine/typography';
import { downloadGraphic } from '../delivery/index.js';
import { geometry, reviewSheet, type SourceProfile } from './pdf.js';

export interface PrintRequest {
  identity:v37.Identity;
  boardId:string;
  pinHash:string;
  sourceHash:string;
  format:'pdf-review';
  sha256:string;
  blob:Blob;
  iccHash?:string;
}

export interface PrintProps {
  input:GraphicInput;
  boardId:string;
  access:GraphicAccess;
  profile?:SourceProfile;
  /** Host checks current project, board, revision, pin, scope, licences and this output hash. */
  authorize:(request:PrintRequest)=>Promise<boolean>;
}

function sheetOf(board:v37.Board) {
  const unit=board.unit==='mm'?1:25.4/board.dpi;
  const [t,r,b,l]=board.bleed;
  return {width:board.width*unit,height:board.height*unit,dpi:board.dpi,
    bleed:[t*unit,r*unit,b*unit,l*unit] as const};
}

export async function exportReview({input,access,boardId,profile,authorize}:PrintProps) {
  const bytes=packGraphic(input,access);
  const snapshot=openGraphic(bytes,access);
  const {project}=snapshot.doc;
  const board=project.boards.find(b=>b.id===boardId);
  if (!board || !board.layerIds.length) throw Error('EMPTY_BOARD');
  const sourceHash=sha256Hex(bytes);
  const source=profile && structuredClone(profile);
  function checkLicense() {
    if (source && (!source.licenseRef || access.scope.authorize('License',source.licenseRef)!==true))
      throw Error('DENIED');
  }
  checkLicense();
  const sheet=sheetOf(board);
  geometry(sheet);
  const losses=boardLosses(snapshot,boardId,'png',access).map(({layerId,reason})=>({layerId,reason}));
  if (sheet.bleed.some(n=>n===0)) losses.push({layerId:boardId,reason:'有边未留出血'});
  if (!source) losses.push({layerId:boardId,reason:'未嵌入授权的 sRGB 源配置'});
  if (project.unresolved.length) losses.push({layerId:boardId,reason:'存在未决业务字段'});

  // Enlarge the render viewport in board units. Only roots translate. Descendants
  // inherit this offset once, so actual E03 off-board background pixels survive.
  const [t,r,bottom,l]=board.bleed;
  const boards=project.boards.map(item=>item!==board ? item : {...item,
    width:item.width+l+r,height:item.height+t+bottom,bleed:[0,0,0,0] as const});
  const layers=project.layers.map(layer=>{
    if (layer.boardId!==boardId || layer.parentId!==null) return layer;
    const [a,b,c,d,x,y]=layer.matrix;
    return {...layer,matrix:[a,b,c,d,x+l,y+t] as const};
  });
  const doc={...snapshot.doc,project:{...project,boards,layers}};
  const {canvas,issues}=await renderTypographyBoard({...snapshot,doc},boardId,access);
  if (issues.length) throw Error(issues.map(i=>i.layerId+' · '+i.code).join('、'));
  const blob=await reviewSheet(canvas,sheet,source);
  const sha256=sha256Hex(new Uint8Array(await blob.arrayBuffer()));
  const {identity,pinHash}=project;
  if (await authorize({identity,boardId,pinHash,sourceHash,format:'pdf-review',
    sha256,blob,iccHash:source?.srgbSha256})!==true) throw Error('DENIED');
  checkLicense();
  if (sha256Hex(packGraphic(input,access))!==sourceHash) throw Error('STALE_BASE');
  return {identity,blob,sha256,sheet,losses,productionAllowed:false as const};
}

export function PrintReview(props:PrintProps) {
  const lock=useRef(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const board=props.input.doc.project.boards.find(b=>b.id===props.boardId);
  const sheet=board && sheetOf(board);
  async function save() {
    if (lock.current) return;
    lock.current=true;
    setBusy(true);
    try {
      const {identity,blob,sha256,losses}=await exportReview(props);
      downloadGraphic(blob,identity.projectId+'-r'+identity.revision+'-'+props.boardId+'-review.pdf');
      setMessage('审阅件 SHA-256 '+sha256+' · '+losses.map(l=>l.layerId+' '+l.reason).join('、'));
    } catch (e) {
      setMessage('导出失败 · '+(e instanceof Error?e.message:String(e)));
    } finally { lock.current=false; setBusy(false); }
  }
  return <section aria-label="印前审阅" style={{overflowWrap:'anywhere'}}>
    {sheet && <p>{sheet.width.toFixed(2)} × {sheet.height.toFixed(2)} mm · {sheet.dpi} dpi
      <br/>出血（上右下左）{sheet.bleed.map(n=>n.toFixed(2)).join(' / ')} mm</p>}
    <p>白底合层，文字和矢量栅格化，字体不嵌入。保留工程包用于修改。
      RGB 未分色，未认证 PDF/X-4，未获印厂签样，禁止生产。</p>
    <button type="button" disabled={busy||!sheet} onClick={save}>下载审阅 PDF</button>
    <div role="status">{busy?'正在渲染并核验许可…':message}</div>
  </section>;
}
