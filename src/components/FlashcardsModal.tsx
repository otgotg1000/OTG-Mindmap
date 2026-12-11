import React, { useMemo, useState } from 'react';
import { MindMapDocument } from '../types/mindmap';
import { buildFlashcardDeck } from '../engine/treeOps';
import { RichNodeText } from './RichNodeText';
import {
  IconCheck,
  IconChevronRight,
  IconClose,
  IconFlashcards,
  IconUndo,
} from './Icons';

interface FlashcardsModalProps {
  doc: MindMapDocument;
  selectedNodeId: string | null;
  onFocusNode: (nodeId: string) => void;
  onClose: () => void;
}

export const FlashcardsModal: React.FC<FlashcardsModalProps> = ({
  doc,
  selectedNodeId,
  onFocusNode,
  onClose,
}) => {
  const canUseBranchScope =
    Boolean(selectedNodeId) &&
    selectedNodeId !== doc.rootId &&
    Boolean(doc.nodes[selectedNodeId || '']);

  const [scope, setScope] = useState<'all' | 'branch'>(
    canUseBranchScope ? 'branch' : 'all'
  );
  const [cursor, setCursor] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [masteredIds, setMasteredIds] = useState<string[]>([]);
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  const deck = useMemo(
    () =>
      buildFlashcardDeck(
        doc,
        scope === 'branch' && canUseBranchScope ? selectedNodeId || undefined : undefined
      ),
    [doc, scope, canUseBranchScope, selectedNodeId]
  );

  const safeCursor = Math.min(cursor, Math.max(0, deck.length - 1));
  const currentCard = deck[safeCursor] || null;
  const masteredSet = useMemo(() => new Set(masteredIds), [masteredIds]);
  const reviewSet = useMemo(() => new Set(reviewIds), [reviewIds]);

  const resetSession = (nextScope?: 'all' | 'branch') => {
    if (nextScope) setScope(nextScope);
    setCursor(0);
    setRevealed(false);
    setMasteredIds([]);
    setReviewIds([]);
    setFinished(false);
  };

  const gradeCard = (result: 'mastered' | 'review') => {
    if (!currentCard) return;
    if (result === 'mastered') {
      setMasteredIds((prev) =>
        prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]
      );
      setReviewIds((prev) => prev.filter((id) => id !== currentCard.id));
    } else {
      setReviewIds((prev) =>
        prev.includes(currentCard.id) ? prev : [...prev, currentCard.id]
      );
      setMasteredIds((prev) => prev.filter((id) => id !== currentCard.id));
    }

    if (safeCursor + 1 >= deck.length) {
      setFinished(true);
      setRevealed(false);
    } else {
      setCursor(safeCursor + 1);
      setRevealed(false);
    }
  };

  const progressPct =
    deck.length > 0
      ? Math.round(((masteredIds.length + reviewIds.length) / deck.length) * 100)
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Flashcards Study Mode"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl hud-panel rounded-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2 min-w-0">
            <IconFlashcards size={16} className="text-sky-400 shrink-0" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
              Active Recall Flashcards
            </h2>
            {deck.length > 0 && !finished && (
              <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums shrink-0">
                {safeCursor + 1} / {deck.length}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-label="Close Flashcards"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        {/* Scope & Progress */}
        <div className="px-5 pt-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)]">
              <button
                type="button"
                onClick={() => resetSession('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  scope === 'all'
                    ? 'bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Whole Map
              </button>
              <button
                type="button"
                disabled={!canUseBranchScope}
                onClick={() => resetSession('branch')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors disabled:opacity-40 ${
                  scope === 'branch'
                    ? 'bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Selected Branch
              </button>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-medium tabular-nums">
              <span className="text-emerald-400">
                Mastered: {masteredIds.length}
              </span>
              <span className="text-amber-400">
                Review: {reviewIds.length}
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-[var(--bg-input)] overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Card Body */}
        <div className="p-5">
          {deck.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No study cards available in this scope yet.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Add child topics or notes to any node to generate active recall prompts.
              </p>
            </div>
          ) : finished ? (
            <div className="py-6 text-center space-y-4">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400">
                <IconCheck size={22} />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Session Complete
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Mastered {masteredIds.length} of {deck.length} topics ({reviewIds.length} marked for review).
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => resetSession()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white transition-colors"
                >
                  <IconUndo size={13} />
                  Study Again
                </button>
              </div>
            </div>
          ) : currentCard ? (
            <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-panel)] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-medium text-sky-400 truncate">
                    {currentCard.breadcrumbs.length > 0
                      ? currentCard.breadcrumbs.join(' › ')
                      : 'Root Topic'}
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] leading-snug">
                    <RichNodeText text={currentCard.prompt} readOnly />
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onFocusNode(currentCard.nodeId);
                    onClose();
                  }}
                  title="Jump to topic on canvas"
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] shrink-0"
                >
                  <span>Locate</span>
                  <IconChevronRight size={12} />
                </button>
              </div>

              {/* Hidden / Revealed Recall Area */}
              <div className="pt-3 border-t border-[var(--border-panel)]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Subtopics / Key Points ({currentCard.answers.length})
                  </span>
                  {(masteredSet.has(currentCard.id) || reviewSet.has(currentCard.id)) && (
                    <span
                      className={`text-[10px] font-semibold ${
                        masteredSet.has(currentCard.id)
                          ? 'text-emerald-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {masteredSet.has(currentCard.id) ? 'Mastered' : 'Review'}
                    </span>
                  )}
                </div>

                {!revealed ? (
                  <button
                    type="button"
                    onClick={() => setRevealed(true)}
                    className="w-full py-6 px-4 rounded-xl border border-dashed border-[var(--border-strong)] hover:border-sky-400 bg-[var(--bg-panel-solid)] text-center transition-colors"
                  >
                    <span className="block text-xs font-semibold text-sky-400">
                      Reveal Answer ({currentCard.answers.length} item{currentCard.answers.length === 1 ? '' : 's'})
                    </span>
                    <span className="block text-[11px] text-[var(--text-muted)] mt-1">
                      Recall key points first before checking
                    </span>
                  </button>
                ) : (
                  <div className="space-y-2.5">
                    <ul className="space-y-1.5">
                      {currentCard.answers.map((ans, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-xs text-[var(--text-primary)] bg-[var(--bg-panel-solid)] px-3 py-2 rounded-lg border border-[var(--border-panel)]"
                        >
                          <span className="text-sky-400 font-bold tabular-nums shrink-0">
                            {idx + 1}.
                          </span>
                          <span className="min-w-0 flex-1">
                            <RichNodeText text={ans} readOnly />
                          </span>
                        </li>
                      ))}
                    </ul>
                    {currentCard.notes && currentCard.answers[0] !== currentCard.notes && (
                      <div className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-panel-solid)] px-3 py-2 rounded-lg border border-[var(--border-panel)]">
                        <RichNodeText text={currentCard.notes} readOnly />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  disabled={safeCursor === 0}
                  onClick={() => {
                    setCursor((c) => Math.max(0, c - 1));
                    setRevealed(false);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-40"
                >
                  Prev
                </button>

                {revealed ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => gradeCard('review')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 transition-colors"
                    >
                      Need Review
                    </button>
                    <button
                      type="button"
                      onClick={() => gradeCard('mastered')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-white transition-colors"
                    >
                      Mastered
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRevealed(true)}
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white transition-colors"
                  >
                    Reveal Answer
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
