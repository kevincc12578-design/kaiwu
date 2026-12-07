export const FLUXBEAM_NARRATIVE = {
  'fb.narrative.workspace_title': '设备会话',
  'fb.narrative.link_summary': '会话链接',
} as const;

export const DEVICES = {
  pc: { name: 'Windows 工作站', system: 'Windows', icon: 'monitor', paired: true },
  phone: { name: '我的手机', system: 'Android', icon: 'phone', paired: true },
  pad: { name: '随身平板', system: 'Android', icon: 'tablet', paired: false },
} as const;
export type DeviceId = keyof typeof DEVICES;
export type HostId = Exclude<DeviceId, 'pad'>;
export const DEVICE_IDS = Object.keys(DEVICES) as DeviceId[];
export const VIEWS = [{ id: 'messages', label: '消息' }, { id: 'files', label: '文件' }] as const;
export type View = typeof VIEWS[number]['id'];

export interface DevicePair { from: DeviceId; to: DeviceId }
export interface Message extends DevicePair { id: string; text: string; at: number }
export interface SharedFile extends DevicePair {
  id: string; name: string; size: number; blob: Blob; at: number; status: 'queued' | 'linked';
}

export const EXAMPLES: readonly Message[] = [
  { id: 'sample-1', from: 'phone', to: 'pc', at: new Date(2026,10,28,9,38).getTime(), text: '把刚才的设计资料发我吧，我路上用手机看。' },
  { id: 'sample-2', from: 'pc', to: 'phone', at: new Date(2026,10,28,9,41).getTime(), text: '整理好了。设计规范和色彩变量在这里。\nandroid.design.local/guide\nmaterial.spec.local/tokens' },
  { id: 'sample-3', from: 'phone', to: 'pc', at: new Date(2026,10,28,9,43).getTime(), text: '收到，我也把交接文件放在 kinetix.lan/share/01 了。' },
  { id: 'sample-4', from: 'pad', to: 'pc', at: new Date(2026,10,26,16,3).getTime(), text: '这份中文排版资料在平板上读很清楚。\ntype.library.local/zh/layout' },
];

const TITLES: Readonly<Record<string,string>> = {
  'android.design.local/guide': 'Android 设计指南',
  'material.spec.local/tokens': 'Material 色彩变量',
  'kinetix.lan/share/01': '设备交接文件',
  'type.library.local/zh/layout': '中文排版指南',
};
export interface SessionLink { path: string; title: string; messageId: string; anchor: string }
const PATH_PATTERN = /((?:[a-z0-9-]+\.)+(?:lan|local)(?:\/[a-z0-9_~%/.?=&+-]*[a-z0-9_~%/=&+-])?)/gi;
export function messageParts(message: Message): (string | SessionLink)[] {
  return message.text.split(PATH_PATTERN).map((part, n) => n % 2 === 0 ? part : {
    path: part, title: TITLES[part] ?? part, messageId: message.id, anchor: 'link-resource-' + message.id + '-' + n,
  });
}
export const isSessionLink = (part: string | SessionLink): part is SessionLink => typeof part !== 'string';
export const samePair = (entry: DevicePair, from: DeviceId, to: DeviceId) =>
  (entry.from === from && entry.to === to) || (entry.from === to && entry.to === from);
export const STORAGE_PREFIX = 'fluxbeam.kinetix.v1.';
export function readText(key: string) {
  try { return window.localStorage.getItem(STORAGE_PREFIX + key); } catch { return null; }
}
export function writeText(key: string, value: string) {
  let storage: Storage;
  try { storage = window.localStorage; } catch { return; }
  if (value) storage.setItem(STORAGE_PREFIX + key, value);
  else storage.removeItem(STORAGE_PREFIX + key);
}
export function readMessages() {
  const messages: Message[] = [];
  try {
    const storage = window.localStorage;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(STORAGE_PREFIX + 'm.')) continue;
      try {
        const record = JSON.parse(storage.getItem(key) ?? 'null') as Message | null;
        if (record && typeof record.id === 'string' && typeof record.text === 'string' && Number.isFinite(record.at)
            && DEVICE_IDS.includes(record.from) && DEVICE_IDS.includes(record.to)) messages.push(record);
      } catch { /* An incomplete record does not hide the rest of a conversation. */ }
    }
  } catch { /* Sandboxed documents keep their conversation in React state. */ }
  return messages;
}
export function mergeById<T extends { id: string }>(existing: readonly T[], incoming: readonly T[]): T[] {
  const combined = new Map(existing.map((record) => [record.id, record]));
  for (const record of incoming) combined.set(record.id, record);
  return [...combined.values()];
}

export function openFileArchive(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try { request = indexedDB.open('fluxbeam-kinetix-design-v1', 1); } catch { resolve(null); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}
export async function archivedFiles(db: IDBDatabase | null): Promise<SharedFile[]> {
  if (!db) return [];
  return new Promise((resolve, reject) => {
    const request = db.transaction('files').objectStore('files').getAll();
    request.onsuccess = () => resolve((request.result as SharedFile[]).filter((f) =>
      f.blob instanceof Blob && (f.status === 'queued' || f.status === 'linked') && DEVICE_IDS.includes(f.from) && DEVICE_IDS.includes(f.to)));
    request.onerror = () => reject(request.error);
  });
}
export async function archiveFile(db: IDBDatabase | null, file: SharedFile) {
  if (!db) return;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
    tx.objectStore('files').put(file);
  });
}
export function formatBytes(bytes: number) {
  const unit = Math.min(3, Math.floor(Math.log(Math.max(1, bytes)) / Math.log(1024)));
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: unit ? 1 : 0 }).format(bytes / 1024 ** unit)
    + ' ' + ['B','KB','MB','GB'][unit];
}
export const CLOCK = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });

export const RAYS = Array.from({ length: 33 }, (_, i) => {
  const spread = (i / 32 - 0.5) * 64;
  return 'M32 ' + (73 + spread*.14) + ' C88 ' + (72 + spread*.33) + ' 131 ' + (65 + spread*1.58) + ' 175 ' + (71 + spread*1.18)
    + ' S246 ' + (86 - spread*.55) + ' 284 74 S360 ' + (45 + spread*1.46) + ' 395 ' + (70 + spread*1.04)
    + ' S471 ' + (78 + spread*.41) + ' 532 ' + (72 + spread*.13);
});
