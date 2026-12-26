import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {installTextFont,textRef} from '../../../packages/graphic-engine/src/scene';
import {lettering} from '../../../apps/workbench/src/v37/motion/poster';
import {bindSpatial} from '../../../apps/workbench/src/v37/motion/spatial';
import {reopen} from '../../../apps/workbench/src/v37/motion/edit';
import {reflowPoster,ResponsiveStage} from '../../../apps/workbench/src/v37/motion/responsive';

window.mount=async({source,trusted,links,anchors,hash,input,rig,payloads,still})=>{
  const scope={...trusted,authorize:(purpose,id)=>trusted.grants[purpose]?.includes(id)??false};
  const bytes=new Uint8Array(await (await fetch('/font')).arrayBuffer());
  const {font}=await installTextFont(bytes,'黑体','local-test-only',hash);
  const {fields}=lettering(font);
  const posters=reflowPoster(reopen(JSON.stringify(source),scope),font,
    {links,fonts:[font],texts:{[textRef(fields.date)]:fields.date}},anchors);
  const spatial={scene:bindSpatial(reopen(JSON.stringify(input),scope),rig,payloads),
    label:'山景',still:{...still,png:Uint8Array.from(still.png)}};
  function Host(){
    const [size,resize]=useState(0);
    const [index,seek]=useState(0);
    const poster=posters[size];
    window.seek=seek;
    return <>
      {posters.map(({board},i)=><button key={board.id} onClick={()=>resize(i)}>{board.id}</button>)}
      <input aria-label="帧位置" type="range" min="0" max="239" value={index}
        onChange={e=>seek(e.currentTarget.valueAsNumber)}/>
      <main style={{width:poster.board.width}}><ResponsiveStage {...{poster,index,spatial}}/></main>
    </>;
  }
  createRoot(document.getElementById('root')).render(<Host/>);
};
