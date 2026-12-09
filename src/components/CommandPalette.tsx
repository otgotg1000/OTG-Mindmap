import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MindMapDocument } from '../types/mindmap';
import { searchNodes } from '../engine/treeOps';
import { IconClose, IconSearch } from './Icons';

interface CommandAction {
  id: string;
  label: string;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  doc: MindMapDocument;
  actions: CommandAction[];
  onClose: () => void;
  onJumpToNode: (nodeId: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  doc,
  actions,
  onClose,
  onJumpToNode,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const nodeMatches = useMemo(() => searchNodes(doc, query).slice(0, 14), [doc, query]);

  const filteredActions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 5);
    return actions.filter((a) => a.label.toLowerCase().includes(q));
  }, [actions, query]);

  const combined = useMemo(() => {
    const items: Array<
      | { kind: 'node'; id: string; title: string; subtitle: string }
      | { kind: 'action'; id: string; title: string; shortcut?: string; run: () => void }
    > = [];

    for (const m of nodeMatches) {
      items.push({
        kind: 'node',
        id: m.nodeId,
        title: m.text.replace(/\n/g, ' '),
        subtitle: m.pathLabels.length > 0 ? m.pathLabels.join(' / ') : 'Root Node',
      });
    }
    for (const a of filteredActions) {
      items.push({
        kind: 'action',
        id: a.id,
        title: a.label,
        shortcut: a.shortcut,
        run: a.run,
      });
    }
    return items;
  }, [nodeMatches, filteredActions]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const executeItem = (idx: number) => {
    const item = combined[idx];
    if (!item) return;
    if (item.kind === 'node') {
      onJumpToNode(item.id);
    } else {
      item.run();
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick Search and Command Palette"
      className="no-print fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg hud-panel rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-panel)]">
          <IconSearch size={16} className="text-[var(--text-secondary)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            aria-label="Search nodes, notes, or commands"
            placeholder="Search nodes, notes, or run a command..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(combined.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeItem(activeIdx);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          <button
            type="button"
            aria-label="Close Search"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto otg-scroll p-2 space-y-0.5">
          {combined.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              No matching nodes or commands found.
            </div>
          ) : (
            combined.map((item, idx) => {
              const active = idx === activeIdx;
              return (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => executeItem(idx)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      {item.kind === 'node' ? item.subtitle : 'Command'}
                    </div>
                  </div>
                  {item.kind === 'action' && item.shortcut && (
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-[var(--bg-input)] text-[var(--text-secondary)] border border-[var(--border-panel)] shrink-0">
                      {item.shortcut}
                    </kbd>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
