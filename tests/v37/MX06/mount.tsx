import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {bindSpatial,SpatialStage} from '../../../apps/workbench/src/v37/motion/spatial';
import {reopen} from '../../../apps/workbench/src/v37/motion/edit';
import {TimelineEditor} from '../../../apps/workbench/src/v37/motion/TimelineEditor';

window.mount=({input,trusted,rig,payloads,still})=>{
  const scope={...trusted,authorize:(p,id)=>trusted.grants[p]?.includes(id) ?? false};
  const snapshot=reopen(JSON.stringify(input),scope);
  const scene=bindSpatial(snapshot,rig,payloads);
  still.png=Uint8Array.from(still.png);
  function App(){
    const [index,set]=useState(0);
    window.seek=set;
    const [second,toggle]=useState(false);
    window.toggle=toggle;
    const stage=<SpatialStage scene={scene} still={still} index={index} label="日出"/>;
    return <>
      <main>{stage}</main>
      {second && <aside>{stage}</aside>}
      <TimelineEditor snapshot={snapshot} scope={scope} selection={{boardId:'main',ids:['sun']}}
        onSave={async()=>{throw Error('DENIED')}} onFrame={(_,n)=>set(n)}/>
    </>;
  }
  createRoot(document.getElementById('root')).render(<App/>);
};
