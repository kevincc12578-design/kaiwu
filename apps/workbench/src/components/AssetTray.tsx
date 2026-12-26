import { useEffect, useState } from 'react';
import type { v37 } from '@kaiwu/core-contracts';
import { useOptionalShellHost } from '../lib/pending-changeset.js';

export type Candidate = { requestId: string; outputId: string };
export type Selection = {
  projectId: string;
  baseRev: number;
  requestId: string;
  asset: v37.Asset;
  width: number;
  height: number;
  replaces?: string;
};
export type AssetVersion = { selection: Selection; approvalRef: string };
type Preview = { selection: Selection; bytes: Blob; ticket: string };

/** Bind to one authenticated project and revision. Tickets refer to server-held previews. */
export interface AssetTrayService {
  projectId: string;
  revision: number;
  list(): Promise<AssetVersion[]>;
  read(assetId: string): Promise<Blob>;
  preview(candidate: Candidate, replaces?: string): Promise<Preview>;
  requiresCode?: boolean;
  confirm(ticket: string, code?: string): Promise<AssetVersion>;
}
type Props = { service: AssetTrayService; candidates: readonly Candidate[] };

async function verify(s: Selection, blob: Blob) {
  if (blob.size !== s.asset.bytes || s.asset.mime !== 'image/png' || blob.type !== s.asset.mime) {
    throw Error();
  }
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  if (
    Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('') !==
    s.asset.sha256
  ) {
    throw Error();
  }
  const image = await createImageBitmap(blob);
  try {
    if (image.width !== s.width || image.height !== s.height) throw Error();
  } finally {
    image.close();
  }
}

function Picture({ bytes, selection: s }: { bytes: Blob; selection: Selection }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const src = URL.createObjectURL(bytes);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [bytes]);
  return (
    <figure style={{ margin: '8px 0' }}>
      <img
        src={url}
        alt={`素材 ${s.asset.id}`}
        style={{ maxWidth: '100%', width: 260, display: 'block' }}
      />
      <figcaption title={s.asset.sha256}>
        {s.asset.id} · {s.width} × {s.height} px · SHA-256 {s.asset.sha256.slice(0, 12)}…
      </figcaption>
    </figure>
  );
}

function Saved({ service, selection }: { service: AssetTrayService; selection: Selection }) {
  const [image, setImage] = useState<Blob | null>();
  useEffect(() => {
    let active = true;
    service
      .read(selection.asset.id)
      .then(async (blob) => {
        await verify(selection, blob);
        if (active) setImage(blob);
      })
      .catch(() => {
        if (active) setImage(null);
      });
    return () => {
      active = false;
    };
  }, [service, selection]);
  if (image === null) return <p role="alert">原件不可用，请核对许可和文件摘要。</p>;
  return image ? <Picture bytes={image} selection={selection} /> : <p>核对原件…</p>;
}

export function AssetTray(props: Props) {
  return (
    <ProjectTray
      key={JSON.stringify([props.service.projectId, props.service.revision])}
      {...props}
    />
  );
}

function ProjectTray({ service, candidates }: Props) {
  const shellHost = useOptionalShellHost();
  const [versions, setVersions] = useState<AssetVersion[]>([]);
  const [pending, setPending] = useState<Preview>();
  const [code, setCode] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [refresh, reload] = useState(0);

  useEffect(() => {
    let active = true;
    setBusy(true);
    setVersions([]);
    setPending(undefined);
    setTarget('');
    setError('');
    service
      .list()
      .then((rows) => {
        if (
          rows.some(
            ({ selection: s }) =>
              s.projectId !== service.projectId || s.baseRev > service.revision,
          )
        ) {
          throw Error();
        }
        if (active) setVersions(rows);
      })
      .catch(() => {
        if (active) setError('无法读取清单，请核对项目和权限。');
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [service, refresh]);

  async function preview(c: Candidate) {
    setBusy(true);
    setPending(undefined);
    setCode('');
    setError('');
    try {
      const p = await service.preview(c, target || undefined);
      const s = p.selection;
      if (
        s.projectId !== service.projectId ||
        s.baseRev !== service.revision ||
        s.requestId !== c.requestId ||
        s.asset.id !== c.outputId ||
        s.replaces !== (target || undefined)
      ) {
        throw Error();
      }
      await verify(s, p.bytes);
      setPending(p);
    } catch {
      setError('候选不可用，请核对来源、权限及文件。');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(p: Preview) {
    let adoptCode = code.trim();
    if (service.requiresCode && !adoptCode && shellHost) {
      const result = await shellHost.requestApproval({
        kind: 'adopt',
        title: `${target ? '替换' : '入库'}素材核准 · ${p.selection.asset.id}`,
        projectId: service.projectId,
        baseRev: service.revision,
        summary: `来源 ${p.selection.asset.sourceRef} · 许可 ${p.selection.asset.licenseRef}（${p.selection.width} × ${p.selection.height} px）。`,
        digest: p.selection.asset.sha256,
        codeLabel: '终端核准码',
        codeHint: `对照本机控制台 ADOPT ${p.ticket}，输入一次性入库核准码。`,
        confirmLabel: '确认写入',
      });
      if (!result) return;
      adoptCode = result;
    } else if (!service.requiresCode && shellHost) {
      const ok = await shellHost.requestApproval({
        kind: 'adopt',
        requireCode: false,
        title: `${target ? '确认替换素材' : '确认入库素材'} · ${p.selection.asset.id}`,
        projectId: service.projectId,
        baseRev: service.revision,
        summary: `来源 ${p.selection.asset.sourceRef} · 许可 ${p.selection.asset.licenseRef}。`,
        digest: p.selection.asset.sha256,
        confirmLabel: target ? '确认替换' : '确认入库',
      });
      if (!ok) return;
    }

    setBusy(true);
    try {
      await service.confirm(p.ticket, adoptCode);
      reload((n) => n + 1);
    } catch {
      setError('未能核实入库结果，请刷新清单后再预览。');
      setPending(undefined);
      setBusy(false);
    }
  }

  const replaced = new Set(versions.map((v) => v.selection.replaces));
  const current = versions.filter((v) => !replaced.has(v.selection.asset.id));

  return (
    <section aria-label="项目素材">
      <h2>项目素材 · {service.projectId}</h2>
      <fieldset disabled={busy} style={{ border: 0, padding: 0 }}>
        <label>
          保存方式{' '}
          <select
            value={target}
            onChange={(e) => {
              setTarget(e.target.value);
              setPending(undefined);
            }}
          >
            <option value="">新增素材</option>
            {current.map(({ selection: { asset } }) => (
              <option key={asset.id} value={asset.id}>
                替换 {asset.id}（保留旧版）
              </option>
            ))}
          </select>
        </label>
        {candidates.map((c) => (
          <button key={JSON.stringify(c)} onClick={() => preview(c)} type="button">
            预览 {c.outputId}
          </button>
        ))}
        <button type="button" onClick={() => reload((n) => n + 1)}>
          刷新清单
        </button>
        {pending && (
          <div>
            <strong>候选预览 · 尚未入库</strong>
            <Picture key={pending.ticket} {...pending} />
            <p>
              来源 {pending.selection.asset.sourceRef} · 许可 {pending.selection.asset.licenseRef}
            </p>
            {service.requiresCode && (
              <label>
                入库核准码 · 对照本机控制台 ADOPT {pending.ticket}
                <input
                  autoComplete="off"
                  value={code}
                  onChange={(e) => setCode(e.target.value.trim())}
                />
              </label>
            )}
            <button
              type="button"
              disabled={service.requiresCode && !code && !shellHost}
              onClick={() => void confirm(pending)}
            >
              {target ? '确认替换' : '确认入库'}
            </button>
            <button type="button" onClick={() => setPending(undefined)}>
              取消
            </button>
          </div>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <h3>已入库 {versions.length} 个版本</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
        {versions
          .slice()
          .reverse()
          .map(({ selection: s }) => (
            <article key={s.asset.id}>
              <strong>{replaced.has(s.asset.id) ? '历史版本' : '当前版本'}</strong>
              {s.replaces && <span> · 替换了 {s.replaces}</span>}
              <Saved service={service} selection={s} />
            </article>
          ))}
      </div>
    </section>
  );
}
