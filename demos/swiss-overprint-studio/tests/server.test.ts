import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { sanitizeSvg, startStudioServer } from '../studio-server.mjs'

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const valid = {
  imageDataUrl: png,
  prompt: '画室 "A" & B',
  model: 'nano3',
  aspect: '2:3',
  thinkingLevel: 'high',
  count: 2,
  projectId: 'project-a',
}

const stub = String.raw`
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
assert.equal(process.env.GFLOW_CLI_UPDATE_CHECK, '0')
const flag = name => {
  const idx = args.indexOf(name)
  return idx >= 0 ? args[idx + 1] : undefined
}
if (args[0] === 'credits') {
  console.log(JSON.stringify({ authenticated: true, credits: 0, profile: 'demo', email: 'demo@example.org' }))
} else if (args[0] === 'project') {
  console.log(JSON.stringify({ projects: [{ project_id: 'p', title: 'Test', image_count: 401 }] }))
} else if (args[0] === 'image' && args[1] === 'i2i') {
  const prompt = args[2]
  const ref = flag('--ref')
  const model = flag('--model')
  const aspect = flag('--aspect')
  const thinking = flag('--thinking-level')
  const count = flag('--count')
  const out = flag('--out')
  const project = flag('--project')
  const expected = [
    'image', 'i2i', prompt, '--ref', ref, '--model', model, '--aspect', aspect,
    ...(thinking ? ['--thinking-level', thinking] : []),
    '--count', count, '--out', out,
    ...(project ? ['--project', project] : []),
    '--json',
  ]
  assert.deepEqual(args, expected)
  if (prompt === 'slow') setTimeout(() => {}, 30000)
  else if (prompt === 'expired') { console.error('auth-expired'); process.exitCode = 1 }
  else if (prompt === 'empty') console.error('no artifacts')
  else {
    mkdirSync(join(out, 'nested'), { recursive: true })
    const ext = ref.endsWith('.jpg') ? '.jpg' : '.png'
    const second = join(out, 'nested', 'b' + ext)
    copyFileSync(ref, second)
    copyFileSync(ref, join(out, 'a' + ext))
    console.log(JSON.stringify({
      echo: { model, aspect, thinkingLevel: thinking ?? null, count: Number(count), projectId: project ?? null },
      paths: [second, second, ref],
    }))
  }
} else if (args[0] === 'image' && args[1] === 'svg') {
  const prompt = args[2]
  const image = flag('--image')
  const aspect = flag('--aspect')
  const outDir = flag('--out-dir')
  const project = flag('--project')
  const expected = [
    'image', 'svg', prompt, '--image', image,
    ...(aspect ? ['--aspect', aspect] : []),
    '--embed', '--out-dir', outDir,
    ...(project ? ['--project', project] : []),
    '--json',
  ]
  assert.deepEqual(args, expected)
  if (prompt === 'slow-svg') setTimeout(() => {}, 30000)
  else if (prompt === 'expired-svg') { console.error('auth-expired'); process.exitCode = 1 }
  else if (prompt === 'empty-svg') console.error('no svg output')
  else if (prompt === 'bad-svg') {
    mkdirSync(outDir, { recursive: true })
    writeFileSync(join(outDir, 'broken.svg'), '<div>not an svg</div>')
    console.log(JSON.stringify({ svg_path: join(outDir, 'broken.svg') }))
  } else if (prompt === 'xss-svg') {
    mkdirSync(outDir, { recursive: true })
    const malicious = [
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1000 1500" onload="alert(1)">',
      '<script>alert("xss")</script>',
      '<iframe src="https://evil.example/frame"></iframe>',
      '<foreignObject width="100" height="100"><div>bad</div></foreignObject>',
      '<g id="bg"><rect width="1000" height="1500" fill="#F7F1E5" onclick="steal()"/></g>',
      '<a href="javascript:alert(2)" xlink:href="&#106;avascript:alert(3)"><circle cx="500" cy="400" r="180" fill="#A83220"/></a>',
      '<animate attributeName="href" to="javascript:alert(4)"/>',
      '<text id="headline" x="60" y="1400" style="background:url(javascript:alert(5))" onmouseover="hack()">CLEAN TITLE</text>',
      '</svg>',
    ].join('')
    const svgPath = join(outDir, 'poster.svg')
    writeFileSync(svgPath, malicious)
    console.log(JSON.stringify({ svg_path: svgPath }))
  } else {
    mkdirSync(outDir, { recursive: true })
    const svgPath = join(outDir, 'poster.svg')
    const rasterPath = join(outDir, 'layer-01.png')
    copyFileSync(image, rasterPath)
    const clean = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1500">',
      '<g id="paper"><rect width="1000" height="1500" fill="#F7F1E5"/></g>',
      '<g id="overprint"><circle cx="380" cy="360" r="260" fill="#A83220" opacity="0.72"/></g>',
      '<g id="typography">',
      '<text id="title-main" x="60" y="1360" font-size="64">UNDER THE ARCH</text>',
      '<text id="title-sub" x="60" y="1430" font-size="28"><tspan>ASPECT ' + (aspect || 'AUTO') + '</tspan></text>',
      '</g></svg>',
    ].join('')
    writeFileSync(svgPath, clean)
    console.log(JSON.stringify({ svg_path: svgPath, layers: [rasterPath, image] }))
  }
} else {
  throw new Error('Unexpected CLI args: ' + args.join(' '))
}
`

let root: string, tempRoot: string, gflowStub: string
let bridge: Awaited<ReturnType<typeof startStudioServer>> | undefined

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'studio test-'))
  tempRoot = join(root, 'jobs')
  gflowStub = join(root, 'stub.mjs')
  await writeFile(gflowStub, stub)
})
afterEach(async () => {
  try { await bridge?.close() }
  finally {
    bridge = undefined
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  }
})

async function startStub(jobTimeoutMs = 5000) {
  bridge = await startStudioServer({ port: 0, tempRoot, gflowStub, jobTimeoutMs, gflowBin: join(root, 'missing') })
}
const request = (route: string, init?: RequestInit) => fetch(bridge!.baseUrl + 'api/gflow/' + route, init)
async function post(fields: Record<string, unknown> = {}, expected = 202) {
  const res = await request('generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...valid, ...fields }),
  })
  expect(res.status).toBe(expected)
  return res.json()
}
async function postSvg(fields: Record<string, unknown> = {}, expected = 202) {
  const base = { imageDataUrl: png, prompt: '分层 SVG 瑞士海报', aspect: '2:3', projectId: 'project-a' }
  const res = await request('generate-svg', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...base, ...fields }),
  })
  expect(res.status).toBe(expected)
  return res.json()
}
async function poll(id: string) {
  for (let i = 0; i < 100; i++) {
    const job = await (await request('job/' + id)).json()
    if (job.state !== 'running') return job
    await delay(25)
  }
  throw new Error('Job did not settle')
}

it('probes live gflow read-only and returns structured connection information', async () => {
  bridge = await startStudioServer({ port: 0, tempRoot })
  const health = await (await fetch(bridge.baseUrl + 'api/health')).json()
  expect(health).toMatchObject({ ok: true, bridgeVersion: '2.5.0', mode: 'live' })
  const res = await request('status')
  expect(res.status).toBe(200)
  const status = await res.json()
  expect(Object.keys(status).sort()).toEqual(['ok', 'available', 'authenticated', 'profile', 'email', 'credits',
    'defaultProjectId', 'projects', 'errorCode', 'message', 'remediation'].sort())
  expect(status).toMatchObject({ ok: expect.any(Boolean), available: expect.any(Boolean),
    authenticated: expect.any(Boolean), projects: expect.any(Array), message: expect.any(String) })
  if (status.authenticated) {
    expect(typeof status.credits).toBe('number')
    expect(status.errorCode).toBeNull()
    expect(status.defaultProjectId).toBe(status.projects[0]?.projectId ?? null)
    for (const project of status.projects) expect(project).toMatchObject({
      projectId: expect.any(String), title: expect.any(String), imageCount: expect.any(Number) })
  } else {
    expect(['GFLOW_NOT_FOUND', 'GFLOW_AUTH_EXPIRED', 'GFLOW_EXEC_FAILED']).toContain(status.errorCode)
    expect(status.remediation).toBeTruthy()
  }
}, 20000)

it('forwards nano3, native 2:3 and thinkingLevel=high cleanly, deduplicating output PNGs', async () => {
  await startStub()
  const job = await post()
  expect(job).toEqual({ ok: true, state: 'running', jobId: expect.any(String) })
  const result = await poll(job.jobId)
  expect(result).toMatchObject({
    state: 'succeeded',
    kind: 'i2i',
    errorCode: null,
    model: 'nano3',
    aspect: '2:3',
    thinkingLevel: 'high',
  })
  expect(result.images).toEqual([0, 1].map(index => ({
    index,
    mimeType: 'image/png',
    dataUrl: png,
    bytes: Buffer.from(png.split(',')[1]!, 'base64').length,
    width: 1,
    height: 1,
  })))
  await bridge!.close()
  expect(await readdir(tempRoot)).toEqual([])
})

it('supports legacy nano2/nano-pro models and omits --thinking-level when unset', async () => {
  await startStub()
  const job = await post({ model: 'nano-pro', aspect: '3:4', thinkingLevel: undefined, count: 1, projectId: null })
  const result = await poll(job.jobId)
  expect(result).toMatchObject({ state: 'succeeded', model: 'nano-pro', aspect: '3:4', thinkingLevel: null })
})

it('reads JPEG dimensions from the original alpine sample', async () => {
  await startStub()
  const bytes = await readFile(new URL('../assets/alpine-steeple.jpg', import.meta.url))
  const imageDataUrl = 'data:image/jpeg;base64,' + bytes.toString('base64')
  const job = await poll((await post({ imageDataUrl })).jobId)
  expect(job.images[0]).toMatchObject({ mimeType: 'image/jpeg', width: 832, height: 1248, bytes: bytes.length })
})

it('cancels a running job and keeps the terminal state after child exit', async () => {
  await startStub()
  const { jobId } = await post({ prompt: 'slow' })
  const res = await request('cancel/' + jobId, { method: 'POST' })
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ ok: true, jobId, state: 'cancelled' })
  await delay(100)
  expect((await poll(jobId)).state).toBe('cancelled')
  expect((await request('job/unknown')).status).toBe(404)
})

it('rejects invalid bytes, malformed base64, MIME mismatch and unsupported parameters', async () => {
  await startStub()
  for (const imageDataUrl of ['data:image/png;base64,YWJj', png + '%', png.replace('png', 'jpeg')]) {
    expect((await post({ imageDataUrl }, 400)).errorCode).toBe('GFLOW_BAD_IMAGE')
    expect((await postSvg({ imageDataUrl }, 400)).errorCode).toBe('GFLOW_BAD_IMAGE')
  }
  for (const fields of [
    { aspect: '21:9' },
    { model: 'x' },
    { thinkingLevel: 'ultra' },
    { count: '2' },
    { prompt: ' ' },
    { prompt: 'x'.repeat(6001) },
  ]) {
    expect((await post(fields, 400)).errorCode).toBe('GFLOW_BAD_PARAMS')
  }
  for (const fields of [{ aspect: '21:9' }, { prompt: '' }, { prompt: 'x\0y' }]) {
    expect((await postSvg(fields, 400)).errorCode).toBe('GFLOW_BAD_PARAMS')
  }
})

it.each([['expired', 'GFLOW_AUTH_EXPIRED', 'auth-expired'], ['empty', 'GFLOW_EXEC_FAILED', 'no artifacts']])(
  'classifies %s with diagnostic and remediation', async (prompt, errorCode, tail) => {
    await startStub()
    expect(await poll((await post({ prompt })).jobId)).toMatchObject({
      state: 'failed',
      errorCode,
      message: expect.stringContaining(tail),
      remediation: expect.any(String),
    })
  },
)

it('kills a timed-out child', async () => {
  await startStub(100)
  expect(await poll((await post({ prompt: 'slow' })).jobId)).toMatchObject({
    state: 'failed',
    errorCode: 'GFLOW_EXEC_FAILED',
    message: expect.stringContaining('超时'),
  })
})

it('rejects public binding and restricts cross-origin requests', async () => {
  await expect(startStudioServer({ host: '0.0.0.0', port: 0 })).rejects.toThrow('127.0.0.1')
  await startStub()
  for (const origin of ['null', 'http://localhost:1234', 'http://127.0.0.1', 'https://example.com']) {
    const res = await request('generate', { method: 'OPTIONS', headers: { origin } })
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe(origin.startsWith('https') ? null : origin)
  }
  expect((await request('generate', { method: 'POST', headers: { origin: 'https://example.com' } })).status).toBe(403)
  expect(await (await request('status')).json()).toMatchObject({
    ok: true,
    credits: 0,
    defaultProjectId: 'p',
    projects: [{ projectId: 'p', title: 'Test', imageCount: 401 }],
  })
})

it('reports a missing executable without an uncaught spawn error', async () => {
  bridge = await startStudioServer({ port: 0, tempRoot, gflowBin: join(root, 'missing-gflow') })
  expect(await (await request('status')).json()).toMatchObject({
    ok: false,
    available: false,
    authenticated: false,
    errorCode: 'GFLOW_NOT_FOUND',
  })
})

describe('POST /api/gflow/generate-svg & XSS sanitization', () => {
  it('generates layered SVG, maps 2:3 -> 3:4, extracts textNodes and filters external rasters', async () => {
    await startStub()
    const started = await postSvg({ aspect: '2:3' })
    expect(started).toEqual({ ok: true, jobId: expect.any(String), state: 'running', kind: 'svg' })
    const result = await poll(started.jobId)
    expect(result).toMatchObject({
      state: 'succeeded',
      kind: 'svg',
      aspect: '3:4',
      requestedAspect: '2:3',
      warningCode: null,
      errorCode: null,
    })
    expect(result.svg).toMatchObject({
      sanitized: true,
      strippedCount: 0,
      warningCode: null,
      textNodes: [
        { index: 0, text: 'UNDER THE ARCH', layerId: 'title-main' },
        { index: 1, text: 'ASPECT 3:4', layerId: 'title-sub' },
      ],
      rasterLayers: [{ name: 'layer-01.png', mimeType: 'image/png', bytes: expect.any(Number) }],
    })
    expect(result.svg.bytes).toBeGreaterThan(100)

    const autoStarted = await postSvg({ aspect: 'auto', projectId: null })
    const autoResult = await poll(autoStarted.jobId)
    expect(autoResult.svg.textNodes[1].text).toBe('ASPECT AUTO')
  })

  it('strips script, iframe, foreignObject, event handlers, SMIL and javascript: URIs with SVG_XSS_STRIPPED', async () => {
    await startStub()
    const started = await postSvg({ prompt: 'xss-svg' })
    const result = await poll(started.jobId)
    expect(result).toMatchObject({
      state: 'succeeded',
      kind: 'svg',
      warningCode: 'SVG_XSS_STRIPPED',
      errorCode: null,
    })
    expect(result.svg.sanitized).toBe(true)
    expect(result.svg.strippedCount).toBeGreaterThanOrEqual(8)
    expect(result.svg.warningCode).toBe('SVG_XSS_STRIPPED')
    expect(result.svg.svgText).not.toMatch(/<script|<iframe|<foreignObject|<animate|\bon[a-z]+\s*=|javascript:/i)
    expect(result.svg.svgText).toContain('<circle')
    expect(result.svg.textNodes).toEqual([{ index: 0, text: 'CLEAN TITLE', layerId: 'headline' }])
  })

  it('fails cleanly with GFLOW_BAD_SVG or GFLOW_AUTH_EXPIRED on invalid SVG jobs', async () => {
    await startStub()
    const bad = await poll((await postSvg({ prompt: 'bad-svg' })).jobId)
    expect(bad).toMatchObject({ state: 'failed', errorCode: 'GFLOW_BAD_SVG' })
    const empty = await poll((await postSvg({ prompt: 'empty-svg' })).jobId)
    expect(empty).toMatchObject({ state: 'failed', errorCode: 'GFLOW_BAD_SVG' })
    const expired = await poll((await postSvg({ prompt: 'expired-svg' })).jobId)
    expect(expired).toMatchObject({ state: 'failed', errorCode: 'GFLOW_AUTH_EXPIRED' })
  })

  it('defeats nested script bypasses and XML entity definitions in sanitizeSvg()', () => {
    const nested = '<!ENTITY xxe "evil"><svg><scr<script></script>ipt>alert(1)</script><text>OK</text></svg>'
    const res = sanitizeSvg(nested)
    expect(res.strippedCount).toBeGreaterThanOrEqual(3)
    expect(res.warningCode).toBe('SVG_XSS_STRIPPED')
    expect(res.svgText).not.toMatch(/script|ENTITY/i)
    expect(res.textNodes).toEqual([{ index: 0, text: 'OK', layerId: null }])
  })
})
