import React from 'react';
import { createRoot } from 'react-dom/client';
import { sha256Hex } from '../../../packages/core-contracts/src/index.ts';
import { installTextFont } from '../../../packages/graphic-engine/src/scene.ts';
import { packGraphic, openGraphic } from '../../../packages/graphic-engine/src/archive.ts';
import { PrintReview, exportReview } from '../../../apps/workbench/src/v37/studio/print/index.tsx';

const decode=data=>Uint8Array.from(atob(data),c=>c.charCodeAt(0));
window.mount=async({scope,f,zip,icc})=>{
  const {font}=await installTextFont(decode(f.bytes),f.label,f.license,f.hash);
  const access={fonts:[font],scope:{...scope,authorize:(k,id)=>scope.grants[k]?.includes(id)??false}};
  const bytes=decode(zip);
  const input=openGraphic(bytes,access);
  const profile={bytes:decode(icc),srgbSha256:sha256Hex(decode(icc)),licenseRef:f.license};
  const calls=[];
  const props={input,access,boardId:'main',profile,authorize:async r=>{
    if (r.format!=='pdf-review'||r.sourceHash!==sha256Hex(bytes)||r.identity.revision!==scope.revision||
        r.sha256!==sha256Hex(new Uint8Array(await r.blob.arrayBuffer()))) return false;
    calls.push(r.sha256);
    return true;
  }};
  const failures=[];
  async function denied(change) {
    try { await exportReview({...props,...change}); }
    catch (e) { failures.push(e.message); return; }
    throw Error('unexpected success');
  }
  await denied({access:{...access,scope:{...access.scope,revision:0}}});
  await denied({access:{...access,scope:{...access.scope,authorize:()=>false}}});
  await denied({profile:{...profile,licenseRef:'missing'}});
  await denied({profile:{...profile,srgbSha256:'0'.repeat(64)}});
  await denied({authorize:async()=>false});
  let revoked=false;
  await denied({access:{...access,scope:{...access.scope,authorize:(k,id)=>!revoked&&access.scope.authorize(k,id)}},
    authorize:async()=>{revoked=true; return true}});
  const mutable=structuredClone(input);
  await denied({input:mutable,authorize:async()=>{mutable.extension.notes.push('changed');return true}});
  if (sha256Hex(packGraphic(input,access))!==sha256Hex(bytes)||calls.length) throw Error('mutated');
  createRoot(document.body.appendChild(document.createElement('div'))).render(<PrintReview {...props}/>);
  window.calls=calls;
  return failures;
};
