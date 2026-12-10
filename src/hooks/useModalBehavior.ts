import { useEffect, useRef } from 'react';

interface ModalStackEntry {
  id: symbol;
  onCloseRef: { current: () => void };
  closedByPopstate: boolean;
  pushedHistory: boolean;
}

const openModalStack: ModalStackEntry[] = [];
let savedBodyOverflow: string | null = null;
let popstateListenerAttached = false;
let pendingSilentBackCount = 0;

function ensurePopstateListener() {
  if (popstateListenerAttached || typeof window === 'undefined') return;
  popstateListenerAttached = true;

  window.addEventListener('popstate', () => {
    if (pendingSilentBackCount > 0) {
      pendingSilentBackCount -= 1;
      return;
    }
    const top = openModalStack[openModalStack.length - 1];
    if (top) {
      top.closedByPopstate = true;
      top.onCloseRef.current();
    }
  });
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

/**
 * Coordinates Android back-button / gesture dismissal, keyboard Escape closing
 * (topmost dialog only), Tab focus trapping inside the active dialog, focus
 * restoration on close, and reference-counted background body scroll locking.
 */
export function useModalBehavior(isOpen: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    ensurePopstateListener();

    const modalId = Symbol('modal');
    const entry: ModalStackEntry = {
      id: modalId,
      onCloseRef,
      closedByPopstate: false,
      pushedHistory: false,
    };
    openModalStack.push(entry);

    if (typeof window !== 'undefined' && window.history?.pushState) {
      try {
        window.history.pushState(
          { ...(window.history.state || {}), __beikostModalDepth: openModalStack.length },
          ''
        );
        entry.pushedHistory = true;
      } catch {
        entry.pushedHistory = false;
      }
    }

    const previouslyFocused =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    if (openModalStack.length === 1 && typeof document !== 'undefined') {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    const focusTimer = window.setTimeout(() => {
      if (openModalStack[openModalStack.length - 1]?.id !== modalId) return;
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
      const topDialog = dialogs[dialogs.length - 1];
      if (topDialog && !topDialog.contains(document.activeElement)) {
        const focusables = getFocusableElements(topDialog);
        if (focusables.length > 0) {
          focusables[0].focus({ preventScroll: true });
        } else {
          if (!topDialog.hasAttribute('tabindex')) {
            topDialog.setAttribute('tabindex', '-1');
          }
          topDialog.focus({ preventScroll: true });
        }
      }
    }, 20);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (openModalStack[openModalStack.length - 1]?.id !== modalId) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
        const topDialog = dialogs[dialogs.length - 1];
        if (!topDialog) return;

        const focusables = getFocusableElements(topDialog);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !topDialog.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !topDialog.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown, true);
      const idx = openModalStack.findIndex((item) => item.id === modalId);
      const depthBeforeRemove = idx !== -1 ? idx + 1 : openModalStack.length;
      if (idx !== -1) {
        openModalStack.splice(idx, 1);
      }

      if (
        entry.pushedHistory &&
        !entry.closedByPopstate &&
        typeof window !== 'undefined' &&
        window.history.state?.__beikostModalDepth === depthBeforeRemove
      ) {
        pendingSilentBackCount += 1;
        window.history.back();
      }

      if (openModalStack.length === 0 && typeof document !== 'undefined') {
        document.body.style.overflow = savedBodyOverflow ?? '';
        savedBodyOverflow = null;
      }
      if (previouslyFocused && typeof document !== 'undefined' && document.contains(previouslyFocused)) {
        window.setTimeout(() => {
          previouslyFocused.focus({ preventScroll: true });
        }, 0);
      }
    };
  }, [isOpen]);
}
