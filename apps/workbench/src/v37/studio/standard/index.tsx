import { canonicalJson, sha256Hex } from '@kaiwu/core-contracts';
import { objectBounds, textRef } from '@kaiwu/graphic-engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorkbenchApiClient } from '../../../lib/api-client.js';
import { useOptionalShellHost } from '../../../lib/pending-changeset.js';
import { verifyOutput, type Authorize } from '../../motion/outputs/index.js';
import { GraphicStudio } from '../GraphicStudio.js';
import { explain } from '../authoring/poster.js';
import { DeliveryButtons, type DeliveryProps, type GraphicInput } from '../delivery/index.js';
import { SvgImport, SvgImportNotes, type ImportTarget } from '../svg-import/index.js';
import { VerificationPanel } from '../verification/index.js';
import { Channels } from './Channels.js';
import { create, draft, loadFont, prepare, type Artwork, type Font, type View } from './model.js';
import { Brands, Panels, Preview, draw } from './panels.js';
import '../studio-open.css';
import './standard.css';

type Props = { api: WorkbenchApiClient; close: () => void; initialId?: string };
type Ticket = { ticket: string; payloadRef: string };
type Review = {
  candidate?: Artwork;
  project: string;
  base: number;
  hash: string;
  svg?: string;
  output?: string;
  answer: (v: string) => void;
};

/**
 * 孤立无单壳上下文时的内联核准审阅区（绝不使用 <dialog> 或 <details>）。
 */
function InlineConfirm({ review: r }: { review: Review }) {
  const [showRaw, setShowRaw] = useState(false);
  const a = r.candidate;
  return (
    <section
      role="region"
      aria-label="人工核准"
      className="kw-studio-open standard-review kw-inline-approval"
    >
      <h2>
        {r.project} · {r.output ? '核准本机审阅文件' : r.svg ? '授权本机解析 SVG' : '核准保存'} · r
        {r.base}
      </h2>
      {a && (
        <>
          <p>
            仅限本机 · {a.view.resources.license} · 字体 {a.font.label}
          </p>
          {a.input.doc.project.boards.map((b) => (
            <figure key={b.id}>
              <figcaption>
                {b.id} · {b.width} × {b.height} · {b.layerIds.length} 层
              </figcaption>
              <Preview a={a} board={b.id} />
            </figure>
          ))}
          <div className="kw-fold-card">
            <button
              type="button"
              className="kw-fold-toggle"
              aria-expanded={showRaw}
              onClick={() => setShowRaw((v) => !v)}
            >
              图层、原件、字体及扩展参数
            </button>
            {showRaw && (
              <pre>
                {JSON.stringify(
                  {
                    ...a.view.resources,
                    images: Object.keys(a.view.resources.images),
                    doc: a.input.doc,
                    payloads: a.view.payloads,
                  },
                  null,
                  2,
                )}
              </pre>
            )}
          </div>
        </>
      )}
      {r.output && <p>{r.output}</p>}
      {r.svg && <p>确认拥有本机导入许可。文件 SHA-256　{r.svg}。解析后另行核准保存。</p>}
      {a && <small>本机许可截止 {new Date(a.view.expires).toLocaleString()}</small>}
      <p>请核对工作台终端的工程编号和摘要，输入 5 分钟内有效的一次性核准码。</p>
      <code>{r.hash}</code>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          r.answer(String(new FormData(e.currentTarget).get('code')));
        }}
      >
        <label>
          终端核准码
          <input name="code" autoComplete="off" pattern="[0-9a-f]{10}" required />
        </label>
        <button type="button" className="kw-btn" onClick={() => r.answer('')}>
          取消
        </button>
        <button className="kw-btn kw-btn-primary">确认写入</button>
      </form>
    </section>
  );
}

export function StandardStudio({ api, close, initialId = '' }: Props) {
  const shellHost = useOptionalShellHost();
  const containerRef = useRef<HTMLElement>(null);
  const [id, setId] = useState(initialId);
  const [current, setCurrent] = useState<Artwork>();
  const [previous, remember] = useState<GraphicInput>();
  const [activeBoard, setBoard] = useState('main');
  const boards = current?.input.doc.project.boards;
  const board = boards?.find((b) => b.id === activeBoard)?.id ?? boards?.[0]?.id ?? 'main';
  const [selected, select] = useState('');
  const [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [licensed, confirm] = useState(false);
  const [file, setFile] = useState<File>();
  const [extPreviewOpen, setExtPreviewOpen] = useState(false);
  const [svgImportOpen, setSvgImportOpen] = useState(false);
  const [inlineExitConfirm, setInlineExitConfirm] = useState(false);
  const font = useRef<Font | undefined>(undefined);
  const lock = useRef(false);
  // GraphicStudio keeps up to fifty inverse scene operations. Retain the
  // matching payloads locally without putting undo-only bytes in a ZIP.
  const history = useRef<GraphicInput['payloads'][]>([]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (lock.current || containerRef.current?.querySelector('.gs')) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      font.current?.dispose();
    };
  }, []);

  const base = current?.access.scope.revision ?? 0;

  // 同步当前标准工程至单壳治理上下文
  useEffect(() => {
    if (!shellHost || !current) return;
    shellHost.setActiveGraphicContext({
      projectId: current.access.scope.projectId,
      baseRev: current.access.scope.revision,
    });
  }, [shellHost, current?.access.scope.projectId, current?.access.scope.revision]);

  const exit = useCallback(async () => {
    if (lock.current) return;
    if (!current) {
      close();
      return;
    }
    if (shellHost) {
      const ok = await shellHost.requestApproval({
        kind: 'commit',
        requireCode: false,
        title: '离开标准图形工程？',
        projectId: id,
        baseRev: base,
        summary: '离开标准工程后，未核准的面板草稿将会丢失。',
        confirmLabel: '确认离开',
        cancelLabel: '继续编辑',
      });
      if (ok) close();
      return;
    }
    setInlineExitConfirm(true);
  }, [current, close, shellHost, id, base]);

  function post<T>(standard: object, projectId = id) {
    const body = { projectId, standard };
    return api.studioCommand<T>(projectId, body);
  }
  async function run<T>(fn: () => Promise<T>) {
    if (lock.current) throw Error('请等待当前审核结束');
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      return await fn();
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'LOCKED_TARGET'
          ? '锁定内容受保护，修改未保存。'
          : explain(e),
      );
      throw e;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function install(hash?: string) {
    if (!licensed || !file) throw Error('请补齐本机授权 TTF 字体 ' + (hash ?? ''));
    const loaded = await loadFont(file, hash);
    font.current?.dispose();
    font.current = loaded;
    return loaded.font;
  }
  async function read(projectId: string) {
    const view = await post<View>({ type: 'view' }, projectId);
    if (view.doc.project.identity.projectId !== projectId) throw Error('DENIED');
    return prepare(view, await install(view.resources.fontHash));
  }

  async function approve(
    input: object,
    ticket: Ticket,
    candidate?: Artwork,
    svg?: string,
    output?: string,
  ) {
    let code: string | null = null;
    if (shellHost) {
      const lockedIds = candidate?.input.doc.project.layers
        .filter((l) => l.locked)
        .map((l) => l.id);
      const previewNode = candidate ? (
        <div className="space-y-2">
          <p className="text-xs text-[var(--kw-ink-muted)] m-0">
            仅限本机 · {candidate.view.resources.license} · 字体 {candidate.font.label} · 许可截止{' '}
            {new Date(candidate.view.expires).toLocaleString()}
          </p>
          {candidate.input.doc.project.boards.map((b) => (
            <figure key={b.id} className="m-0">
              <figcaption className="text-[11px] text-[var(--kw-ink-muted)] mb-1">
                {b.id} · {b.width} × {b.height} · {b.layerIds.length} 层
              </figcaption>
              <Preview a={candidate} board={b.id} />
            </figure>
          ))}
        </div>
      ) : undefined;
      const extraDetail = candidate
        ? JSON.stringify(
            {
              ...candidate.view.resources,
              images: Object.keys(candidate.view.resources.images),
              doc: candidate.input.doc,
              payloads: candidate.view.payloads,
            },
            null,
            2,
          )
        : undefined;
      const summaryParts: string[] = [];
      if (output) summaryParts.push(output);
      if (svg) summaryParts.push(`确认拥有本机导入许可。文件 SHA-256 ${svg}。解析后另行核准保存。`);
      if (!output && !svg && candidate) {
        summaryParts.push(
          `即将保存标准工程 ${id} 至修订 r${base + 1}（${candidate.input.doc.project.boards.length} 块画板，${candidate.input.doc.project.layers.length} 个图层）。`,
        );
      }

      code = await shellHost.requestApproval({
        kind: output ? 'export' : 'commit',
        title: `${id} · ${output ? '核准本机审阅文件' : svg ? '授权本机解析 SVG' : '核准保存'} · r${base}`,
        projectId: id,
        baseRev: base,
        summary: summaryParts.join(' '),
        previewNode,
        extraDetail,
        preservedLockedIds: lockedIds,
        digest: ticket.payloadRef,
        codeLabel: '终端核准码',
        codePattern: '[0-9a-f]{10}',
        codeHint: '请核对工作台终端的工程编号和摘要，输入 5 分钟内有效的一次性核准码。',
        confirmLabel: '确认写入',
        cancelLabel: '取消',
        className: 'standard-review',
      });
    } else {
      code = await new Promise<string>((resolve) =>
        setReview({
          project: id,
          base,
          candidate,
          svg,
          output,
          hash: ticket.payloadRef,
          answer: (value) => {
            setReview(undefined);
            resolve(value);
          },
        }),
      );
    }
    if (!code) throw Error('CANCELLED');
    return { type: 'approve', input, confirmed: true, ticket: ticket.ticket, code };
  }

  async function write(data: object) {
    const input = { type: 'save', baseRev: base, draft: data, licensed };
    if (new TextEncoder().encode(JSON.stringify(input)).length > 2_090_000) {
      throw Error('素材与图层合计超过本机 2 MiB 请求上限，请缩小图片后重试');
    }
    const preview = await post<View & Ticket>({ type: 'preview', input });
    const a = await prepare(preview, font.current!.font);
    if (a.access.scope.revision !== base + 1 || a.access.scope.projectId !== id) {
      throw Error('STALE_BASE');
    }
    const result = await post<View>(await approve(input, preview, a));
    if (result.payloadRef !== preview.payloadRef) throw Error('RECHECK_REQUIRED');
    const stored = await post<View>({ type: 'view' });
    if (stored.payloadRef !== result.payloadRef) throw Error('STALE_BASE');
    const next = await prepare(stored, a.font);
    if (next.expectedSha256 !== a.expectedSha256) throw Error('RECHECK_REQUIRED');
    if (current) history.current = [...history.current.slice(-49), current.input.payloads];
    remember(current?.input);
    setCurrent(next);
    if (!next.input.doc.project.boards.some((b) => b.id === board)) {
      setBoard(next.input.doc.project.boards[0]!.id);
    }
    return next.input.doc;
  }

  const save = (input: GraphicInput) => run(() => write(draft(input, current!)));
  const authorize: DeliveryProps['authorize'] = async ({ identity, format, sha256 }) => {
    if (
      !current ||
      lock.current ||
      canonicalJson(identity) !== canonicalJson(current.input.doc.project.identity)
    ) {
      return false;
    }
    const pinHash = current.input.doc.project.pinHash;
    const result = await post<{
      projectId: string;
      revision: number;
      pinHash: string;
      outputHash: string;
      format: string;
    }>({
      type: 'download',
      baseRev: base,
      pinHash,
      format,
      outputHash: sha256,
    });
    return (
      result.projectId === id &&
      result.revision === base &&
      result.pinHash === pinHash &&
      result.format === format &&
      result.outputHash === sha256
    );
  };

  const authorizeMotion: Authorize = async (request) =>
    run(async () => {
      if (
        !current ||
        canonicalJson(request.identity) !== canonicalJson(current.input.doc.project.identity) ||
        request.sourceHash !== current.expectedSha256
      ) {
        return false;
      }
      const { sha256, sourceHash, timelineHash, boardId, format, blob } = request;
      await verifyOutput(blob, sha256);
      const output = {
        type: 'motion',
        baseRev: base,
        pinHash: current.input.doc.project.pinHash,
        snapshotHash: current.view.payloadRef,
        sourceHash,
        timelineHash,
        boardId,
        format,
        outputHash: sha256,
      };
      const ticket = await post<Ticket>({ type: 'preview', input: output });
      const decision = await approve(
        output,
        ticket,
        undefined,
        undefined,
        boardId + ' · ' + format + ' · SHA-256 ' + sha256,
      );
      const grant = await post<{ payloadRef: string; outputHash: string }>(decision);
      return grant.payloadRef === ticket.payloadRef && grant.outputHash === sha256;
    });

  const opening = useRef<Artwork | undefined>(undefined);
  const input = current?.input;
  const ext = current?.view.resources.extension;
  const advanced = !!(ext?.typography?.length || current?.paths.size);

  return (
    <section
      ref={containerRef}
      role="region"
      aria-label="标准图形工程"
      data-lens-panel="graphic-standard"
      className={'kw-studio-open standard' + (current ? ' standard-open' : '')}
    >
      <header>
        {current && <span className="studio-brand">开物 v3.7</span>}
        <h2>标准图形工程</h2>
        {current && (
          <strong>
            {id} · 修订 {base}
          </strong>
        )}
        {current && shellHost && (
          <button
            type="button"
            className="kw-btn"
            disabled={busy}
            onClick={() => shellHost.openGovernance('providers')}
          >
            治理中心
          </button>
        )}
        {previous && current && (
          <button
            type="button"
            className="kw-btn"
            disabled={busy}
            onClick={() => {
              const { identity, assets, pinHash } = current.input.doc.project;
              void save({
                ...previous,
                assets: current.input.assets,
                doc: {
                  ...previous.doc,
                  project: { ...previous.doc.project, identity, assets, pinHash },
                },
              }).catch(() => {});
            }}
          >
            恢复上一版
          </button>
        )}
        <button type="button" className="kw-btn" disabled={busy} onClick={() => void exit()}>
          返回
        </button>
      </header>

      {inlineExitConfirm && (
        <div role="alert" className="kw-inline-confirm">
          <span>离开标准工程？未核准的面板草稿会丢失。</span>
          <button
            type="button"
            className="kw-btn kw-btn-primary"
            onClick={() => {
              setInlineExitConfirm(false);
              close();
            }}
          >
            确认离开
          </button>
          <button
            type="button"
            className="kw-btn"
            onClick={() => setInlineExitConfirm(false)}
          >
            继续编辑
          </button>
        </div>
      )}

      {error && <p role="alert">{error}</p>}

      {!current && (
        <div className="kw-studio-entry">
          <p>
            新建或读取时选择本机 TTF。字体仅在浏览器加载。工程包重开需要相同字体和已授权的本机存储。
          </p>
          <fieldset disabled={busy}>
            <label>
              标准工程编号
              <input
                placeholder="例如 design-01"
                value={id}
                onChange={(e) => setId(e.target.value.trim())}
              />
            </label>
            <label>
              授权字体
              <input type="file" accept=".ttf" onChange={(e) => setFile(e.target.files?.[0])} />
            </label>
            <label>
              <input
                type="checkbox"
                checked={licensed}
                onChange={(e) => confirm(e.target.checked)}
              />
              我有权在本机编辑、保存与导出这些素材和字体，新建工程授权有效期一年
            </label>
            <button
              type="button"
              className="kw-btn kw-btn-primary"
              onClick={() => void run(async () => setCurrent(await read(id))).catch(() => {})}
            >
              读取标准工程
            </button>
            <DeliveryButtons
              authorize={authorize}
              resolveAccess={async (hint) => {
                const a = await read(hint.projectId);
                opening.current = a;
                return { ...a.access, expectedSha256: a.expectedSha256 };
              }}
              onOpen={async (candidate, sha) => {
                const a = opening.current;
                if (
                  !a ||
                  sha !== a.expectedSha256 ||
                  canonicalJson(candidate.doc) !== canonicalJson(a.input.doc)
                ) {
                  throw Error('RECHECK_REQUIRED');
                }
                setId(a.access.scope.projectId);
                setCurrent({ ...a, input: candidate });
              }}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void run(async () =>
                  write(
                    await create(
                      data.get('image') as File,
                      await install(),
                      String(data.get('license')),
                      String(data.get('title')),
                    ),
                  ),
                ).catch(() => {});
              }}
            >
              <label>
                本机 PNG
                <input name="image" type="file" accept="image/png" required />
              </label>
              <label>
                授权依据
                <input name="license" maxLength={120} required />
              </label>
              <label>
                标题
                <input name="title" maxLength={120} required />
              </label>
              <button className="kw-btn kw-btn-primary">预览新稿</button>
            </form>
          </fieldset>
        </div>
      )}

      {review && <InlineConfirm review={review} />}

      {current && input && (
        <GraphicStudio
          key={input.doc.project.boards.map((b) => b.id).join(',')}
          doc={input.doc}
          groupPayloadRef={sha256Hex('kw37.group')}
          stageHeaderExtra={
            <>
              <DeliveryButtons
                key={base}
                current={{
                  input,
                  access: current.access,
                  boardId: board,
                  canvas: () =>
                    containerRef.current?.querySelector<SVGSVGElement>(
                      '[data-testid="kw37-board"]',
                    ) ?? null,
                }}
                authorize={async (r) => {
                  if (advanced && r.format !== 'zip') {
                    throw Error('扩展效果请使用高级排版导出，曲线蒙版请另存工程包');
                  }
                  return authorize(r);
                }}
                resolveAccess={() => current.access}
              />
              {advanced && (
                <div className="kw-ext-preview-drawer">
                  <button
                    type="button"
                    className="kw-ext-preview-trigger"
                    aria-expanded={extPreviewOpen}
                    onClick={() => setExtPreviewOpen((v) => !v)}
                  >
                    扩展效果预览
                  </button>
                  {extPreviewOpen && (
                    <figure>
                      <figcaption>基础画布不含高级排版，曲线蒙版仅另存工程包</figcaption>
                      <Preview a={current} board={board} />
                    </figure>
                  )}
                </div>
              )}
            </>
          }
          inspectorBanner={
            <>
              <Channels
                key={'channels-' + base}
                art={current}
                save={save}
                busy={busy}
                authorize={authorizeMotion}
              />
              <VerificationPanel api={api} projectId={id} baseRev={base} boardId={board} />
            </>
          }
          text={{ fonts: current.access.fonts, payloads: input.payloads }}
          bounds={(l) => {
            const p = current.objects.get(l.id);
            return p && objectBounds(p);
          }}
          renderLayer={(l) => draw(current, l)}
          onSelection={(b, ids) => {
            setBoard(b);
            select(ids.length === 1 ? ids[0]! : '');
          }}
          onCommit={async ({ candidate, operation }) => {
            const payloads = new Map(input.payloads);
            if (operation.type === 'text') {
              if (ext?.typography?.some((x) => x.data.layerId === operation.id)) {
                throw Error('请在高级排版中修改');
              }
              payloads.set(textRef(operation.payload), operation.payload);
            }
            if (operation.type === 'undo') {
              for (const past of history.current) {
                for (const [ref, value] of past) payloads.set(ref, value);
              }
            }
            const doc = await save({ ...input, doc: candidate, payloads });
            return {
              ...candidate,
              project: {
                ...candidate.project,
                identity: doc.project.identity,
                pinHash: doc.project.pinHash,
              },
            };
          }}
          assets={
            <>
              <section className="kw-fold-card">
                <button
                  type="button"
                  className="kw-fold-toggle"
                  aria-expanded={svgImportOpen}
                  onClick={() => setSvgImportOpen((v) => !v)}
                >
                  导入分层 SVG
                </button>
                {svgImportOpen && (
                  <div className="kw-fold-body">
                    <SvgImport
                      identity={input.doc.project.identity}
                      resolveTarget={async (_, kind, sha256) =>
                        run(async () => {
                          if (kind !== 'svg') throw Error('RECONCILE');
                          const request = { type: 'svg', baseRev: base, sha256, licensed };
                          const ticket = await post<Ticket>({ type: 'preview', input: request });
                          const grant = await post<ImportTarget['grant']>(
                            await approve(request, ticket, undefined, sha256),
                          );
                          const scope = current.access.scope;
                          return {
                            input,
                            grant,
                            access: {
                              ...current.access,
                              scope: {
                                ...scope,
                                authorize: (kind, key) =>
                                  kind === 'Approval'
                                    ? key === grant.approval
                                    : scope.authorize(kind, key),
                              },
                            },
                          };
                        })
                      }
                      onPropose={async (c) => {
                        await save(c.input);
                      }}
                    />
                  </div>
                )}
              </section>
              <SvgImportNotes input={input} boardId={board} />
              <Brands a={current} key={base} />
            </>
          }
          inspector={
            <Panels a={current} id={selected} save={save} busy={busy} authorize={authorize} />
          }
        />
      )}
    </section>
  );
}
