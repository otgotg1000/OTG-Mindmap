import React, { useMemo, useState } from 'react';
import { MindMapDocument, PriorityLevel } from '../types/mindmap';
import {
  collectAllTags,
  collectKanbanTasks,
  KanbanColumnId,
} from '../engine/treeOps';
import {
  IconCheck,
  IconClose,
  IconKanban,
  IconPlus,
} from './Icons';

interface KanbanModalProps {
  doc: MindMapDocument;
  onMoveTask: (nodeId: string, column: KanbanColumnId) => void;
  onAddTask: (parentId: string, text: string, priority?: PriorityLevel) => void;
  onJumpToNode: (nodeId: string) => void;
  onClose: () => void;
}

const COLUMNS: Array<{
  id: KanbanColumnId;
  label: string;
  accentClass: string;
}> = [
  { id: 'todo', label: 'To Do', accentClass: 'bg-slate-500/15 text-slate-400' },
  { id: 'in-progress', label: 'In Progress', accentClass: 'bg-sky-500/15 text-sky-400' },
  { id: 'done', label: 'Done', accentClass: 'bg-emerald-500/15 text-emerald-400' },
];

export const KanbanModal: React.FC<KanbanModalProps> = ({
  doc,
  onMoveTask,
  onAddTask,
  onJumpToNode,
  onClose,
}) => {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<KanbanColumnId | null>(null);
  const [tagFilter, setTagFilter] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | undefined>(
    undefined
  );
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskParentId, setNewTaskParentId] = useState<string>(() => {
    const root = doc.nodes[doc.rootId];
    return root?.childrenIds[0] || doc.rootId;
  });

  const allTags = useMemo(() => collectAllTags(doc), [doc]);
  const allTasks = useMemo(() => collectKanbanTasks(doc), [doc]);

  const branchOptions = useMemo(() => {
    const root = doc.nodes[doc.rootId];
    const opts: Array<{ id: string; label: string }> = [
      { id: doc.rootId, label: `${doc.title} (Root)` },
    ];
    if (root) {
      for (const cid of root.childrenIds) {
        const child = doc.nodes[cid];
        if (child) {
          opts.push({
            id: cid,
            label: child.text.replace(/\r?\n/g, ' ').trim(),
          });
        }
      }
    }
    return opts;
  }, [doc]);

  const filteredTasks = useMemo(() => {
    return allTasks.filter((t) => {
      if (priorityFilter && t.node.priority !== priorityFilter) return false;
      if (tagFilter && !(t.node.tags || []).includes(tagFilter)) return false;
      return true;
    });
  }, [allTasks, priorityFilter, tagFilter]);

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTaskText.trim();
    if (!clean) return;
    const validParent = doc.nodes[newTaskParentId] ? newTaskParentId : doc.rootId;
    onAddTask(validParent, clean, priorityFilter);
    setNewTaskText('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kanban Task Board"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] hud-panel rounded-2xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)]">
              <IconKanban size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Task Board · {doc.title}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {allTasks.length} tracked task{allTasks.length === 1 ? '' : 's'} synced live with your mind map
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Priority filter pills */}
            <div className="flex items-center gap-1 bg-[var(--bg-input)] p-1 rounded-lg border border-[var(--border-panel)]">
              <button
                type="button"
                onClick={() => setPriorityFilter(undefined)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                  priorityFilter === undefined
                    ? 'bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                All
              </button>
              {([1, 2, 3] as PriorityLevel[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() =>
                    setPriorityFilter((prev) => (prev === p ? undefined : p))
                  }
                  className={`px-2 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                    priorityFilter === p
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  P{p}
                </button>
              ))}
            </div>

            {allTags.length > 0 && (
              <select
                aria-label="Filter tasks by tag"
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="px-2.5 py-1 rounded-lg text-xs bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none"
              >
                <option value="">All #tags</option>
                {allTags.map((tag) => (
                  <option key={tag} value={tag}>
                    #{tag}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              aria-label="Close Task Board"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              <IconClose size={15} />
            </button>
          </div>
        </div>

        {/* Quick Add Task Bar */}
        <form
          onSubmit={handleQuickCreate}
          className="px-5 py-2.5 border-b border-[var(--border-panel)] bg-[var(--bg-input)]/60 flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            aria-label="New task title"
            placeholder="Add a new task directly to a branch..."
            value={newTaskText}
            onChange={(e) => setNewTaskText(e.target.value)}
            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-panel-solid)] border border-[var(--border-panel)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-sky-400"
          />
          <select
            aria-label="Target parent branch"
            value={newTaskParentId}
            onChange={(e) => setNewTaskParentId(e.target.value)}
            className="max-w-[200px] px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-panel-solid)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none"
          >
            {branchOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                Under: {opt.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!newTaskText.trim()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500 hover:bg-sky-400 text-white transition-colors disabled:opacity-45"
          >
            <IconPlus size={13} />
            Add Task
          </button>
        </form>

        {/* 3 Kanban Columns */}
        <div className="flex-1 overflow-y-auto otg-scroll p-4 grid grid-cols-1 md:grid-cols-3 gap-3.5 min-h-[340px]">
          {COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.column === col.id);
            const isDropHighlight = dragOverCol === col.id;

            return (
              <div
                key={col.id}
                data-kanban-col={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.id);
                }}
                onDragLeave={() => {
                  if (dragOverCol === col.id) setDragOverCol(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain') || draggedId;
                  if (id) onMoveTask(id, col.id);
                  setDraggedId(null);
                  setDragOverCol(null);
                }}
                className={`rounded-xl border p-3 flex flex-col gap-2.5 transition-colors ${
                  isDropHighlight
                    ? 'border-sky-400 bg-[var(--accent-soft)]'
                    : 'border-[var(--border-panel)] bg-[var(--bg-input)]/70'
                }`}
              >
                <div className="flex items-center justify-between px-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold ${col.accentClass}`}
                  >
                    {col.id === 'done' && <IconCheck size={12} />}
                    {col.label}
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2 flex-1">
                  {colTasks.length === 0 ? (
                    <div className="py-8 px-3 text-center text-[11px] text-[var(--text-muted)] border border-dashed border-[var(--border-panel)] rounded-lg">
                      Drop tasks here or use ← / → buttons
                    </div>
                  ) : (
                    colTasks.map(({ node, branchColor, pathLabels }) => (
                      <div
                        key={node.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedId(node.id);
                          e.dataTransfer.setData('text/plain', node.id);
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverCol(null);
                        }}
                        style={{ borderLeftColor: branchColor }}
                        className="rounded-xl p-2.5 bg-[var(--bg-panel-solid)] border border-[var(--border-panel)] border-l-[3px] shadow-sm space-y-2 cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onJumpToNode(node.id);
                            }}
                            className="text-left text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors break-words [overflow-wrap:anywhere]"
                          >
                            {node.emoji ? `${node.emoji} ` : ''}
                            {node.text}
                          </button>

                          {node.priority && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 tabular-nums ${
                                node.priority === 1
                                  ? 'bg-rose-500/20 text-rose-400'
                                  : node.priority === 2
                                  ? 'bg-amber-500/20 text-amber-400'
                                  : 'bg-sky-500/20 text-sky-400'
                              }`}
                            >
                              P{node.priority}
                            </span>
                          )}
                        </div>

                        {pathLabels.length > 0 && (
                          <div className="text-[10px] text-[var(--text-muted)] truncate">
                            {pathLabels.join(' › ')}
                          </div>
                        )}

                        {node.tags && node.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {node.tags.map((t) => (
                              <span
                                key={t}
                                className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1 border-t border-[var(--border-panel)]">
                          <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                            {node.progress === 'done'
                              ? '100% Complete'
                              : node.progress === 'todo'
                              ? '0% To Do'
                              : `${node.progress}%`}
                          </span>

                          <div className="flex items-center gap-1">
                            {col.id !== 'todo' && (
                              <button
                                type="button"
                                aria-label={`Move ${node.text} to ${
                                  col.id === 'done' ? 'In Progress' : 'To Do'
                                }`}
                                onClick={() =>
                                  onMoveTask(
                                    node.id,
                                    col.id === 'done' ? 'in-progress' : 'todo'
                                  )
                                }
                                className="px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-input)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-secondary)]"
                              >
                                ← {col.id === 'done' ? 'In Progress' : 'To Do'}
                              </button>
                            )}
                            {col.id !== 'done' && (
                              <button
                                type="button"
                                aria-label={`Move ${node.text} to ${
                                  col.id === 'todo' ? 'In Progress' : 'Done'
                                }`}
                                onClick={() =>
                                  onMoveTask(
                                    node.id,
                                    col.id === 'todo' ? 'in-progress' : 'done'
                                  )
                                }
                                className="px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--accent-soft)] hover:opacity-85 text-[var(--accent-primary)]"
                              >
                                {col.id === 'todo' ? 'In Progress' : 'Done'} →
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
