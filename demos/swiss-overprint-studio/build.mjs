import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const root=fileURLToPath(new URL('.',import.meta.url))
const repoRoot=path.resolve(root,'../..')
const require=createRequire(import.meta.url)
// Linked worktrees may share the primary checkout's installed packages.
function packageRoot(pkg,dependency) {
  const local=path.resolve(repoRoot,'packages',pkg)
  if(existsSync(path.join(local,'node_modules',dependency))) return local
  const gitDir=execFileSync('git',['rev-parse','--path-format=absolute','--git-common-dir'],
    {cwd:repoRoot,encoding:'utf8'}).trim()
  return path.join(path.dirname(gitDir),'packages',pkg)
}
const esbuild=require(require.resolve('esbuild',{paths:[path.resolve(repoRoot,'packages/compiler'),packageRoot('compiler','esbuild')]}))
const fontRoot=packageRoot('fonts','@fontsource-variable')
const bundle=await esbuild.build({
  entryPoints:[path.join(root,'src/main.ts')],bundle:true,write:false,
  platform:'browser',format:'iife',target:['es2022'],minify:true
})
const js=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const css=readFileSync(path.join(root,'src/styles.css'),'utf8')
const fonts=['Space Grotesk','Inter','JetBrains Mono'].map(name=>{
  const id=name.toLowerCase().replaceAll(' ','-')
  const file=path.join(fontRoot,'node_modules/@fontsource-variable',id,'files',id+'-latin-wght-normal.woff2')
  return `@font-face{font-family:"${name}";font-weight:300 700;src:url(data:font/woff2;base64,${readFileSync(file,'base64')}) format("woff2")}`
}).join('\n')
const assets={}
for(const id of ['bridge-maples','window-cat','ginkgo-eaves','alpine-steeple']) {
  for(const key of [id,id+'-ai']) assets[key]='data:image/jpeg;base64,'+readFileSync(path.join(root,'assets',key+'.jpg'),'base64')
}
const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:,">
<title>开物 · 现代主义套印海报工坊 v2.5</title>
<style>${fonts}
${css}</style></head>
<body><script>window.__KAIWU_BUILTIN_ASSETS__ = ${JSON.stringify(assets)};
${js}
</script></body></html>`
const bytes=Buffer.byteLength(html)
if(/(?:<(?:script|link|img)\b[^>]*\b(?:src|href)\s*=|url\()\s*["']?\s*(?:https?:)?\/\//i.test(html)) {
  throw Error('离线检查失败，检测到外链')
}
if(bytes>=4500000) throw Error(`单文件过大 ${bytes} B`)
const build=path.join(repoRoot,'build')
mkdirSync(build,{recursive:true})
const outputs=[path.join(root,'index.html'),path.join(build,'开物-现代主义套印海报工坊.html')]
for(const file of outputs) writeFileSync(file,html)
const launcher=path.join(root,'Start-Studio.cmd')
if(existsSync(launcher)){
  const copy=path.join(build,'启动-现代主义海报工坊(含AI重绘).cmd')
  copyFileSync(launcher,copy)
  outputs.push(copy)
}
console.log(JSON.stringify({bytes,images:Object.keys(assets).length,externalLinks:0,outputs}))
