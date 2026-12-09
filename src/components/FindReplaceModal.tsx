import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MindMapDocument } from '../types/mindmap';
import { previewFindAndReplace } from '../engine/treeOps';
import { IconClose, IconReplace } from './Icons';

interface FindReplaceModalProps {
  doc: MindMapDocument;
  onReplaceAll: (
    query: string,
    replacement: string,
    options: { matchCase: boolean; includeNotes: boolean }
  ) => void;
  onJumpToNode: (nodeId: string) => void;
  onClose: () => void;
}

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({
  doc,
  onReplaceAll,
  onJumpToNode,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(true);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const previewItems = useMemo(
    () =>
      previewFindAndReplace(doc, query, replacement, {
        matchCase,
        includeNotes,
      }),
    [doc, query, replacement, matchCase, includeNotes]
  );

  const totalMatches = useMemo(
    () => previewItems.reduce((sum, item) => sum + item.occurrences, 0),
    [previewItems]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query || previewItems.length === 0) return;
    onReplaceAll(query, replacement, { matchCase, includeNotes });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Find and Replace"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg hud-panel rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[82vh]"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2">
            <IconReplace size={16} className="text-[var(--accent-primary)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Find &amp; Replace
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Find and Replace"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        <div className="p-5 space-y-3 border-b border-[var(--border-panel)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="find-replace-query"
                className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
              >
                Find text
              </label>
              <input
                ref={inputRef}
                id="find-replace-query"
                type="text"
                placeholder="Word or phrase..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="find-replace-target"
                className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
              >
                Replace with
              </label>
              <input
                id="find-replace-target"
                type="text"
                placeholder="Replacement text..."
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-4 text-xs text-[var(--text-secondary)]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={matchCase}
                  onChange={(e) => setMatchCase(e.target.checked)}
                  className="rounded accent-sky-500"
                />
                <span>Match case</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                  className="rounded accent-sky-500"
                />
                <span>Include notes</span>
              </label>
            </div>

            <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
              {query
                ? `${totalMatches} match${totalMatches === 1 ? '' : 'es'} in ${
                    previewItems.length
                  } field${previewItems.length === 1 ? '' : 's'}`
                : 'Type text to preview matches'}
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto otg-scroll px-5 py-3 space-y-2 min-h-[120px] max-h-60">
          {query && previewItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">
              No matching text found in this mind map.
            </div>
          ) : (
            previewItems.slice(0, 30).map((item, idx) => (
              <button
                key={`${item.nodeId}-${item.field}-${idx}`}
                type="button"
                onClick={() => {
                  onJumpToNode(item.nodeId);
                }}
                className="w-full text-left px-3 py-2 rounded-lg bg-[var(--bg-input)] hover:bg-[var(--bg-panel-hover)] border border-[var(--border-panel)] transition-colors space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                  <span>{item.field === 'notes' ? 'Node Notes' : 'Node Title'}</span>
                  <span className="tabular-nums">{item.occurrences}×</span>
                </div>
                <div className="text-xs text-[var(--text-secondary)] line-through truncate">
                  {item.before.replace(/\n/g, ' ')}
                </div>
                <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                  {item.after.replace(/\n/g, ' ')}
                </div>
              </button>
            ))
          )}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-panel)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!query || previewItems.length === 0}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-sky-500 hover:bg-sky-400 text-white disabled:opacity-40 transition-colors"
          >
            Replace All ({totalMatches})
          </button>
        </div>
      </form>
    </div>
  );
};
