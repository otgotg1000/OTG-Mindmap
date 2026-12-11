import React, { useMemo, useState } from 'react';
import { MindMapDocument, MindNode } from '../types/mindmap';
import { collectTimelineTasks, TimelineTaskItem } from '../engine/treeOps';
import { IconCalendar, IconCheck, IconClose } from './Icons';

interface TimelineModalProps {
  doc: MindMapDocument;
  readOnly?: boolean;
  onUpdateNode: (nodeId: string, patch: Partial<MindNode>) => void;
  onCycleProgress: (nodeId: string) => void;
  onJumpToNode: (nodeId: string) => void;
  onClose: () => void;
}

type TimelineFilter = 'all' | 'overdue' | 'today' | 'upcoming' | 'undated';

export const TimelineModal: React.FC<TimelineModalProps> = ({
  doc,
  readOnly = false,
  onUpdateNode,
  onCycleProgress,
  onJumpToNode,
  onClose,
}) => {
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [query, setQuery] = useState('');

  const items = useMemo(() => collectTimelineTasks(doc), [doc]);

  const counts = useMemo(() => {
    const c = { all: items.length, overdue: 0, today: 0, upcoming: 0, undated: 0 };
    for (const it of items) {
      if (it.bucket === 'overdue') c.overdue++;
      else if (it.bucket === 'today') c.today++;
      else if (it.bucket === 'upcoming') c.upcoming++;
      else if (it.bucket === 'undated') c.undated++;
    }
    return c;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (filter !== 'all' && it.bucket !== filter) return false;
      if (q) {
        const hay = `${it.node.text} ${it.pathLabels.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filter, items, query]);

  const renderToneText = (item: TimelineTaskItem) => {
    if (!item.dueStatus) {
      return <span className="text-[11px] text-[var(--text-muted)]">No date</span>;
    }
    const cls =
      item.dueStatus.tone === 'overdue'
        ? 'text-rose-400 font-semibold'
        : item.dueStatus.tone === 'today'
        ? 'text-amber-400 font-semibold'
        : item.dueStatus.tone === 'done'
        ? 'text-emerald-400 line-through'
        : item.dueStatus.tone === 'soon'
        ? 'text-sky-400 font-medium'
        : 'text-[var(--text-secondary)]';
    return (
      <span className={`text-[11px] tabular-nums whitespace-nowrap ${cls}`}>
        {item.dueStatus.label}
      </span>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Timeline and Schedule"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] hud-panel rounded-2xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <IconCalendar size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Timeline & Schedule · {doc.title}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {counts.overdue} overdue · {counts.today} due today · {counts.upcoming} upcoming
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close Timeline"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-2.5 border-b border-[var(--border-panel)] bg-[var(--bg-input)]/50 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-panel-solid)] border border-[var(--border-panel)]">
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'overdue', label: `Overdue (${counts.overdue})` },
                { id: 'today', label: `Today (${counts.today})` },
                { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
                { id: 'undated', label: `Unscheduled (${counts.undated})` },
              ] as { id: TimelineFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            aria-label="Filter scheduled items"
            placeholder="Filter tasks..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-48 px-2.5 py-1 text-xs rounded-lg bg-[var(--bg-panel-solid)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
          />
        </div>

        {/* Task Schedule Table */}
        <div className="flex-1 overflow-y-auto otg-scroll p-4">
          {filtered.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2 border border-dashed border-[var(--border-panel)] rounded-xl">
              <p className="text-xs font-medium text-[var(--text-primary)]">
                No tasks match this schedule view
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Add a priority, progress status, or due date to any node via the Inspector to track deadlines here.
              </p>
            </div>
          ) : (
            <div className="border border-[var(--border-panel)] rounded-xl overflow-hidden bg-[var(--bg-panel-solid)]">
              <div className="grid grid-cols-[minmax(0,1.6fr)_130px_130px_90px_90px] gap-2 px-3.5 py-2 text-[11px] font-semibold text-[var(--text-muted)] border-b border-[var(--border-panel)] bg-[var(--bg-input)]/60">
                <span>Topic & Branch</span>
                <span>Start Date</span>
                <span>Due Date</span>
                <span>Deadline</span>
                <span className="text-right">Status</span>
              </div>
              <div className="divide-y divide-[var(--border-panel)]">
                {filtered.map((item) => {
                  const isDone = item.node.progress === 'done';
                  return (
                    <div
                      key={item.node.id}
                      className="grid grid-cols-[minmax(0,1.6fr)_130px_130px_90px_90px] gap-2 items-center px-3.5 py-2.5 hover:bg-[var(--bg-panel-hover)] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: item.branchColor }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onJumpToNode(item.node.id);
                            }}
                            className={`text-xs font-semibold text-left truncate hover:text-[var(--accent-primary)] transition-colors ${
                              isDone
                                ? 'line-through text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {item.node.emoji ? `${item.node.emoji} ` : ''}
                            {item.node.text.replace(/\r?\n/g, ' ')}
                          </button>
                          {item.node.priority && (
                            <span className="text-[10px] font-bold text-[var(--text-muted)] tabular-nums shrink-0">
                              P{item.node.priority}
                            </span>
                          )}
                        </div>
                        {item.pathLabels.length > 0 && (
                          <div className="text-[10px] text-[var(--text-muted)] truncate pl-3.5">
                            {item.pathLabels.join(' › ')}
                          </div>
                        )}
                      </div>

                      <input
                        type="date"
                        disabled={readOnly}
                        aria-label={`Start date for ${item.node.text}`}
                        value={item.node.startDate || ''}
                        onChange={(e) =>
                          onUpdateNode(item.node.id, {
                            startDate: e.target.value || undefined,
                          })
                        }
                        className="px-1.5 py-1 rounded text-[11px] font-mono tabular-nums bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] disabled:opacity-50"
                      />

                      <input
                        type="date"
                        disabled={readOnly}
                        aria-label={`Due date for ${item.node.text}`}
                        value={item.node.dueDate || ''}
                        onChange={(e) =>
                          onUpdateNode(item.node.id, {
                            dueDate: e.target.value || undefined,
                          })
                        }
                        className="px-1.5 py-1 rounded text-[11px] font-mono tabular-nums bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] disabled:opacity-50"
                      />

                      <div>{renderToneText(item)}</div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => onCycleProgress(item.node.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium tabular-nums border transition-colors disabled:opacity-50 ${
                            isDone
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                              : 'bg-[var(--bg-input)] border-[var(--border-panel)] text-[var(--text-primary)] hover:border-sky-400'
                          }`}
                        >
                          {isDone && <IconCheck size={11} />}
                          {item.node.progress === 'done'
                            ? 'Done'
                            : item.node.progress === 'todo' || !item.node.progress
                            ? 'To Do'
                            : `${item.node.progress}%`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
