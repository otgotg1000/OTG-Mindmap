import React from 'react';
import { MindNode } from '../types/mindmap';
import { IconChevronRight, IconClose } from './Icons';

interface PresentationBarProps {
  currentNode: MindNode | null;
  currentIndex: number;
  totalSlides: number;
  onPrev: () => void;
  onNext: () => void;
  onExit: () => void;
}

export const PresentationBar: React.FC<PresentationBarProps> = ({
  currentNode,
  currentIndex,
  totalSlides,
  onPrev,
  onNext,
  onExit,
}) => {
  const title =
    currentNode?.text.replace(/\n/g, ' ').replace(/[`*_]/g, '') || 'Slide';
  const hasNotes = Boolean(currentNode?.notes?.trim());

  return (
    <div className="no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2.5 max-w-[calc(100vw-24px)]">
      {hasNotes && (
        <div className="hud-panel rounded-xl px-4 py-2.5 max-w-md text-xs text-[var(--text-secondary)] leading-relaxed shadow-lg">
          <div className="text-[11px] font-semibold text-[var(--text-primary)] mb-1">
            Speaker Notes
          </div>
          <p className="whitespace-pre-wrap">{currentNode?.notes?.trim()}</p>
        </div>
      )}

      <div
        role="region"
        aria-label="Presentation Walkthrough Controls"
        className="hud-panel rounded-2xl px-3 py-2 flex items-center gap-2 shadow-2xl"
      >
        <button
          type="button"
          onClick={onPrev}
          disabled={currentIndex <= 0}
          aria-label="Previous Slide"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-35 transition-colors"
        >
          <IconChevronRight size={14} className="rotate-180" />
          <span>Prev</span>
        </button>

        <div className="px-2 text-center min-w-[140px] max-w-[260px]">
          <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
            {title}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
            Slide {currentIndex + 1} / {totalSlides}
          </div>
        </div>

        <button
          type="button"
          onClick={onNext}
          disabled={currentIndex >= totalSlides - 1}
          aria-label="Next Slide"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-sky-500 hover:bg-sky-400 text-white disabled:opacity-40 transition-colors"
        >
          <span>Next</span>
          <IconChevronRight size={14} />
        </button>

        <span className="h-4 w-px bg-[var(--border-panel)] mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={onExit}
          aria-label="Exit Presentation"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <IconClose size={13} />
          <span>Exit</span>
        </button>
      </div>
    </div>
  );
};
