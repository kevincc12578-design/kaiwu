import { installTextFont } from '@kaiwu/graphic-engine';
import { openGraphic } from '@kaiwu/graphic-engine/archive';
import type { VoiceGrant } from '@kaiwu/live2d-runtime';
import type { v37 } from '@kaiwu/core-contracts';
import { prepareMovie } from './index.js';

type LocalSnapshot = {
  font: {bytes:string;label:string;license:string;hash:string};
  scope: Omit<v37.Scope,'authorize'> & { grants: Record<string,readonly string[]> };
  grant: Omit<VoiceGrant,'revoked'>;
  archive:string;
  boardId: Parameters<typeof prepareMovie>[1];
  mode: Parameters<typeof prepareMovie>[5];
  sourceHash:string;
  manifestSha256:string;
};
const decode=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));

// Runs only in the host's private offline page. Snapshot is passed separately
// from both untrusted files. The host keeps the live withdrawal signal.
export async function openLocal(snapshot:LocalSnapshot, runtime:Parameters<typeof prepareMovie>[2]) {
  const {font:f,scope,grant,boardId,mode,sourceHash,manifestSha256}=snapshot;
  const installed=await installTextFont(decode(f.bytes),f.label,f.license,f.hash);
  try {
    const access={fonts:[installed.font],expectedSha256:sourceHash,
      scope:{...scope,authorize:(key:string,id:string)=>scope.grants[key]?.includes(id)===true}};
    const input=openGraphic(decode(snapshot.archive),access);
    const cancel=new AbortController();
    const movie=await prepareMovie({input,access,font:installed.font},boardId,runtime,
      manifestSha256,{...grant,revoked:cancel.signal},mode);
    return {...movie,revoke:()=>cancel.abort(),close:()=>{movie.close();installed.dispose()}};
  } catch (e) {
    installed.dispose();
    throw e;
  }
}
