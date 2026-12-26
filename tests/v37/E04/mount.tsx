import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {VariantBoard} from '../../../apps/workbench/src/components/VariantBoard';
import {saveDraft, type BrandContext} from '../../../apps/workbench/src/v37/studio/brand/library';
import {SvgText} from '../../../apps/workbench/src/v37/studio/TextInspector';
import {installTextFont,scene,openObject,type SceneNode} from '../../../packages/graphic-engine/src/scene';
import type {VariantState} from '../../../packages/graphic-engine/src/variants';

const w=window as any;
const workspace='test-e04';
w.mount=async (initial:any,encoded:string)=>{
  const {font}=await installTextFont(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),'Arial',
    'local-test-only',Object.values<any>(initial.texts)[0].font.sha256);
  const {projectId}=initial.doc.project.identity;
  const asset=initial.doc.project.assets[0];
  const context=():BrandContext=>({projectId,revision:w.state.doc.project.identity.revision,canWrite:!w.readonly,
    authorize:()=>!w.denied,permits:()=>true,logos:[{projectId,baseRev:7,asset,width:720,height:480}]});
  const read=()=>JSON.parse(localStorage.getItem('draft')!);
  w.state=read()??initial;
  w.calls=0;
  if (!read()) {
    await saveDraft(workspace,context(),{id:'mist',name:'雾屿',logoId:asset.id,logoHash:asset.sha256,
      minWidthPx:60,clearSpacePx:10,primary:'#145854',font:'Arial',licenseRef:'kit-use',usage:'内部测试',
      expiresAt:'2099-01-01T00:00:00Z'},0);
    localStorage.setItem('draft',JSON.stringify(initial));
  }
  function Sample(){
    const [state,set]=useState<VariantState>({...w.state,fonts:[font]});
    function draw({layer:l,visible,children}:SceneNode):React.ReactNode {
      if (!visible) return null;
      const image=l.kind==='bitmap'?openObject(state.doc,l,JSON.stringify(initial.images[l.payloadRef])):null;
      return <g key={l.id} transform={'matrix('+l.matrix.join(' ')+')'} data-eu-id={l.euId} opacity={l.opacity}>
        {image?.kind==='bitmap' ? <svg width={image.width} height={image.height}
          viewBox={Object.values(image.crop).join(' ')} overflow="hidden">
          <image width={720} height={480} href={initial.art}/>
        </svg> : <SvgText payload={state.texts[l.payloadRef]!}/>}
        {children.map(draw)}
      </g>;
    }
    return <VariantBoard state={state} context={context} workspace={workspace} renderBoard={id=>{
      const {board,roots}=scene(state.doc,id,()=>undefined);
      return <svg style={{display:'block',width:'100%',height:270}} viewBox={'0 0 '+board.width+' '+board.height}>
        <rect width={board.width} height={board.height} fill="white"/>{roots.map(draw)}
      </svg>;
    }} onCommit={async({base,baseLinks,candidate,links,texts})=>{
      w.calls++;
      const prev=read();
      if(w.reject || prev.doc.project.identity.revision!==base.project.identity.revision ||
          JSON.stringify(prev.links)!==JSON.stringify(baseLinks)) throw Error('STALE_BASE');
      const next=structuredClone({doc:candidate,links,texts});
      next.doc.project.identity.revision++;
      localStorage.setItem('draft',JSON.stringify(next));
      w.state=next;
      set({...next,fonts:[font]});
    }}/>;
  }
  createRoot(document.getElementById('root')!).render(<Sample/>);
};
