import { bindSpring, idle, response, transition, type Gesture } from '../../../layout-engine/src/motion/interaction.js';

const preference = matchMedia('(prefers-reduced-motion: reduce)');
const reduced = () => preference.matches || document.documentElement.dataset.reducedMotion === 'true';
const selector = ['onboarding', 'stream', 'checkout', 'morph_btn']
  .map(id => '[data-eu-id="eu_demo_' + id + '"]').join(',');

function mount(root: HTMLElement) {
  root.dataset.kwInteractive = '';
  const controller = new AbortController();
  const { signal } = controller;
  const buttons = new Map<HTMLElement, (event: Gesture) => void>();

  function bind(button: HTMLElement) {
    let state = idle;
    const spring = bindSpring(button, 'scale', n => String(1 + n * 0.04), 0);
    const send = (event: Gesture) => {
      const next = transition(state, event);
      if (state === next && event.type !== 'reset') return;
      state = next;
      spring.set(reduced() ? 0 : response(state), reduced() || event.type === 'reset');
    };
    buttons.set(button, send);
    button.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'touch') send({ type: 'enter' });
    }, { signal });
    button.addEventListener('pointerleave', () => send({ type: 'leave' }), { signal });
    button.addEventListener('pointerdown', e => {
      if (e.button === 0 && e.isPrimary) send({ type: 'down', id: e.pointerId });
    }, { signal });
    button.addEventListener('focus', () => send({ type: 'focus' }), { signal });
    button.addEventListener('blur', () => send({ type: 'blur' }), { signal });
    button.addEventListener('keydown', e => {
      if (e.repeat && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        return;
      }
      send(e.key === 'Escape' ? { type: 'cancel' } : { type: 'press', key: e.key });
    }, { signal });
    button.addEventListener('keyup', e => send({ type: 'release', key: e.key }), { signal });
    button.addEventListener('lostpointercapture', e => send({ type: 'lost', id: e.pointerId }), { signal });
  }

  const broadcast = (event: Gesture) => buttons.forEach(send => send(event));
  for (const name of ['pointermove', 'pointerup', 'pointercancel'] as const) {
    window.addEventListener(name, e => {
      if (name === 'pointermove' && !e.buttons) return;
      broadcast({ type: name === 'pointermove' ? 'drag' : name === 'pointerup' ? 'up' : 'lost', id: e.pointerId });
    }, { capture: true, signal });
  }
  let scrollEnd: number | undefined;
  document.addEventListener('scroll', () => {
    broadcast({ type: 'scroll' });
    clearTimeout(scrollEnd);
    scrollEnd = window.setTimeout(() => broadcast({ type: 'settle' }), 100);
  }, { capture: true, passive: true, signal });

  const indicator = root.matches('[data-eu-id=eu_demo_checkout]')
    ? root.querySelector<HTMLElement>('[role=tablist] > span') : null;
  const selected = () => root.querySelector('[role=tab]:last-child')?.getAttribute('aria-selected') === 'true' ? 1 : 0;
  // The React style supplies the final transform. Only one transient effect
  // owns it while travelling, including on rapid reversals.
  const slide = indicator && bindSpring(indicator, 'transform', x => 'translateX(' + 100 * x + '%)', selected());

  function reset() {
    clearTimeout(scrollEnd);
    broadcast({ type: 'reset' });
    slide?.stop();
  }
  window.addEventListener('blur', reset, { signal });
  document.addEventListener('visibilitychange', reset, { signal });
  preference.addEventListener('change', reset, { signal });

  function refresh() {
    for (const [button, send] of buttons) {
      if (!root.contains(button)) {
        send({ type: 'reset' });
        buttons.delete(button);
      }
    }
    root.querySelectorAll('button').forEach(button => { if (!buttons.has(button)) bind(button); });
    if (reduced()) reset();
    slide?.set(selected(), reduced());
    // Keep the expanded checklist footprint when completed rows unmount.
    if (root.matches('.kw-ob-card') && root.querySelector('button[aria-expanded=true]')) {
      root.style.minBlockSize = '';
      root.style.minBlockSize = root.getBoundingClientRect().height + 'px';
    }
  }
  refresh();
  window.addEventListener('resize', refresh, { signal });
  const observer = new MutationObserver(refresh);
  observer.observe(root, { subtree: true, childList: true, attributeFilter: ['aria-expanded', 'aria-selected', 'data-reduced-motion'] });
  return () => {
    reset();
    controller.abort();
    observer.disconnect();
  };
}

// Category switches unmount entire cards. Dispose the associated global
// listeners and pending effects, then bind only the newly mounted cards.
const cards = new Map<HTMLElement, () => void>();
function reconcile() {
  for (const [card, dispose] of cards) {
    if (!card.isConnected) {
      dispose();
      cards.delete(card);
    }
  }
  document.querySelectorAll<HTMLElement>(selector).forEach(card => {
    if (!cards.has(card)) cards.set(card, mount(card));
  });
}
new MutationObserver(reconcile).observe(document.getElementById('root')!, { childList: true, subtree: true });
reconcile();
