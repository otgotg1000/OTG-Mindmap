import React, { useState } from 'react';
import { MindMapDocument } from '../types/mindmap';
import {
  computeSubtreeProgress,
  isDescendant,
  resolveBranchColor,
} from '../engine/treeOps';
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronDown,
  IconChevronRight,
  IconClose,
  IconPlus,
  IconTrash,
} from './Icons';

interface OutlineSidebarProps {
  doc: MindMapDocument;
  selectedIds: string[];
  hierarchyNumbers?: Record<string, string>;
  onClose: () => void;
  onSelectAndCenter: (nodeId: string) => void;
  onUpdateText: (nodeId: string, text: string) => void;
  onAddChild: (parentId: string) => void;
  onReorder: (nodeId: string, dir: 'up' | 'down') => void;
  onMoveNode: (
    nodeId: string,
    newParentId: string,
    insertIndex?: number
  ) => void;
  onToggleCollapse: (nodeId: string) => void;
  onDelete: (nodeId: string) => void;
}

export const OutlineSidebar: React.FC<OutlineSidebarProps> = ({
  doc,
  selectedIds,
  hierarchyNumbers,
  onClose,
  onSelectAndCenter,
  onUpdateText,
  onAddChild,
  onReorder,
  onMoveNode,
  onToggleCollapse,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{
    targetId: string;
    placement: 'before' | 'child' | 'after';
  } | null>(null);

  const selectedSet = new Set(selectedIds);

  const renderRow = (nodeId: string, depth: number): React.ReactNode => {
    const node = doc.nodes[nodeId];
    if (!node) return null;
    const isRoot = nodeId === doc.rootId;
    const hasChildren = node.childrenIds.length > 0;
    const isSel = selectedSet.has(nodeId);
    const color = resolveBranchColor(doc, nodeId);
    const rollup = computeSubtreeProgress(doc.nodes, nodeId);

    const parent = node.parentId ? doc.nodes[node.parentId] : null;
    const sibIndex = parent ? parent.childrenIds.indexOf(nodeId) : -1;
    const canMoveUp = parent && sibIndex > 0;
    const canMoveDown =
      parent && sibIndex >= 0 && sibIndex < parent.childrenIds.length - 1;

    const isDropBefore =
      dropHint?.targetId === nodeId && dropHint.placement === 'before';
    const isDropAfter =
      dropHint?.targetId === nodeId && dropHint.placement === 'after';
    const isDropChild =
      dropHint?.targetId === nodeId && dropHint.placement === 'child';

    return (
      <div key={nodeId}>
        <div
          draggable={!isRoot && editingId !== nodeId}
          onDragStart={(e) => {
            if (isRoot) return;
            setDraggingId(nodeId);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', nodeId);
          }}
          onDragEnd={() => {
            setDraggingId(null);
            setDropHint(null);
          }}
          onDragOver={(e) => {
            if (!draggingId || draggingId === nodeId) return;
            if (isDescendant(doc.nodes, draggingId, nodeId)) return;
            e.preventDefault();
            const rect = e.currentTarget.getBoundingClientRect();
            const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
            let placement: 'before' | 'child' | 'after' = 'child';
            if (!isRoot) {
              if (relY < 0.28) placement = 'before';
              else if (relY > 0.72) placement = 'after';
            }
            setDropHint({ targetId: nodeId, placement });
          }}
          onDragLeave={() => {
            if (dropHint?.targetId === nodeId) {
              setDropHint(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (!draggingId || draggingId === nodeId || !dropHint) return;
            if (isDescendant(doc.nodes, draggingId, nodeId)) return;

            if (dropHint.placement === 'child' || isRoot || !parent) {
              onMoveNode(draggingId, nodeId);
            } else {
              const filtered = parent.childrenIds.filter(
                (cid) => cid !== draggingId
              );
              const idx = filtered.indexOf(nodeId);
              const insertIdx =
                dropHint.placement === 'before'
                  ? Math.max(0, idx)
                  : Math.max(0, idx + 1);
              onMoveNode(draggingId, parent.id, insertIdx);
            }
            setDraggingId(null);
            setDropHint(null);
          }}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          className={`group relative flex items-center gap-1.5 pr-2 py-1.5 rounded-lg text-[13px] transition-colors ${
            isDropChild
              ? 'ring-1 ring-sky-400 bg-[var(--accent-soft)]'
              : isSel
              ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
              : 'hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]'
          } ${draggingId === nodeId ? 'opacity-40' : ''}`}
        >
          {isDropBefore && (
            <span className="pointer-events-none absolute inset-x-2 top-0 h-0.5 bg-sky-400 rounded-full" />
          )}
          {isDropAfter && (
            <span className="pointer-events-none absolute inset-x-2 bottom-0 h-0.5 bg-sky-400 rounded-full" />
          )}

          {/* Fold / Expand */}
          {hasChildren && !isRoot ? (
            <button
              type="button"
              aria-label={
                node.collapsed ? `Expand ${node.text}` : `Collapse ${node.text}`
              }
              onClick={() => onToggleCollapse(nodeId)}
              className="w-4 h-4 flex items-center justify-center rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
            >
              {node.collapsed ? (
                <IconChevronRight size={13} />
              ) : (
                <IconChevronDown size={13} />
              )}
            </button>
          ) : (
            <span
              className="w-4 h-4 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: color }}
              />
            </span>
          )}

          {/* Inline Title / Click to Select & Pan */}
          {editingId === nodeId ? (
            <input
              type="text"
              autoFocus
              aria-label={`Edit outline title for ${node.text}`}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                onUpdateText(nodeId, e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  setEditingId(null);
                }
              }}
              onBlur={() => setEditingId(null)}
              className="flex-1 min-w-0 bg-[var(--bg-input)] px-1.5 py-0.5 rounded text-[13px] outline-none border border-sky-400"
            />
          ) : (
            <button
              type="button"
              onClick={() => onSelectAndCenter(nodeId)}
              onDoubleClick={() => {
                setEditingId(nodeId);
                setDraft(node.text.replace(/\n/g, ' '));
              }}
              className={`flex-1 min-w-0 text-left truncate ${
                isRoot ? 'font-semibold' : 'font-normal'
              }`}
              title="Click to focus · Double-click to edit · Drag to reorder"
            >
              {doc.autoNumbering && hierarchyNumbers?.[nodeId] && (
                <span className="mr-1.5 text-[11px] font-semibold text-sky-400 tabular-nums">
                  {hierarchyNumbers[nodeId]}
                </span>
              )}
              {node.emoji ? `${node.emoji} ` : ''}
              {node.text.replace(/\n/g, ' ')}
            </button>
          )}

          {rollup && (
            <span className="text-[10px] font-semibold text-sky-400 tabular-nums shrink-0">
              {rollup.completedTasks}/{rollup.totalTasks}
            </span>
          )}

          {/* Row Actions */}
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
            <button
              type="button"
              title="Add child node"
              aria-label={`Add child to ${node.text}`}
              onClick={() => onAddChild(nodeId)}
              className="p-1 rounded hover:bg-white/10 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <IconPlus size={12} />
            </button>
            {!isRoot && canMoveUp && (
              <button
                type="button"
                title="Move up"
                aria-label={`Move ${node.text} up`}
                onClick={() => onReorder(nodeId, 'up')}
                className="p-1 rounded hover:bg-white/10 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <IconArrowUp size={12} />
              </button>
            )}
            {!isRoot && canMoveDown && (
              <button
                type="button"
                title="Move down"
                aria-label={`Move ${node.text} down`}
                onClick={() => onReorder(nodeId, 'down')}
                className="p-1 rounded hover:bg-white/10 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <IconArrowDown size={12} />
              </button>
            )}
            {!isRoot && (
              <button
                type="button"
                title="Delete node"
                aria-label={`Delete ${node.text}`}
                onClick={() => onDelete(nodeId)}
                className="p-1 rounded hover:bg-rose-500/20 text-[var(--text-secondary)] hover:text-rose-400"
              >
                <IconTrash size={12} />
              </button>
            )}
          </div>
        </div>

        {!node.collapsed &&
          node.childrenIds.map((cid) => renderRow(cid, depth + 1))}
      </div>
    );
  };

  return (
    <aside
      aria-label="Outline View"
      className="no-print fixed left-4 top-16 bottom-16 z-30 w-72 max-md:inset-x-2 max-md:top-auto max-md:bottom-2 max-md:w-auto max-md:h-[62vh] hud-panel rounded-xl max-md:rounded-2xl flex flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border-panel)]">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold text-[var(--text-primary)]">
            Outline View
          </h2>
          <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
            {Object.keys(doc.nodes).length} nodes
          </span>
        </div>
        <button
          type="button"
          aria-label="Close Outline View"
          onClick={onClose}
          className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <IconClose size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto otg-scroll p-2 space-y-0.5">
        {renderRow(doc.rootId, 0)}
      </div>

      <div className="px-3.5 py-2 border-t border-[var(--border-panel)] text-[11px] text-[var(--text-muted)]">
        Drag rows to reorder · Double-click to edit
      </div>
    </aside>
  );
};
