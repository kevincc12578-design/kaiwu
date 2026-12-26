import { canonicalJson } from '@kaiwu/core-contracts';
import { scene, type Layer, type SceneNode, type TextPayload } from '@kaiwu/graphic-engine';
import { savePath } from '@kaiwu/graphic-engine/path';
import { useMemo, useState } from 'react';
import { ObjectInspector, SvgObject } from '../ObjectInspector.js';
import { SvgText } from '../TextInspector.js';
import { BrandPanel } from '../brand/BrandPanel.js';
import type { DeliveryProps, GraphicInput } from '../delivery/index.js';
import { PathInspector, SvgPath } from '../paths/index.js';
import { RedrawPanel } from '../redraw/index.js';
import { TypographyInspector } from '../typography/index.js';
import type { Artwork } from './model.js';

export function draw(a: Artwork, l: Layer) {
  if (l.kind === 'text') {
    return <SvgText payload={a.input.payloads.get(l.payloadRef) as TextPayload} />;
  }
  const p = a.objects.get(l.id);
  if (!p) return null;
  const original = p.kind === 'bitmap' ? a.originals.get(p.assetId) : undefined;
  const curve = a.paths.get(l.id);
  return curve ? (
    <SvgPath payload={curve} original={original} />
  ) : (
    <SvgObject payload={p} original={original} />
  );
}

export function Preview({ a, board }: { a: Artwork; board: string }) {
  const tree = scene(a.input.doc, board, () => undefined);
  const advanced = a.previews.get(board);
  function node(n: SceneNode) {
    const l = n.layer;
    return (
      n.visible && (
        <g key={l.id} transform={'matrix(' + l.matrix.join(' ') + ')'} opacity={l.opacity}>
          {draw(a, l)}
          {n.children.map(node)}
        </g>
      )
    );
  }
  return advanced ? (
    <img width="100%" src={advanced} alt="高级排版效果" />
  ) : (
    <svg viewBox={'0 0 ' + tree.board.width + ' ' + tree.board.height}>
      {tree.roots.map(node)}
    </svg>
  );
}

type Props = {
  a: Artwork;
  id: string;
  save: (input: GraphicInput) => Promise<unknown>;
  busy: boolean;
  authorize: DeliveryProps['authorize'];
};

export function Panels({ a, id, save, busy, authorize }: Props) {
  const { input, access, objects, originals, paths } = a;
  const [permitted, permit] = useState('');
  const [openTool, setOpenTool] = useState<'none' | 'typography' | 'paths' | 'redraw'>('none');
  const { doc } = input;
  const { layers, assets } = doc.project;
  const protectedIds = new Set(layers.filter((l) => l.locked).map((l) => l.id));
  const l = layers.find((layer) => layer.id === id);
  if (!l) return null;
  const tree = scene(doc, l.boardId, () => undefined);
  const ext = a.view.resources.extension;

  if (l.kind === 'text') {
    if (paths.size) return null;
    const isOpen = openTool === 'typography';
    return (
      <section className="kw-fold-card">
        <button
          type="button"
          className="kw-fold-toggle"
          aria-expanded={isOpen}
          onClick={() => setOpenTool(isOpen ? 'none' : 'typography')}
        >
          高级排版与效果
        </button>
        {isOpen && (
          <div className="kw-fold-body">
            <TypographyInspector
              input={input}
              access={access}
              layerId={id}
              pending={busy}
              guard={{ protectedIds, canEdit: (n) => !n.locked }}
              authorize={authorize}
              onPropose={async (next) => {
                await save(next);
              }}
            />
          </div>
        )}
      </section>
    );
  }

  const p = objects.get(id);
  if (!p) return null;
  const curve = paths.get(id);
  const original = p.kind === 'bitmap' ? originals.get(p.assetId) : undefined;
  const payloads = new Map(input.payloads);
  const shared = { id, protectedIds, pending: busy };
  // C07 validates C05 objects. Keep the non-destructive D04 edit in the
  // extension, and present its own ref to the path editor for stale checks.
  const pathTree = curve
    ? scene(
        {
          ...doc,
          project: {
            ...doc.project,
            layers: layers.map((n) => (n.id === id ? { ...n, payloadRef: savePath(curve).ref } : n)),
          },
        },
        l.boardId,
        () => undefined,
      )
    : tree;

  return (
    <>
      {!curve && (
        <ObjectInspector
          {...shared}
          tree={tree}
          payload={p}
          commit={(change) => {
            const layer = change.candidate.project.layers.find((n) => n.id === id)!;
            payloads.set(layer.payloadRef, change.operation.after.payload);
            return save({ ...input, doc: change.candidate, payloads });
          }}
        />
      )}
      {!ext.typography?.length && (
        <section className="kw-fold-card">
          <button
            type="button"
            className="kw-fold-toggle"
            aria-expanded={openTool === 'paths'}
            onClick={() => setOpenTool(openTool === 'paths' ? 'none' : 'paths')}
          >
            曲线与蒙版
          </button>
          {openTool === 'paths' && (
            <div className="kw-fold-body">
              <PathInspector
                {...shared}
                tree={pathTree}
                payload={curve ?? p}
                original={original}
                commit={(change) => {
                  const nextPaths = { ...ext.paths };
                  const value = change.operation.after;
                  if (value.version === 2) nextPaths[id] = value;
                  else delete nextPaths[id];
                  return save({ ...input, extension: { ...ext, paths: nextPaths } });
                }}
              />
            </div>
          )}
        </section>
      )}
      {!curve && p.kind === 'bitmap' && original && (
        <section className="kw-fold-card">
          <button
            type="button"
            className="kw-fold-toggle"
            aria-expanded={openTool === 'redraw'}
            onClick={() => setOpenTool(openTool === 'redraw' ? 'none' : 'redraw')}
          >
            限定区域重绘 · 本机 PNG
          </button>
          {openTool === 'redraw' && (
            <div className="kw-fold-body">
              <label>
                <input
                  type="checkbox"
                  checked={permitted === l.payloadRef}
                  onChange={(e) => permit(e.target.checked ? l.payloadRef : '')}
                />
                我获准在此图片的整个裁切区域内重绘和羽化
              </label>
              {permitted === l.payloadRef && (
                <RedrawPanel
                  current={() => ({
                    doc,
                    scope: access.scope,
                    protectedIds,
                    target: id,
                    permissionRef: 'local.edit',
                    objectJson: canonicalJson(p),
                    allowed: new Uint8Array(p.pixelWidth * p.pixelHeight).fill(255),
                  })}
                  read={async (key) => {
                    if (key !== p.assetId) throw Error('DENIED');
                    return new Blob([new Uint8Array(input.assets.get(p.sha256)!)], {
                      type: 'image/png',
                    });
                  }}
                  onReview={async (preview) => {
                    await preview.verify();
                    const { change, result } = preview;
                    const bytes = new Uint8Array(await result.arrayBuffer());
                    const asset = {
                      id: change.assetId,
                      sha256: change.sha256,
                      bytes: bytes.length,
                      mime: 'image/png',
                      sourceRef: 'local.original',
                      licenseRef: 'local.art',
                      scope: ['local.edit'],
                    };
                    payloads.set(change.to, JSON.parse(change.objectJson));
                    const next = {
                      ...doc,
                      project: {
                        ...doc.project,
                        assets: [...assets, asset],
                        layers: layers.map((n) =>
                          n.id === id ? { ...n, assetIds: [asset.id], payloadRef: change.to } : n,
                        ),
                      },
                    };
                    await save({
                      ...input,
                      doc: next,
                      payloads,
                      assets: new Map(input.assets).set(asset.sha256, bytes),
                    });
                  }}
                />
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}

export function Brands({ a }: { a: Artwork }) {
  const context = useMemo(() => {
    const { projectId, revision, authorize } = a.access.scope;
    const logos = a.input.doc.project.assets
      .filter((x) => x.mime === 'image/png')
      .map((asset) => {
        const original = a.originals.get(asset.id)!;
        return {
          projectId,
          baseRev: revision,
          asset,
          width: original.pixelWidth,
          height: original.pixelHeight,
        };
      });
    return { projectId, revision, authorize, logos };
  }, [a]);
  const [open, setOpen] = useState(false);
  const [approved, allow] = useState(false);

  return (
    <section className="kw-fold-card">
      <button
        type="button"
        className="kw-fold-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        本机品牌草稿
      </button>
      {open && (
        <div className="kw-fold-body">
          <label>
            <input type="checkbox" checked={approved} onChange={(e) => allow(e.target.checked)} />
            我确认允许本机品牌草稿使用该项目的 PNG 与字体 {a.font.label}，许可 local.art，用途
            local.edit，截止 {a.view.expires}
          </label>
          {approved && (
            <BrandPanel
              workspace={a.input.doc.project.identity.inputRoot}
              context={{
                ...context,
                canWrite: true,
                permits: (b) =>
                  b.licenseRef === 'local.art' &&
                  b.usage === 'local.edit' &&
                  b.font === a.font.label &&
                  Date.parse(b.expiresAt) <= Date.parse(a.view.expires),
              }}
              readLogo={async (project, key) => {
                const logo = context.logos.find(
                  (x) => x.asset.id === key && x.projectId === project,
                );
                if (!logo) throw Error('DENIED');
                return a.input.assets.get(logo.asset.sha256)!;
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}
