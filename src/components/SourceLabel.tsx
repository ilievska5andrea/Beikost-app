import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { RecommendationType, SourceCitation } from '../types';

export function getRecommendationLabel(type: RecommendationType): string {
  switch (type) {
    case 'official_german':
      return 'Official German Recommendation';
    case 'practical_suggestion':
      return 'Evidence-Based Practical Suggestion';
    case 'optional_idea':
      return 'Optional Feeding Idea';
  }
}

export function getRecommendationToneClass(type: RecommendationType): string {
  switch (type) {
    case 'official_german':
      return 'text-[#161E29]';
    case 'practical_suggestion':
      return 'text-[#4A5550]';
    case 'optional_idea':
      return 'text-[#6B726E]';
  }
}

interface SourceCitationsListProps {
  sources: SourceCitation[];
  recommendationType?: RecommendationType;
  compact?: boolean;
}

export const SourceCitationsList: React.FC<SourceCitationsListProps> = ({
  sources,
  recommendationType,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(!compact);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="border-t border-[#E2E8F0] pt-3 mt-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left text-xs font-medium text-[#5B6472] hover:text-[#161E29] transition-colors"
      >
        <span className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#161E29] shrink-0" />
          <span>
            {recommendationType ? `${getRecommendationLabel(recommendationType)} · ` : ''}
            Sources ({sources.length})
          </span>
        </span>
        {expanded ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
      </button>

      {expanded && (
        <ul className="mt-2 space-y-2 text-xs text-[#5B6472]">
          {sources.map((src, idx) => (
            <li key={`${src.url}-${idx}`} className="bg-[#F7F8FA] rounded-xl p-3">
              <div className="font-medium text-[#161E29]">{src.organization}</div>
              <div className="mt-0.5">{src.title}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5B6472]">
                <span>Type: {getRecommendationLabel(src.type)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Checked {src.dateChecked}</span>
                <span aria-hidden="true">·</span>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#161E29] underline underline-offset-2 hover:text-[#23473D]"
                >
                  Open source <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
