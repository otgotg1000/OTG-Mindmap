import React, { useState } from 'react';
import { MapSnapshot } from '../types/mindmap';
import { IconClose, IconHistory, IconPlus, IconTrash } from './Icons';

interface HistoryModalProps {
  mapTitle: string;
  snapshots: MapSnapshot[];
  onSaveSnapshot: (label: string) => void;
  onRestoreSnapshot: (snapshot: MapSnapshot) => void;
  onDeleteSnapshot: (snapshotId: string) => void;
  onClose: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  mapTitle,
  snapshots,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onClose,
}) => {
  const [label, setLabel] = useState('');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSnapshot(label.trim() || 'Manual Snapshot');
    setLabel('');
  };

  const formatTimestamp = (ts: number) => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return new Date(ts).toLocaleString();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Version History"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg hud-panel rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[82vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2">
            <IconHistory size={16} className="text-[var(--accent-primary)]" />
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Version History
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[300px]">
                {mapTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Version History"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        <form
          onSubmit={handleSave}
          className="px-5 py-3 border-b border-[var(--border-panel)] flex items-center gap-2"
        >
          <input
            type="text"
            aria-label="Snapshot label"
            placeholder="Snapshot label (optional)..."
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500 hover:bg-sky-400 text-white transition-colors shrink-0"
          >
            <IconPlus size={13} />
            <span>Save Snapshot</span>
          </button>
        </form>

        <div className="flex-1 overflow-y-auto otg-scroll p-4 space-y-2">
          {snapshots.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                No snapshots saved yet for this mind map.
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Save a snapshot before major edits to restore anytime offline.
              </p>
            </div>
          ) : (
            snapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-panel)]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {snap.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {formatTimestamp(snap.createdAt)} · {snap.nodeCount} nodes
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRestoreSnapshot(snap)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--text-primary)] hover:opacity-85 transition-opacity"
                  >
                    Restore
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete snapshot ${snap.label}`}
                    onClick={() => onDeleteSnapshot(snap.id)}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <IconTrash size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
