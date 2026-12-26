// Local interactive launcher. Keep approval codes on the operator's terminal.
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
import {once} from 'node:events';

const repo=fileURLToPath(new URL('../../',import.meta.url));
const args=process.argv.slice(2);
const arg=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const project=arg('--project','poster-test');
if(!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(project))throw Error('工程编号无效');
const root=resolve(arg('--root',join(process.env.ORCA_CHAT_SCRATCH_DIR||process.cwd(),'C08-local')));
const data=resolve(arg('--data',join(root,'data')));
const bin=resolve(arg('--bin',process.env.KAIWU_STUDIO_BIN||join(repo,'cpp','bin',
  process.platform==='win32'?'kaiwu.exe':'kaiwu')));
for(const path of [bin,join(repo,'apps/workbench/dist/index.html')])
  if(!existsSync(path))throw Error('缺少本机构建 '+path);
const tmp=join(root,'tmp');
mkdirSync(tmp,{recursive:true});
const env={...process.env,TMP:tmp,TEMP:tmp,TMPDIR:tmp,KAIWU_DATA_DIR:data,
  KAIWU_TRUST_ROOT_DIR:join(root,'trust'),KAIWU_REPO_ROOT:repo,KAIWU_DAEMON_PORT:'0',
  KAIWU_TEMPLATES_ROOT:join(repo,'apps/workbench/templates/v34')};
const check=args.includes('--check');
const cli=spawn(bin,['workbench','--control-port','0','--preview-port','0'],{env,cwd:repo,windowsHide:true,stdio:['ignore','pipe','inherit']});
const done=once(cli,'exit');
const stop=()=>{if(cli.exitCode===null&&!cli.killed)cli.kill()};
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
let launched=false;
const timeout=setTimeout(()=>{console.error('启动超时');stop()},25000);
try {
  for await(const line of createInterface({input:cli.stdout})){
    if(!check)console.log(line);
    const origin=/Control Server: (http:\/\/127\.0\.0\.1:\d+)$/.exec(line)?.[1];
    if(!origin||launched)continue;
    clearTimeout(timeout);
    const url=origin+'/?studio='+project;
    if(check){
      const html=await (await fetch(url)).text();
      const token=/name="kaiwu-session" content="([^"]+)"/.exec(html)?.[1];
      if(!token)throw Error('工作台会话缺失');
      const response=await fetch(origin+'/api/v1/studio/projects/'+project+'/snapshot',{
        headers:{'x-kaiwu-session':token,Origin:origin}});
      if(!response.ok)throw Error('无法读取工程 '+response.status);
      const result=await response.json();
      if(result.data?.project?.identity?.projectId!==project)throw Error('工程编号不匹配');
      console.log(project,'r'+result.data.project.identity.revision);
      launched=true;stop();break;
    }
    console.log('创作工程',url,'\n数据目录',data,'\n请保留此窗口用于本机核准。按 Ctrl+C 关闭服务。');
    launched=true;
    if(process.platform==='win32'&&!args.includes('--no-browser'))
      spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.error('请在浏览器打开以上地址'));
  }
} finally {clearTimeout(timeout);stop();await done}
if(!launched)process.exitCode=1;
