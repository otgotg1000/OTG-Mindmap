import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MindMapDocument } from '../types/mindmap';
import { IconClose, IconInbox, IconPlus, IconTrash } from './Icons';

interface InboxDrawerProps {
  doc: MindMapDocument;
  defaultTargetId: string;
  readOnly?: boolean;
  onAddItem: (text: string) => void;
  onPromoteItem: (itemId: string, targetParentId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onClose: () => void;
}

export const InboxDrawer: React.FC<InboxDrawerProps> = ({
  doc,
  defaultTargetId,
  readOnly = false,
  onAddItem,
  onPromoteItem,
  onDeleteItem,
  onClose,
}) => {
  const [draft, setDraft] = useState('');
  const [targetParentId, setTargetParentId] = useState<string>(
    doc.nodes[defaultTargetId] ? defaultTargetId : doc.rootId
  );
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!doc.nodes[targetParentId]) {
      setTargetParentId(doc.rootId);
    }
  }, [doc.nodes, doc.rootId, targetParentId]);

  useEffect(() => {
    if (!readOnly) {
      inputRef.current?.focus();
    }
  }, [readOnly]);

  const branchOptions = useMemo(() => {
    const list: Array<{ id: string; label: string }> = [];
    const visited = new Set<string>();
    const walk = (id: string, depth: number) => {
      if (visited.has(id)) return;
      visited.add(id);
      const n = doc.nodes[id];
      if (!n) return;
      const prefix = depth === 0 ? '' : `${'— '.repeat(Math.min(depth, 4))}`;
      const clean = n.text.replace(/\r?\n/g, ' ').trim() || 'Untitled';
      list.push({ id, label: `${prefix}${clean}` });
      for (const cid of n.childrenIds) {
        walk(cid, depth + 1);
      }
    };
    walk(doc.rootId, 0);
    return list;
  }, [doc.nodes, doc.rootId]);

  const items = doc.inboxItems || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    if (!draft.trim()) return;
    onAddItem(draft);
    setDraft('');
  };

  return (
    <aside
      aria-label="Brainstorm Inbox"
      className="no-print fixed left-4 top-16 bottom-16 z-30 w-80 max-md:inset-x-2 max-md:top-auto max-md:bottom-2 max-md:w-auto max-md:h-[62vh] hud-panel rounded-xl max-md:rounded-2xl flex flex-col overflow-hidden shadow-2xl"
    >
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border-panel)]">
        <div className="flex items-center gap-2 min-w-0">
          <IconInbox size={14} className="text-[var(--accent-primary)] shrink-0" />
          <h2 className="text-xs font-semibold text-[var(--text-primary)] truncate">
            Brainstorm Inbox
          </h2>
          <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
            · {items.length}
          </span>
        </div>
        <button
          type="button"
          aria-label="Close Brainstorm Inbox"
          onClick={onClose}
          className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <IconClose size={14} />
        </button>
      </div>

      {/* Quick Capture Form */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-b border-[var(--border-panel)] space-y-2.5"
      >
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            disabled={readOnly}
            aria-label="Quick capture idea"
            placeholder={
              readOnly
                ? 'Unlock map to capture ideas'
                : 'Type quick idea and press Enter...'
            }
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-sky-400 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={readOnly || !draft.trim()}
            aria-label="Add to Inbox"
            className="inline-flex items-center justify-center p-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-white disabled:opacity-40 transition-colors shrink-0"
          >
            <IconPlus size={14} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="inbox-target-branch"
            className="text-[11px] text-[var(--text-secondary)] whitespace-nowrap shrink-0"
          >
            Target branch:
          </label>
          <select
            id="inbox-target-branch"
            value={targetParentId}
            onChange={(e) => setTargetParentId(e.target.value)}
            className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded-md bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
          >
            {branchOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </form>

      {/* Captured Ideas List */}
      <div className="flex-1 overflow-y-auto otg-scroll p-3 space-y-2">
        {items.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-1.5">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              No unplaced ideas yet
            </p>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Capture raw thoughts quickly without breaking flow, then move each one onto any branch in one click.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="p-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] space-y-2"
            >
              <div className="text-xs text-[var(--text-primary)] leading-snug break-words">
                {item.text}
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => onPromoteItem(item.id, targetParentId)}
                  className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--text-primary)] hover:opacity-85 disabled:opacity-40 whitespace-nowrap"
                >
                  Move to Map
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  aria-label={`Delete inbox item ${item.text}`}
                  onClick={() => onDeleteItem(item.id)}
                  className="p-1 rounded-md text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 transition-colors"
                >
                  <IconTrash size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
