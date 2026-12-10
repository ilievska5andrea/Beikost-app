import { useEffect } from 'react';

/**
 * Keeps CSS `--vvh` synced with the active visual viewport height so bottom-sheet
 * modals stay positioned above the on-screen mobile keyboard (iOS + Android + PWA).
 */
export function useVisualViewport(): void {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;

    const sync = () => {
      const height = vv ? vv.height : window.innerHeight;
      root.style.setProperty('--vvh', `${Math.round(height)}px`);
      const keyboardLikelyOpen = height < window.innerHeight * 0.82;
      if (keyboardLikelyOpen) {
        root.setAttribute('data-keyboard', 'open');
      } else {
        root.removeAttribute('data-keyboard');
      }
    };

    sync();

    if (vv) {
      vv.addEventListener('resize', sync);
      vv.addEventListener('scroll', sync);
    }
    window.addEventListener('resize', sync);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', sync);
        vv.removeEventListener('scroll', sync);
      }
      window.removeEventListener('resize', sync);
      root.style.removeProperty('--vvh');
      root.removeAttribute('data-keyboard');
    };
  }, []);
}

export function dismissKeyboard(): void {
  const active = document.activeElement;
  if (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement
  ) {
    active.blur();
  }
}

export function scrollSearchRowIntoView(el: HTMLElement | null): void {
  if (!el) return;
  window.setTimeout(() => {
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, 180);
}
