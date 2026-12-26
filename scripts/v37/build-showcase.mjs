// Windows release rehearsal. Only a new output directory is ever populated.
import assert from 'node:assert/strict';
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';

const {values:args} = parseArgs({options:{
  out:{type:'string'}, bin:{type:'string'}, 'skip-build-check':{type:'boolean'}, help:{type:'boolean'},
}});
if (args.help) {
  console.log(String.raw`node scripts/v37/build-showcase.mjs --out <OUTPUT_DIR> [--bin <KAIWU_EXE_PATH>] [--skip-build-check]
Windows · Node 24 · Chrome · playwright-core · Python with Pillow · simhei.ttf
Use a NEW directory. The default executable is cpp\bin\kaiwu.exe.
--skip-build-check skips the executable version probe only. No compilation is performed.
Creates four local projects and runs real Chrome reopens and launcher checks.`);
  process.exit(0);
}
assert(args.out?.trim(), '需要 --out <新目录>，详见 --help');
const repo = fileURLToPath(new URL('../../', import.meta.url));
const out = resolve(args.out);
const bin = resolve(args.bin ?? process.env.KAIWU_STUDIO_BIN ?? join(repo,'cpp','bin','kaiwu.exe'));
const font = 'C:\\Windows\\Fonts\\simhei.ttf';
const dist = 'apps/workbench/dist', templates = 'apps/workbench/templates/v34';
const opener = 'scripts/v37/open-c08.mjs', assetDir = 'assets/v37/showcase';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const read = path => readFileSync(path,'utf8');
const run = (file,argv,options={}) => execFileSync(file,argv,{cwd:repo,windowsHide:true,timeout:15000,...options});
const python = process.env.MEDIA_PYTHON || 'python';
const viewport = {width:1440,height:900};
const limit = 2_090_000;
const coldStartMs = {};
const scenarios = [];
const patches = new Map();
const entries = [
  ['Lamp','c08-lamp',7,'lamp-hero'],
  ['Channels','std-test',3,'industrial-hero'],
  ['Edited','std-test',9,'spring-hero'],
  ['Notebook','kbwire-demo',4,'lamp-hero'],
];
const manifest = JSON.parse(read(join(repo,assetDir,'manifest.json')));
assert.equal(manifest.schema,'kw37.showcase-assets.v1');
assert.equal(manifest.provider,'gflow');
const assets = new Map(manifest.assets.map(a=>[a.id,a]));
assert.equal(manifest.assets.length,3);
for (const id of new Set(entries.map(e=>e[3]))) {
  const a = assets.get(id);
  assert.equal(a.file,assetDir+'/'+id+'.png');
  assert.equal(a.provider,'gflow');
  assert.equal(a.model,'nano2');
  assert(a.taskId && a.flowProjectId && a.flowMediaId);
  const png = readFileSync(join(repo,a.file));
  assert.equal(sha(png),a.sha256,id);
  assert.equal(png.length,a.bytes);
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[24],png[25]],[a.width,a.height,8,2]);
  console.log(id,a.width+'×'+a.height,a.sha256);
}
assert(!existsSync(out),'输出目录已存在，请另选新目录以保护已有工程');
for (const path of [font,bin,join(repo,dist,'index.html'),join(repo,templates,'manifest.json'),join(repo,opener)])
  assert(statSync(path).isFile(),path);
const commit = run('git',['rev-parse','HEAD']).toString().trim();
assert.match(commit,/^[a-f0-9]{40}$/);
if (!args['skip-build-check']) assert.match(run(bin,['--version']).toString(),/^kaiwu 3\./);
run(python,['-B','-c','from PIL import Image, ImageOps']);
const {chromium} = await import('playwright-core');

// Native C++20 workbench registry looks up these packages at runtime, including
// when the worktree shares the parent's pnpm installation.
function fontSource(name) {
  for (let dir=repo; ; dir=dirname(dir)) {
    for (const modules of ['packages/fonts/node_modules','node_modules']) {
      const path = join(dir,modules,name);
      if (existsSync(join(path,'package.json'))) return realpathSync(path);
    }
    if (dirname(dir)===dir) throw Error('缺少工作台字体依赖 '+name);
  }
}
const fonts = Object.keys(JSON.parse(read(join(repo,'packages/fonts/package.json'))).dependencies)
  .filter(name=>name.startsWith('@fontsource')).map(name=>[name,fontSource(name)]);
function copy(source,target) {
  cpSync(source,join(out,target),{recursive:true,dereference:true,force:false,errorOnExist:true});
}
const input = id => join(out,'inputs',id+'.png');
function pack() {
  mkdirSync(dirname(out),{recursive:true});
  mkdirSync(out);
  copy(bin,'kaiwu.exe');
  for (const path of [dist,templates,opener,'cpp/assets/registry-catalog.json']) copy(join(repo,path),path);
  for (const [name,path] of fonts) copy(path,join('node_modules',name));
  copy(join(repo,assetDir,'manifest.json'),'inputs/manifest.json');
  for (const a of assets.values()) {
    copy(join(repo,a.file),'inputs/'+a.id+'.png');
    assert.equal(sha(readFileSync(input(a.id))),a.sha256);
  }
  for (const [name,id] of entries) {
    mkdirSync(join(out,'runtime',name,'tmp'),{recursive:true});
    if (name!=='Edited') mkdirSync(join(out,'data',name),{recursive:true});
    const lines = ['@echo off','setlocal','chcp 65001 >nul',
      'set "KAIWU_PROVIDER_ROOT="','set "KAIWU_MEDIA_TOKEN="','set "KAIWU_TRIAL_PIN="',
      'node "%~dp0scripts\\v37\\open-c08.mjs" --root "%~dp0runtime\\'+name+'" --data "%~dp0data\\'+name+
      '" --bin "%~dp0kaiwu.exe" --project '+id+' %*',
      'set "RESULT=%ERRORLEVEL%"','if not "%RESULT%"=="0" if "%~1"=="" pause','exit /b %RESULT%',''];
    writeFileSync(join(out,'Open-'+name+'.cmd'),lines.join('\r\n'));
  }
  const receipts = manifest.assets.map(a=>[a.id+' · '+a.provider+' '+a.model+' · '+a.usage,
    'taskId '+a.taskId,'flowProjectId '+a.flowProjectId,'flowMediaId '+a.flowMediaId,'SHA-256 '+a.sha256].join('\r\n'));
  writeFileSync(join(out,'使用说明.txt'),['\ufeff开物 v3.7 · 本机展示　'+commit,
    '仅限本机展示，未获商用或发布签批。需要 Node 24 和 Chrome。双击入口，保留核准终端，结束时按 Ctrl+C。',
    'Open-Lamp.cmd　点「读取快照」进入橙屿造物灯展 r7。PNG 和工程包见 outputs\\Lamp。',
    'Open-Channels.cmd　精密传动七版 r3。Open-Edited.cmd　独立副本 r9，横版、方版和竖版已改为春季新品。',
    '这两个入口点「标准图形工程」，选择本机授权字体 '+font+'，确认授权后点「读取标准工程」。交付文件见 outputs\\Channels。',
    'Open-Notebook.cmd　点「读取快照」进入错题本 r4。两条复测通过，仍需独立签核。',
    '编辑前备份整个目录。核对修订与终端摘要后输入一次码，勿转交核准码或信任目录。ZIP 单独不能恢复授权。',
    'inputs 内含 gflow Nano Banana 2.1 原图与清单。生成时间 '+manifest.generatedAt,...receipts].join('\r\n\r\n'));
}

function timed(key,start,max,target) {
  const ms = coldStartMs[key] = Math.ceil(performance.now()-start);
  console.log(key,ms+' ms',ms>=target?'高于目标':'');
  assert(ms<max,key+' 冷开超限 '+ms+' ms');
}

function controls(page,s,terminal) {
  const button = name => page.getByRole('button',{name,exact:true});
  const field = name => page.getByLabel(name,{exact:true});
  const click = name => button(name).click();
  const rev = n => page.locator((s.projectId==='std-test'?'.standard-open':'.poster-open')+' header strong')
    .filter({hasText:new RegExp(s.projectId+'.*修订 '+n+'(?!\\d)')}).waitFor();
  async function approve() {
    const review = page.getByRole('dialog',{name:'人工核准'});
    const hash = (await review.locator('code').innerText()).trim();
    assert.match(hash,/^[a-f0-9]{64}$/);
    const pattern = new RegExp('(?:Studio|Standard) '+s.projectId+' [^\\r\\n]*digest='+hash+' code=([a-f0-9]{10})','g');
    let code;
    for (let i=0;i<100&&!code;i++) {
      code = [...terminal().matchAll(pattern)].at(-1)?.[1];
      if (!code) await delay(25);
    }
    assert(code,'未找到对应工程与摘要的一次性核准码');
    await review.getByLabel('终端核准码').fill(code);
    await click('确认写入');
    await review.waitFor({state:'detached'});
  }
  async function save(action,n) {
    await click(action);
    await approve();
    await rev(n);
    console.log(s.name,'r'+n);
  }
  async function deliver(action,suffix,approval=false) {
    const [download] = await Promise.all([page.waitForEvent('download',{timeout:30000}),
      (async()=>{await click(action); if (approval) await approve()})()]);
    const file = download.suggestedFilename();
    assert.equal(file,'开物-'+s.projectId+'-r'+s.revision+suffix);
    const path = join(out,'outputs',s.name==='Lamp'?'Lamp':'Channels',file);
    await download.saveAs(path);
    const bytes = readFileSync(path);
    assert(bytes.length>100);
    if (suffix.endsWith('.png')) {
      const size = await page.evaluate(async b64=>{
        const img = new Image();
        img.src='data:image/png;base64,'+b64;
        await img.decode();
        return [img.naturalWidth,img.naturalHeight];
      },bytes.toString('base64'));
      assert.deepEqual(size,s.name==='Lamp'?[1080,600]:s.name==='Channels'?[1080,1920]:[1920,1080]);
    } else if (suffix.endsWith('.zip')) assert.equal(bytes.readUInt16BE(),0x504b);
    else assert.match(bytes.toString(),/<html|<!doctype/i);
    console.log(file,bytes.length,sha(bytes));
  }
  return {page,s,button,field,click,rev,approve,save,deliver};
}


async function createPoster(ui) {
  const {s,page,field,click,save} = ui;
  const notebook = s.name==='Notebook';
  await click('新建工程');
  for (const [label,value] of Object.entries({
    '工程编号':s.projectId,'商标文字':'橙屿造物','展位号':'D-18','原始标题':'新灯展','原始日期':'03.12',
    '人工意见一 · 标题':notebook?'春灯展':'标题改为一盏春光','人工意见二 · 日期':'开展日改为 03.19',
    '本机使用许可依据':'gflow nano2 棚拍台灯主图 · 仅限本机展示',
  })) await field(label).fill(value);
  await page.locator('.poster-new [name=image]').setInputFiles(input('lamp-hero'));
  await page.locator('[name=licensed]').check();
  await save('核对首稿',1);
}
async function confirmField({field},key,value) {
  await field(key).fill(value);
  await field('确认'+key+'内容').check();
}
async function lamp(ui) {
  const {page,field,save,approve,rev,deliver} = ui;
  await createPoster(ui);
  await confirmField(ui,'标题','一盏春光');
  await confirmField(ui,'日期','03.19');
  await field('装饰条颜色').fill('#db5428');
  await save('审阅并保存',2);
  await page.locator('[data-row=accent]').click();
  await page.getByTestId('kw37-board').press('ArrowRight');
  await approve();
  await rev(3);
  await save('撤销上次保存',4);
  await field('驳回原因').fill('标题需复核');
  await save('核准驳回',5);
  await field('确认标题内容').check();
  await save('审阅并保存',6);
  await confirmField(ui,'标题','一盏春光 · 加场');
  await save('审阅并保存',7);
  await deliver('工程另存为','.kw37.zip');
  await deliver('导出 PNG','-poster.png');
}

async function notebook(ui) {
  const {page,field,click,button,save} = ui;
  await createPoster(ui);
  async function log(cause) {
    await click('检查并定位');
    await click('登记错题');
    await field('根因').selectOption(cause);
    await click('提交归因');
  }
  async function repair(n) {
    await click('复现旧错并提交修复');
    await click('运行正反例复测');
    await button('核验签核并结案').nth(n-1).waitFor();
  }
  await log('KNOWLEDGE');
  await click('核验脱敏复现');
  await page.getByText(/只在原工程保留/).waitFor();
  await confirmField(ui,'标题','春灯展');
  await save('审阅并保存',2);
  await click('发起复测');
  await page.getByText(/字段确认通过，未自动结案/).waitFor();
  await repair(1);
  // This intentional negative control belongs to construction, never the clean reopen.
  await click('核验签核并结案');
  await page.getByText(/缺少独立签核/).waitFor();
  await field('驳回原因').fill('核对标题');
  await save('核准驳回',3);
  await log('CONFLICT');
  await page.getByText(/根因 · 资料冲突/).waitFor();
  await confirmField(ui,'标题','春季灯展');
  await save('审阅并保存',4);
  await repair(2);
}

async function expand(summary) {
  await summary.waitFor();
  if (!await summary.evaluate(el=>el.closest('details').open)) await summary.click();
}
const channelsMenu = page => expand(page.locator('.channel-tools > summary'));
async function channels({page,field,save,deliver}) {
  await page.locator('.standard [name=image]').setInputFiles(input('industrial-hero'));
  await field('授权依据').fill('gflow nano2 精密传动主图 · 仅限本机展示');
  await field('标题').fill('精密传动新品');
  await save('预览新稿',1);
  await channelsMenu(page);
  await field('品牌文字').fill('砺川工业');
  await field('人工日期').fill('2027.03.18');
  await save(/工业新品/,2);
  await channelsMenu(page);
  await field('人工日期').fill('2027.03.25');
  await save('同步日期到七版',3);
  await field('画板').selectOption('wide');
  await deliver('工程另存为','.kw37.zip');
  await channelsMenu(page);
  await deliver('静态海报 PNG','-story-poster.png',true);
}

// Preserve the camera's silhouette even for the shallow square-board photo strip.
// The engine stores the WHOLE composited RGBA image, unfiltered deflate, as hex.
// Predict the cost including untouched pixels. Only reduce colours if necessary.
const cropProgram = String.raw`
import sys, zlib
from PIL import Image, ImageOps
src = Image.open(sys.argv[1]).convert('RGB')
photo = Image.open(sys.argv[2]).convert('RGB')
x,y,w,h = map(int,sys.argv[3:])
assert 0 <= x < x+w <= src.width and 0 <= y < y+h <= src.height
# The subject in the manifest photo occupies x=114..327 and y=78..260.
scale = min(max(w/photo.width,h/photo.height), w/248, h/216)
sw,sh = round(scale*photo.width),round(scale*photo.height)
tile = photo.resize((sw,sh),Image.Resampling.LANCZOS)
if sw<w:
    left = (w-sw)//2
    padded = Image.new('RGB',(w,sh))
    padded.paste(tile,(left,0))
    if left:
        padded.paste(tile.crop((0,0,4,sh)).resize((left,sh)),(0,0))
    padded.paste(tile.crop((sw-4,0,sw,sh)).resize((w-sw-left,sh)),(left+sw,0))
    tile = padded
tile = ImageOps.fit(tile,(w,h),method=Image.Resampling.LANCZOS)
for colors in (0,256,192,128,96,64):
    patch = tile if not colors else tile.quantize(colors).convert('RGB')
    result = src.copy()
    result.paste(patch,(x,y))
    raw = result.convert('RGBA').tobytes()
    stride = src.width*4
    size = 57+len(zlib.compress(b''.join(b'\0'+raw[i:i+stride] for i in range(0,len(raw),stride))))
    if size <= 249000:
        patch.save(sys.stdout.buffer,format='PNG')
        break
else:
    raise ValueError('redraw exceeds per-image storage budget')
`;
async function redraw(ui,id,n) {
  const {page,click,save} = ui;
  await page.locator('[data-row="'+id+'-image"]').click();
  await expand(page.getByText('限定区域重绘 · 本机 PNG',{exact:true}));
  await page.getByLabel('我获准在此图片').check();
  const box = await Promise.all(['left','top','cw','ch'].map(async key=>
    Number(await page.locator('.gs-objects [name='+key+']').inputValue())));
  const buffer = run(python,['-B','-c',cropProgram,input('industrial-hero'),input('spring-hero'),...box.map(String)]);
  assert.deepEqual([buffer.readUInt32BE(16),buffer.readUInt32BE(20),buffer[24],buffer[25]],[box[2],box[3],8,2]);
  const panel = page.locator('.gs-redraw');
  for (const [j,v] of [...box,0].entries()) await panel.locator('input[type=number]').nth(j).fill(String(v));
  await click('裁切授权区域');
  await panel.locator('input[type=file]').setInputFiles({name:id+'.png',mimeType:'image/png',buffer});
  await panel.locator('input[type=checkbox]').check();
  await click('合成预览');
  const result = await panel.locator('img[alt="合成预览"]').evaluate(async img=>{
    await img.decode();
    const bytes = await (await fetch(img.src)).arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256',bytes);
    return {size:bytes.byteLength,hash:Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')};
  });
  assert.notEqual(result.hash,assets.get('industrial-hero').sha256);
  patches.set(id,result);
  const hexBytes = 2*(assets.get('industrial-hero').bytes + [...patches.values()].reduce((t,v)=>t+v.size,0));
  console.log(id,'裁切',box,'贴图',buffer.length,'合成',result.size,'累计图片十六进制字节',hexBytes,'上限',limit);
  assert(hexBytes<limit,'合成素材超限');
  await save('交给工程审阅',n);
}
async function typography({page,field},id) {
  await field('画板').selectOption(id);
  await page.locator('[data-row="'+id+'-title"]').click();
  await expand(page.getByText('高级排版与效果',{exact:true}));
  return page.locator('.kw-typography');
}
async function edited(ui) {
  let n = 3;
  for (const id of ['wide','square','story']) {
    const panel = await typography(ui,id);
    await panel.locator('textarea').fill('春季\n新品');
    await ui.save('提交提案',++n);
    await redraw(ui,id,++n);
  }
  assert.equal(n,9);
}

async function editedExports(ui) {
  for (const [id,patch] of patches) {
    const panel = await typography(ui,id);
    assert.equal(await panel.locator('textarea').inputValue(),'春季\n新品');
    assert.equal(await heroHash(ui.page),patch.hash,id+' 重开合成图不符');
    if (id==='wide') {
      await panel.getByLabel('导出预检').selectOption('png');
      await ui.deliver('请求导出副本','-wide.png');
    }
  }
  await channelsMenu(ui.page);
  await ui.deliver('离线动态 HTML','-wide-motion.html',true);
}


async function heroHash(page) {
  const src = await page.locator('svg[data-testid=kw37-board] image').getAttribute('href');
  assert(src?.startsWith('data:image/png;base64,'),'主图未加载');
  return sha(Buffer.from(src.split(',')[1],'base64'));
}
async function inspect(ui) {
  const {s,page,field,button} = ui;
  await page.getByTestId('kw37-board').waitFor();
  if (s.projectId==='std-test') {
    assert.equal(await field('画板').locator('option').count(),7);
    assert.equal(await field('画板').inputValue(),'wide');
  } else if (s.name==='Lamp') {
    assert.equal(await field('标题').inputValue(),'一盏春光 · 加场');
    assert.equal(await field('日期').inputValue(),'03.19');
    assert.equal(await page.getByLabel(/^确认(标题|日期)内容$/).count(),0);
  } else {
    await button('核验签核并结案').nth(1).waitFor();
    assert.equal(await page.locator('.kw-notebook article').filter({hasText:/服务端正反例复测\s*·\s*通过/}).count(),2);
    // Require readable text in the first viewport, without scrolling to the notebook.
    await page.waitForFunction(()=>{
      const walker = document.createTreeWalker(document.querySelector('.poster-open'),NodeFilter.SHOW_TEXT);
      const visible = [];
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          const x = r.left+r.width/2, y = r.top+r.height/2;
          if (x>innerWidth*.63 && y>0 && y<innerHeight && node.parentElement.contains(document.elementFromPoint(x,y)))
            visible.push(node.textContent);
        }
      }
      return visible.some(t=>/错题/.test(t)) && visible.some(t=>/复测|待签核|待独立|已修复|待复核/.test(t)&&!t.includes('发起复测'));
    },null,{timeout:5000});
  }
  assert.equal(await heroHash(page),s.name==='Edited'?patches.get('wide').hash:s.heroAssetSha256);
  const stats = await page.evaluate(async()=>{
    await document.fonts.ready;
    const board = document.querySelector('svg[data-testid=kw37-board]');
    const img = new Image();
    img.src=board.querySelector('image').getAttribute('href');
    await img.decode();
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const studio = document.querySelector('.standard-open,.poster-open');
    const candidates = [...studio.querySelectorAll('svg[data-testid=kw37-board], img[alt="高级排版效果"], figure > svg, .gs-stage canvas, [aria-label="画板预览"] canvas')];
    if (!candidates.includes(board)) throw Error('未找到工作室主画板');
    const visible = await new Promise(done=>{
      const observer = new IntersectionObserver(rows=>{
        observer.disconnect();
        done(rows.filter(r=>r.intersectionRect.width>0 && r.intersectionRect.height>0 &&
          r.target.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(r=>r.target));
      });
      candidates.forEach(el=>observer.observe(el));
    });
    return {main:visible.includes(board),visibleCanvases:visible.length,
      horizontalOverflowPx:Math.max(0,document.documentElement.scrollWidth-innerWidth,studio.scrollWidth-studio.clientWidth)};
  });
  assert(stats.main,'主画布不在首屏');
  s.visibleCanvases=stats.visibleCanvases;
  s.horizontalOverflowPx=stats.horizontalOverflowPx;
  assert.equal(s.visibleCanvases,1,s.name+' 画布数量');
  assert.equal(s.horizontalOverflowPx,0,s.name+' 横向溢出');
  const path = join(out,s.previewScreenshot);
  await page.screenshot({path,fullPage:false,animations:'disabled'});
  const bytes = readFileSync(path);
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1440,900]);
  s.previewSha256=sha(bytes);
}

async function navigate(ui,origin,reopen) {
  const {s,page,field,click,rev} = ui;
  const start = performance.now();
  await page.goto(reopen?origin+'/?studio='+s.projectId:origin,{timeout:5000,waitUntil:'load'});
  if (!reopen) {
    if (s.name==='Lamp') timed('rootNavigation',start,3500,1500);
    await click('创作工程');
    await field('工程编号').fill(s.projectId);
  } else {
    assert.equal(await field('工程编号').inputValue(),s.projectId);
    if (s.name==='Lamp') timed('studioDirectLamp',start,3000,1200);
  }
  if (s.projectId==='std-test') {
    await click('标准图形工程');
    assert.equal(await field('标准工程编号').inputValue(),s.projectId);
    if (!reopen && s.name==='Channels') timed('standardOpen',start,3500,1500);
    await page.locator('.standard input[accept=".ttf"]').setInputFiles(font);
    await page.locator('.standard input[type=checkbox]').check();
    if (reopen || s.name==='Edited') {
      await click('读取标准工程');
      await rev(reopen?s.revision:3);
    }
  } else if (reopen) {
    await click('读取快照');
    await rev(s.revision);
  }
}

async function session(s,reopen) {
  const runtime = join(out,'runtime',s.name), tmp = join(runtime,'tmp');
  const env = {...process.env,TMP:tmp,TEMP:tmp,TMPDIR:tmp,KAIWU_REPO_ROOT:out,
    KAIWU_DATA_DIR:join(out,'data',s.name),KAIWU_TRUST_ROOT_DIR:join(runtime,'trust'),
    KAIWU_TEMPLATES_ROOT:join(out,templates),KAIWU_CONTROL_PORT:'0',KAIWU_PREVIEW_PORT:'0',KAIWU_DAEMON_PORT:'0'};
  for (const key of ['KAIWU_PROVIDER_ROOT','KAIWU_MEDIA_TOKEN','KAIWU_TRIAL_PIN']) delete env[key];
  const cli = spawn(join(out,'kaiwu.exe'),['workbench','--control-port','0','--preview-port','0'],
    {cwd:out,env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  const closed = new Promise(done=>cli.once('close',done));
  let browser,page,stdout='',timer;
  const stop = ()=>{if (cli.exitCode===null&&!cli.killed) cli.kill()};
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
  try {
    const origin = await new Promise((resolve,reject)=>{
      timer=setTimeout(()=>reject(Error('工作台启动超时')),25000);
      cli.once('error',reject);
      cli.once('exit',()=>reject(Error('工作台提前退出')));
      cli.stdout.setEncoding('utf8').on('data',data=>{
        stdout+=data;
        const url=/Control Server: (http:\/\/127\.0\.0\.1:\d+)\r?\n/.exec(stdout);
        if (url) resolve(url[1]);
      });
    });
    clearTimeout(timer);
    browser = await chromium.launch({channel:'chrome',args:['--disable-background-networking',
      '--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    const context = await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:'block'});
    const allowed = url=>['data:','blob:'].includes(url.protocol)||url.hostname==='127.0.0.1';
    await context.routeWebSocket(/.*/,socket=>{
      const url = new URL(socket.url());
      if (allowed(url)) socket.connectToServer();
      else {s.externalRequests.push(url.origin);return socket.close()}
    });
    await context.route('**/*',route=>{
      const req = route.request(), url = new URL(req.url());
      if (!allowed(url)) {
        s.externalRequests.push(url.origin);
        return route.abort();
      }
      if (url.pathname.endsWith('/commands') && req.method()==='POST') {
        const standard = req.postDataJSON()?.standard;
        if (standard?.input?.type==='save') {
          const size = Buffer.byteLength(JSON.stringify(standard.input));
          console.log('standard',standard.type,'input',size,'/',limit,'请求体',req.postDataBuffer().length);
          if (size>limit) {
            s.pageErrors.push('保存请求超限 '+size);
            return route.abort();
          }
        }
      }
      return route.continue();
    });
    page = await context.newPage();
    page.setDefaultNavigationTimeout(5000);
    page.setDefaultTimeout(20000);
    page.on('pageerror',e=>s.pageErrors.push(e.message));
    // Capture console diagnostics on a fresh process for acceptance. During
    // construction KBWIRE deliberately elicits PRIVATE_ONLY and NEED_EVIDENCE.
    const negatives = [];
    const constructionErrors = [];
    if (!reopen && s.name==='Notebook') page.on('response',response=>{
      if (response.ok() || !response.url().endsWith('/commands')) return;
      const op = response.request().postDataJSON()?.knowledge?.operation;
      if (op==='sample'||op==='close') negatives.push({op,status:response.status(),url:response.url()});
    });
    page.on('console',event=>{
      if (event.type()!=='error') return;
      if (reopen) s.consoleErrors.push(event.text());
      else constructionErrors.push({url:event.location().url,message:event.text()});
    });
    const ui = controls(page,s,()=>stdout);
    await navigate(ui,origin,reopen);
    if (reopen) {
      await inspect(ui);
      if (s.name==='Edited') await editedExports(ui);
    } else await ({Lamp:lamp,Channels:channels,Edited:edited,Notebook:notebook})[s.name](ui);
    await context.close();
    for (const {url,message} of constructionErrors) {
      const index = negatives.findIndex(res=>res.url===url && message.startsWith('Failed to load resource:') &&
        message.includes('status of '+res.status));
      if (index<0) s.consoleErrors.push(message);
      else console.log('错题本预期拒绝',negatives.splice(index,1)[0].op,message);
    }
    assert.deepEqual(s.pageErrors,[]);
    assert.deepEqual(s.externalRequests,[]);
    assert.deepEqual(s.consoleErrors,[]);
  } catch (error) {
    console.error(s.name,reopen?'冷开验收':'建稿',s.pageErrors,s.consoleErrors,s.externalRequests);
    if (page&&!page.isClosed()) console.error(await page.locator('[role=alert]').allInnerTexts().catch(()=>[]));
    throw error;
  } finally {
    clearTimeout(timer);
    try {await browser?.close()} finally {
      stop();
      await closed;
      process.off('SIGINT',stop);
      process.off('SIGTERM',stop);
    }
  }
}

pack();
for (const [name,projectId,revision,heroAssetId] of entries) {
  const scenario = {name,projectId,revision,launcher:'Open-'+name+'.cmd',previewScreenshot:'Preview-'+name+'.png',
    heroAssetId,heroAssetSha256:assets.get(heroAssetId).sha256,consoleErrors:[],pageErrors:[],externalRequests:[]};
  if (name==='Edited') copy(join(out,'data/Channels'),'data/Edited');
  await session(scenario,false);
  await session(scenario,true);
  scenarios.push(scenario);
}
for (const s of scenarios) {
  const result = spawnSync(process.env.ComSpec || 'cmd.exe',['/d','/c',s.launcher,'--check'],
    {cwd:out,windowsHide:true,encoding:'utf8'});
  if (result.error) throw result.error;
  s.checkExitCode=result.status;
  assert.equal(s.checkExitCode,0,s.launcher+' '+result.stderr);
  assert(result.stdout.trim().split(/\r?\n/).includes(s.projectId+' r'+s.revision),s.launcher+' 修订不符');
}
const report = {schema:'kw37.showcase-report.v1',generatedAt:new Date().toISOString(),commit,coldStartMs,scenarios};
writeFileSync(join(out,'showcase-report.json'),JSON.stringify(report,null,2)+'\n');
console.table(coldStartMs);
console.table(scenarios.map(({name,revision,visibleCanvases,horizontalOverflowPx,checkExitCode})=>
  ({name,revision,visibleCanvases,horizontalOverflowPx,checkExitCode})));
console.log('展示包',out);
