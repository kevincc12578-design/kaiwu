export const RESEND_COPY = {
  title: 'Email for developers, crafted for deliverability.',
  subtitle: 'Switch SDK languages, send Test Mode emails with streaming HTTP 200 logs, and inspect React Email layouts in dark or light mode.',
} as const;
export const RESEND_MODES = [
  { id: 'testmode', label: 'Test Mode' }, { id: 'webhooks', label: 'Webhooks' }, { id: 'reactemail', label: 'React Email' },
] as const;
export const RESEND_LANGUAGES = [
  { id: 'node', label: 'Node.js' }, { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' }, { id: 'rust', label: 'Rust' },
] as const;
export const RESEND_FILES = { node: 'send.ts', python: 'send.py', go: 'send.go', rust: 'send.rs' } as const;
export const RESEND_SNIPPETS = {
  node: `import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

await resend.emails.send({
  from: 'Studio <studio@resend.dev>',
  to: ['delivered@resend.dev'],
  subject: 'Welcome to Studio',
  html: '<h1>Welcome to Studio</h1>',
});`,
  python: `import os
import resend

resend.api_key = os.environ['RESEND_API_KEY']
resend.Emails.send({
    'from': 'Studio <studio@resend.dev>',
    'to': ['delivered@resend.dev'],
    'subject': 'Welcome to Studio',
    'html': '<h1>Welcome to Studio</h1>',
})`,
  go: `client := resend.NewClient(os.Getenv("RESEND_API_KEY"))

params := &resend.SendEmailRequest{
    From:    "Studio <studio@resend.dev>",
    To:      []string{"delivered@resend.dev"},
    Subject: "Welcome to Studio",
    Html:    "<h1>Welcome to Studio</h1>",
}
sent, err := client.Emails.Send(params)`,
  rust: `let resend = Resend::new(std::env::var("RESEND_API_KEY")?);

let mail = CreateEmailBaseOptions::new(
    "Studio <studio@resend.dev>",
    ["delivered@resend.dev"],
    "Welcome to Studio",
).with_html("<h1>Welcome to Studio</h1>");

resend.emails.send(mail).await?;`,
} as const;

export type ResendEventState = 'delivered' | 'opened' | 'clicked' | 'bounced';
export interface ResendEvent { id: string; state: ResendEventState; recipient: string; time: string }
export interface ResendReceipt { id: string; recipient: string; ms: number; time: string; status: number }
export const RESEND_EVENTS: readonly ResendEvent[] = [
  { id: 'wh_901', state: 'delivered', recipient: 'ada@studio.dev', time: '11:42:18' },
  { id: 'wh_902', state: 'opened', recipient: 'team@north.dev', time: '11:41:52' },
  { id: 'wh_903', state: 'clicked', recipient: 'ops@studio.dev', time: '11:40:11' },
  { id: 'wh_904', state: 'bounced', recipient: 'old@archive.dev', time: '11:39:04' },
];
export const RESEND_RECEIPTS: readonly ResendReceipt[] = [
  { id: 'em_4a9f0c21', recipient: 'delivered@resend.dev', ms: 18, status: 200, time: '11:42:18' },
  { id: 'em_4a9f0b88', recipient: 'team@studio.dev', ms: 21, status: 200, time: '11:41:52' },
];

// The offline sandbox acknowledges each envelope on its own port. Measure the actual round trip.
export function resendTestEnvelope(recipient: string): Promise<ResendReceipt> {
  const channel = new MessageChannel();
  const started = performance.now();
  return new Promise((resolve) => {
    channel.port2.onmessage = (event: MessageEvent<string>) => {
      const bytes = crypto.getRandomValues(new Uint32Array(2));
      channel.port2.postMessage({
        id: 'em_' + Array.from(bytes, (n) => n.toString(16).padStart(8, '0')).join(''),
        recipient: event.data, status: 200, time: new Date().toISOString().slice(11, 19),
      });
    };
    channel.port1.onmessage = (event: MessageEvent<Omit<ResendReceipt, 'ms'>>) => {
      resolve({ ...event.data, ms: Number((performance.now() - started).toFixed(2)) });
      channel.port1.close();
      channel.port2.close();
    };
    channel.port1.postMessage(recipient);
  });
}
