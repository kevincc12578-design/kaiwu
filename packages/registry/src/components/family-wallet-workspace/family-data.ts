export const FAMILY_NARRATIVE = {
  account_handle: 'benji.eth',
  portfolio_caption: 'Total portfolio value',
} as const;

export const FAMILY_ROUTES = [
  { id: 'send', label: 'Send', railLabel: 'Send' },
  { id: 'swap', label: 'Swap', railLabel: 'Swap' },
  { id: 'speed', label: 'Speed Up', railLabel: 'Fast' },
  { id: 'yield', label: 'Yield', railLabel: 'Earn' },
] as const;

export type FamilyRoute = typeof FAMILY_ROUTES[number]['id'];

export const FAMILY_BALANCE = '$148,920.40';
export const FAMILY_RANGES = {
  '1D': { delta: '+1.42%', values: [144,145,144.8,146.2,147.1,148,148.9], labels: ['08:00','10:00','12:00','14:00','16:00','18:00','Now'] },
  '1W': { delta: '+3.95%', values: [141,142.5,144,143.2,146,147.4,148.9], labels: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] },
  '1M': { delta: '+6.84%', values: [134,137,136,141,144,146,148.9], labels: ['W1','W2','W3','W4','W5','W6','Now'] },
  '1Y': { delta: '+38.2%', values: [104,112,118,126,132,141,148.9], labels: ['Jan','Mar','May','Jul','Sep','Nov','Dec'] },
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
  { name: 'Ethereum', ticker: 'ETH', detail: '24.8 ETH', amount: '$77,438' },
  { name: 'USD Coin', ticker: 'USDC', detail: 'Base Vault', amount: '$41,698' },
  { name: 'Solana', ticker: 'SOL', detail: 'Liquid Stake', amount: '$29,784' },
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
