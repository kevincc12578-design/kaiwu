export const FAMILY_NARRATIVE = {
  account_handle: 'benji.eth',
  portfolio_caption: 'Total portfolio value',
} as const;

export const FAMILY_ROUTES = [
  { id: 'send', label: 'Send', path: 'm3 10 18-7-7 18-3-8-8-3Zm8 3 10-10' },
  { id: 'swap', label: 'Swap', path: 'M3 7h16m-4-4 4 4-4 4M21 17H5m4-4-4 4 4 4' },
  { id: 'speed', label: 'Speed up', path: 'm14 2-10 12h7l-1 8 10-13h-7l1-7Z' },
  { id: 'yield', label: 'Yield', path: 'M4 20h16M7 16v-4m5 4V8m5 8V4' },
] as const;

export type FamilyRoute = typeof FAMILY_ROUTES[number]['id'];

export const FAMILY_BALANCE = '$148,920.40';
export const FAMILY_RANGES = {
  '1D': { delta: '+1.42%', values: [144,145,144.8,146.2,147.1,148,148.9], labels: ['08:00','12:00','16:00','Now'] },
  '1W': { delta: '+3.95%', values: [141,142.5,144,143.2,146,147.4,148.9], labels: ['Mon','Wed','Fri','Sun'] },
  '1M': { delta: '+6.84%', values: [134,137,136,141,144,146,148.9], labels: ['Nov 3','Nov 13','Nov 23','Dec 3'] },
  '1Y': { delta: '+38.2%', values: [104,112,118,126,132,141,148.9], labels: ['Jan','May','Sep','Dec'] },
} as const;
export type FamilyRange = keyof typeof FAMILY_RANGES;
export const FAMILY_RANGE_ORDER: readonly FamilyRange[] = ['1D', '1W', '1M', '1Y'];
export const FAMILY_ALLOCATION = [
  { label: 'ETH', share: 52, toneClass: 'fm-eth' },
  { label: 'USDC', share: 28, toneClass: 'fm-usdc' },
  { label: 'SOL', share: 20, toneClass: 'fm-sol' },
] as const;

export interface FamilyReceipt {
  readonly id: string;
  readonly action: FamilyRoute;
  readonly title: string;
  readonly amount: string;
  readonly time: string;
}

export const FAMILY_RECEIPTS: readonly FamilyReceipt[] = [
  { id: 'tx-1', action: 'send', title: 'vitalik.eth', amount: '−1.20 ETH', time: '2m ago' },
  { id: 'tx-2', action: 'swap', title: 'USDC → ETH', amount: '+0.85 ETH', time: '18m ago' },
  { id: 'tx-3', action: 'yield', title: 'Base Staking Pool', amount: '+48.40 USDC', time: '1h ago' },
  { id: 'tx-4', action: 'send', title: 'studio.ens', amount: '−250.00 USDC', time: '3h ago' },
];

export const FAMILY_ASSETS = [
  { name: 'Ethereum', ticker: 'ETH', amount: '$77,438' },
  { name: 'USD Coin', ticker: 'USDC', amount: '$41,698' },
  { name: 'Solana', ticker: 'SOL', amount: '$29,784' },
] as const;

export function downloadFamilyCsv(doc: Document, filename: string, rows: readonly (readonly string[])[]): void {
  const csv = rows.map((row) => row.map((cell) => {
    const text = /^[=+@\t\r-]/.test(cell) ? "'" + cell : cell;
    return '"' + text.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = filename;
  doc.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
