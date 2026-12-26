import React from 'react';
import {createRoot} from 'react-dom/client';
import {AssetTray} from '../../../apps/workbench/src/components/AssetTray';

const blob = bytes => new Blob([Uint8Array.from(bytes)], {type:'image/png'});
const root = createRoot(document.getElementById('app'));
window.mount = (project, reopened) => {
  const call = (op, extra) => window.bridge({project, op, ...extra});
  let ticket;
  const service = {
    projectId: project, revision: 7,
    list: () => call('list'),
    read: async id => blob(await call('read',{id})),
    preview: async (c, prev) => {
      const p = await call('preview',{id:c.outputId,prev});
      ticket = crypto.randomUUID();
      return {...p,bytes:blob(p.bytes),ticket};
    },
    confirm: key => {
      if (!ticket || key !== ticket) throw Error('Expired preview');
      ticket = undefined;
      return call('confirm');
    }
  };
  const candidates = reopened ? [] : ['a','b'].map(outputId=>({requestId:'r',outputId}));
  root.render(<>
    <header>B06　/　合成 PNG · 无付费生成　/　{navigator.onLine?'联网':'断网'}</header>
    <p>{reopened?'已移走候选目录，重启本地服务并重新打开页面':'候选来自隔离的 B01 台账'}</p>
    <AssetTray service={service} candidates={candidates}/>
  </>);
};
