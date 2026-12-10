import React, { useState } from 'react';
import { Info } from 'lucide-react';

interface InfoButtonProps {
  label?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

export const InfoButton: React.FC<InfoButtonProps> = ({
  label = 'More info',
  children,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="inline-block w-full">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={label}
        className={`min-h-[36px] min-w-[36px] px-2 py-1 rounded-xl inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
          open
            ? 'bg-[#EEF2F6] text-[#161E29]'
            : 'text-[#5B6472] hover:text-[#161E29] hover:bg-[#F7F8FA]'
        }`}
      >
        <Info className="w-4 h-4 shrink-0 text-[#161E29]" />
        <span className="underline decoration-dotted underline-offset-2">{label}</span>
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-2 rounded-xl bg-[#F7F8FA] border border-[#E2E8F0] p-3 text-xs text-[#334155] leading-relaxed space-y-1.5"
        >
          {children}
        </div>
      )}
    </div>
  );
};

interface InlineInfoTriggerProps {
  open: boolean;
  onToggle: () => void;
  ariaLabel?: string;
}

export const InlineInfoTrigger: React.FC<InlineInfoTriggerProps> = ({
  open,
  onToggle,
  ariaLabel = 'Toggle explanation',
}) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onToggle();
    }}
    aria-expanded={open}
    aria-label={ariaLabel}
    className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
      open
        ? 'bg-[#EEF2F6] text-[#161E29]'
        : 'text-[#5B6472] hover:bg-[#F7F8FA] hover:text-[#161E29]'
    }`}
  >
    <Info className="w-4 h-4" />
  </button>
);
