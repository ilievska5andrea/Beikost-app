import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  label,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  useModalBehavior(showGuide, () => setShowGuide(false));

  if (isInstalled) {
    return null;
  }

  const handleCopyAppUrl = async () => {
    const url = typeof window !== 'undefined' ? window.location.origin : '';
    if (!url) return;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2200);
    }
  };

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'min-h-[44px] px-3.5 py-2 rounded-xl bg-[#161E29] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#243041] transition-colors whitespace-nowrap shrink-0'
            : 'w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#161E29] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#243041] transition-colors'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>
          {label || (compact ? 'Install App' : isAndroid ? 'Install App on Android' : 'Install App on Phone Menu')}
        </span>
      </button>
    );
  }

  // Fallback guide for iOS Safari, embedded preview iframes, or browsers without native prompt trigger
  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          compact
            ? 'min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[#161E29] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F7F8FA] transition-colors whitespace-nowrap shrink-0'
            : 'w-full min-h-[48px] px-4 py-3 rounded-xl border border-[#CBD5E1] bg-white text-[#161E29] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#F7F8FA] transition-colors'
        }
      >
        <Smartphone className="w-4 h-4 text-[#161E29] shrink-0" />
        <span>
          {label || (compact ? 'Add to Phone' : isAndroid ? 'Install on Android Home Screen' : 'Add to Phone Menu & Home Screen')}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Beikostzeit to your phone menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-md sm:rounded-3xl rounded-t-3xl bg-white p-6 shadow-2xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-[#161E29]">
                  Start from your phone menu
                </h3>
                <p className="text-xs text-[#5B6472] mt-0.5">
                  Add Beikostzeit as a standalone offline app icon.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#5B6472] hover:bg-[#F7F8FA]"
                aria-label="Close install instructions"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isInIframe && (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2.5">
                <p className="text-xs text-[#334155] leading-relaxed">
                  You are currently viewing inside an embedded preview. Open the app directly in{' '}
                  <strong>{isIOS ? 'Safari' : 'Chrome'}</strong> on your phone to add it to your app menu:
                </p>
                <button
                  type="button"
                  onClick={handleCopyAppUrl}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    linkCopied
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#161E29]'
                  }`}
                >
                  {linkCopied ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>App Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy App Link for {isIOS ? 'Safari' : 'Chrome'}</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-2 text-sm text-[#334155] list-decimal list-inside">
                <li>
                  Open this page in <strong>Safari</strong> on your iPhone or iPad.
                </li>
                <li>
                  Tap the <strong>Share</strong> icon in the toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </li>
                <li>
                  Launch <strong>Beikostzeit</strong> directly from your home screen—all data stays offline.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-sm text-[#334155] list-decimal list-inside">
                <li>
                  Open this app directly in <strong>Chrome</strong> (or Samsung Internet) on your phone.
                </li>
                <li>
                  Tap the browser menu (<strong>⋮</strong>) in the top corner.
                </li>
                <li>
                  Tap <strong>Add to Home screen</strong> → <strong>Install</strong> (or choose{' '}
                  <strong>Create shortcut</strong> if Chrome says the private preview link cannot be installed).
                </li>
                <li>
                  <strong>Beikostzeit</strong> will appear on your home screen for quick one-tap access.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[48px] rounded-xl bg-[#161E29] text-white text-sm font-semibold hover:bg-[#243041] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
