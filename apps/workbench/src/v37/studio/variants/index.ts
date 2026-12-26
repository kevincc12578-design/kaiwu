import { loadBrand, type BrandContext } from '../brand/library.js';
import { changeVariants, type VariantAction, type VariantChange, type VariantState } from '@kaiwu/graphic-engine/variants';

export * from '@kaiwu/graphic-engine/variants';

export interface VariantHost {
  workspace:string;
  context:()=>BrandContext;
  // CAS both base revision and sidecar in one transaction. Republish accepted state.
  onCommit:(request:{
    base:VariantState['doc']; baseLinks:VariantState['links'];
    candidate:VariantState['doc']; links:VariantState['links']; texts:VariantState['texts'];
    operation:VariantAction | {type:'undo'};
  })=>Promise<void>;
}

export async function submitVariant(host:VariantHost,state:VariantState,
  request:{action:VariantAction;stamp:string}|{undo:VariantChange['undo']}) {
  const c=host.context();
  const {projectId,revision}=state.doc.project.identity;
  if (c.projectId!==projectId || c.canWrite!==true) throw Error('DENIED');
  if (c.revision!==revision) throw Error('STALE_BASE');
  const {id,version}=state.links.brand;
  await loadBrand(host.workspace,c,id,version);
  const change='undo' in request ? request.undo(state) : changeVariants(state,request.action,request.stamp);
  await host.onCommit({base:state.doc,baseLinks:state.links,candidate:change.doc,
    links:change.links,texts:change.texts,operation:'action' in request ? request.action : {type:'undo'}});
  return change;
}
