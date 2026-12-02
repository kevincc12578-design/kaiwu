import { useEffect, useState } from 'react';

export function useReducedMotion(override?: boolean): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (override !== undefined) return override;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (override !== undefined) {
      setPrefersReduced(override);
      return;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const attrReduced =
        typeof document !== 'undefined' &&
        (document.documentElement.getAttribute('data-kw-reduced-motion') === 'true' ||
          document.documentElement.getAttribute('data-reduced-motion') === 'true');
      setPrefersReduced(mq.matches || attrReduced);
    };
    sync();
    mq.addEventListener?.('change', sync);
    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(sync)
        : null;
    if (observer && typeof document !== 'undefined') {
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-kw-reduced-motion', 'data-reduced-motion'],
      });
    }
    return () => {
      mq.removeEventListener?.('change', sync);
      observer?.disconnect();
    };
  }, [override]);

  return override !== undefined ? override : prefersReduced;
}

export function springTransitionMs(stiffness: number, damping: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  const safeStiff = Math.max(80, Math.min(600, stiffness));
  const safeDamp = Math.max(8, Math.min(60, damping));
  const base = Math.round((46000 / (safeStiff + safeDamp * 5.2)));
  return Math.max(140, Math.min(720, base));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
