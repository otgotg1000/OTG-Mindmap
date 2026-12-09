import React, { useState } from 'react';
import {
  CrossLink,
  LineStyle,
  MindMapDocument,
  MindNode,
  NodeMarker,
  NodeShape,
  PriorityLevel,
  ProgressState,
} from '../types/mindmap';
import { BRANCH_PALETTE } from '../engine/colors';
import { compressImageFileToDataUrl } from '../engine/imageUtils';
import {
  collectAllTags,
  normalizeTag,
  resolveBranchColor,
} from '../engine/treeOps';
import {
  IconBoundary,
  IconClose,
  IconExternalLink,
  IconFlag,
  IconIdea,
  IconImage,
  IconNote,
  IconPaintBrush,
  IconStar,
  IconTag,
  IconTrash,
  IconWarning,
} from './Icons';

interface InspectorPanelProps {
  doc: MindMapDocument;
  allMaps?: MindMapDocument[];
  readOnly?: boolean;
  selectedNode: MindNode | null;
  selectedCrossLink: CrossLink | null;
  initialTab?: 'style' | 'notes';
  onClose: () => void;
  onUpdateNode: (
    nodeId: string,
    patch: Partial<Omit<MindNode, 'id' | 'parentId' | 'childrenIds'>>
  ) => void;
  onMergeMapBranch?: (targetParentId: string, sourceMap: MindMapDocument) => void;
  onApplyStyleSiblings: (nodeId: string) => void;
  onApplyStyleBranch: (nodeId: string) => void;
  onOpenNotesDrawer: () => void;
  onNotify: (msg: string) => void;
  onUpdateLineStyle: (style: LineStyle) => void;
  onUpdateCrossLink: (linkId: string, label: string) => void;
  onDeleteCrossLink: (linkId: string) => void;
}

const EMOJI_PRESETS = ['🚀', '💡', '🎯', '📌', '✅', '⚡', '🔥', '🧠', '📅', '🛠️'];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  doc,
  allMaps = [],
  readOnly = false,
  selectedNode,
  selectedCrossLink,
  initialTab = 'style',
  onClose,
  onUpdateNode,
  onMergeMapBranch,
  onApplyStyleSiblings,
  onApplyStyleBranch,
  onOpenNotesDrawer,
  onNotify,
  onUpdateLineStyle,
  onUpdateCrossLink,
  onDeleteCrossLink,
}) => {
  const [tab, setTab] = useState<'style' | 'notes'>(initialTab);
  const [tagDraft, setTagDraft] = useState('');
  const [mergeMapId, setMergeMapId] = useState('');
  const [imgLoading, setImgLoading] = useState(false);
  const imgInputRef = React.useRef<HTMLInputElement | null>(null);
  const otherMaps = React.useMemo(
    () => allMaps.filter((m) => m.id !== doc.id),
    [allMaps, doc.id]
  );

  // Sync tab when explicitly opened via Note button
  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab, selectedNode?.id]);

  const effectiveColor = selectedNode
    ? resolveBranchColor(doc, selectedNode.id)
    : BRANCH_PALETTE[0];
  const allMapTags = React.useMemo(() => collectAllTags(doc), [doc]);

  const handleAddTag = () => {
    if (!selectedNode) return;
    const clean = normalizeTag(tagDraft);
    if (!clean) return;
    const existing = selectedNode.tags || [];
    if (!existing.includes(clean)) {
      onUpdateNode(selectedNode.id, { tags: [...existing, clean] });
    }
    setTagDraft('');
  };

  return (
    <aside
      aria-label="Node Inspector"
      className="no-print fixed right-4 top-16 bottom-16 z-30 w-80 hud-panel rounded-xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border-panel)]">
        <h2 className="text-xs font-semibold text-[var(--text-primary)]">
          {selectedCrossLink
            ? 'Relationship Inspector'
            : selectedNode
            ? 'Node Inspector'
            : 'Map Styling'}
        </h2>
        <button
          type="button"
          aria-label="Close Inspector"
          onClick={onClose}
          className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <IconClose size={14} />
        </button>
      </div>
      {readOnly && (
        <div className="px-4 py-1.5 bg-amber-500/10 border-b border-[var(--border-panel)] text-[11px] font-medium text-amber-400">
          Map is locked (Read-Only). Unlock to edit.
        </div>
      )}

      {/* Cross-Link Inspector */}
      {selectedCrossLink ? (
        <div className="p-4 space-y-4 overflow-y-auto otg-scroll flex-1">
          <div>
            <div className="text-[11px] text-[var(--text-muted)] mb-1">
              Connected Nodes
            </div>
            <div className="text-xs text-[var(--text-primary)] font-medium">
              {doc.nodes[selectedCrossLink.fromId]?.text || 'Source'} →{' '}
              {doc.nodes[selectedCrossLink.toId]?.text || 'Target'}
            </div>
          </div>

          <div>
            <label
              htmlFor="crosslink-label-input"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Relationship Label
            </label>
            <input
              id="crosslink-label-input"
              type="text"
              value={selectedCrossLink.label || ''}
              placeholder="e.g., Depends on, Syncs with"
              onChange={(e) =>
                onUpdateCrossLink(selectedCrossLink.id, e.target.value)
              }
              className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
            />
          </div>

          <button
            type="button"
            onClick={() => onDeleteCrossLink(selectedCrossLink.id)}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 transition-colors"
          >
            <IconTrash size={14} />
            Delete Relationship
          </button>
        </div>
      ) : !selectedNode ? (
        <div className="p-4 space-y-5 overflow-y-auto otg-scroll flex-1">
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Select any node on the canvas to customize its shape, branch color,
            badges, notes, or hyperlink.
          </p>

          <div>
            <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
              Branch Line Style
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'tapered', label: 'Tapered' },
                  { id: 'bezier', label: 'Bézier' },
                  { id: 'orthogonal', label: 'Step' },
                ] as { id: LineStyle; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateLineStyle(opt.id)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    doc.lineStyle === opt.id
                      ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                      : 'border-[var(--border-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Segmented Tabs */}
          <div className="px-4 pt-3 pb-2">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-input)]">
              <button
                type="button"
                onClick={() => setTab('style')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  tab === 'style'
                    ? 'bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Style & Badges
              </button>
              <button
                type="button"
                onClick={() => setTab('notes')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                  tab === 'notes'
                    ? 'bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Notes & Link
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto otg-scroll px-4 pb-4 space-y-4">
            {tab === 'style' ? (
              <>
                {/* Shape */}
                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Node Shape
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'rect', label: 'Rectangle' },
                        { id: 'pill', label: 'Rounded Pill' },
                        { id: 'underline', label: 'Underline' },
                        { id: 'diamond', label: 'Diamond' },
                      ] as { id: NodeShape; label: string }[]
                    ).map((s) => {
                      const active =
                        (selectedNode.shape ||
                          (selectedNode.id === doc.rootId ? 'pill' : 'rect')) ===
                        s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            onUpdateNode(selectedNode.id, { shape: s.id })
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left transition-colors ${
                            active
                              ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                              : 'border-[var(--border-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Branch Color */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Branch Color
                    </span>
                    {selectedNode.color && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateNode(selectedNode.id, { color: undefined })
                        }
                        className="text-[11px] text-sky-400 hover:underline"
                      >
                        Reset Inherited
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {BRANCH_PALETTE.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Set color ${hex}`}
                        onClick={() =>
                          onUpdateNode(selectedNode.id, { color: hex })
                        }
                        style={{ backgroundColor: hex }}
                        className={`w-6 h-6 rounded-full transition-transform ${
                          effectiveColor === hex
                            ? 'ring-2 ring-offset-2 ring-sky-400 ring-offset-[var(--bg-panel-solid)] scale-110'
                            : 'hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Style Painter */}
                  <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                    <button
                      type="button"
                      disabled={selectedNode.id === doc.rootId}
                      onClick={() => onApplyStyleSiblings(selectedNode.id)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-[var(--border-panel)] bg-[var(--bg-input)] hover:border-sky-400 text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <IconPaintBrush size={12} />
                      Copy to Siblings
                    </button>
                    <button
                      type="button"
                      disabled={selectedNode.childrenIds.length === 0}
                      onClick={() => onApplyStyleBranch(selectedNode.id)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium border border-[var(--border-panel)] bg-[var(--bg-input)] hover:border-sky-400 text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <IconPaintBrush size={12} />
                      Copy to Branch
                    </button>
                  </div>
                </div>

                {/* Priority & Progress */}
                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Priority
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNode(selectedNode.id, { priority: undefined })
                      }
                      className={`py-1.5 rounded-lg text-xs font-medium border ${
                        !selectedNode.priority
                          ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                          : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                      }`}
                    >
                      None
                    </button>
                    {([1, 2, 3] as PriorityLevel[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          onUpdateNode(selectedNode.id, { priority: p })
                        }
                        className={`py-1.5 rounded-lg text-xs font-bold border tabular-nums ${
                          selectedNode.priority === p
                            ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                            : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                        }`}
                      >
                        P{p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Progress
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: undefined, label: 'None' },
                        { id: 'todo', label: '0%' },
                        { id: '25', label: '25%' },
                        { id: '50', label: '50%' },
                        { id: '75', label: '75%' },
                        { id: 'done', label: 'Done' },
                      ] as { id: ProgressState | undefined; label: string }[]
                    ).map((pr) => (
                      <button
                        key={pr.label}
                        type="button"
                        onClick={() =>
                          onUpdateNode(selectedNode.id, { progress: pr.id })
                        }
                        className={`py-1.5 rounded-lg text-xs font-medium border tabular-nums ${
                          selectedNode.progress === pr.id
                            ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                            : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {pr.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Status Markers */}
                <div>
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Marker & Emoji
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 mb-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNode(selectedNode.id, { marker: undefined })
                      }
                      className={`py-1.5 rounded-lg text-[11px] border ${
                        !selectedNode.marker
                          ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                          : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                      }`}
                    >
                      None
                    </button>
                    {(
                      [
                        { id: 'flag', Icon: IconFlag },
                        { id: 'idea', Icon: IconIdea },
                        { id: 'star', Icon: IconStar },
                        { id: 'warning', Icon: IconWarning },
                      ] as { id: NodeMarker; Icon: React.FC<{ size?: number }> }[]
                    ).map(({ id, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        aria-label={`Marker ${id}`}
                        onClick={() =>
                          onUpdateNode(selectedNode.id, { marker: id })
                        }
                        className={`py-1.5 rounded-lg border flex items-center justify-center ${
                          selectedNode.marker === id
                            ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                            : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Icon size={14} />
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {EMOJI_PRESETS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() =>
                          onUpdateNode(selectedNode.id, {
                            emoji: selectedNode.emoji === em ? undefined : em,
                          })
                        }
                        className={`w-7 h-7 rounded-md text-sm flex items-center justify-center transition-colors ${
                          selectedNode.emoji === em
                            ? 'bg-[var(--accent-soft)] ring-1 ring-sky-400'
                            : 'hover:bg-[var(--bg-panel-hover)]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tags (#tag) */}
                <div className="pt-2 border-t border-[var(--border-panel)]">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    <IconTag size={13} />
                    <span>Tags</span>
                  </div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <input
                      type="text"
                      aria-label="Add node tag"
                      placeholder="Add #tag (e.g. mvp, review)"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      onClick={handleAddTag}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--text-primary)] hover:opacity-85"
                    >
                      Add
                    </button>
                  </div>

                  {selectedNode.tags && selectedNode.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {selectedNode.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          title={`Remove #${tag}`}
                          onClick={() => {
                            const next = (selectedNode.tags || []).filter(
                              (t) => t !== tag
                            );
                            onUpdateNode(selectedNode.id, {
                              tags: next.length > 0 ? next : undefined,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--text-primary)] hover:bg-rose-500/20 hover:text-rose-400 transition-colors"
                        >
                          <span>#{tag}</span>
                          <span aria-hidden="true">×</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {allMapTags.some(
                    (t) => !(selectedNode.tags || []).includes(t)
                  ) && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-[var(--text-muted)] mr-0.5">
                        Existing:
                      </span>
                      {allMapTags
                        .filter((t) => !(selectedNode.tags || []).includes(t))
                        .slice(0, 8)
                        .map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              onUpdateNode(selectedNode.id, {
                                tags: [...(selectedNode.tags || []), tag],
                              })
                            }
                            className="px-1.5 py-0.5 rounded text-[10px] text-[var(--text-secondary)] bg-[var(--bg-input)] hover:bg-[var(--bg-panel-hover)] border border-[var(--border-panel)]"
                          >
                            +#{tag}
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                {/* Subtree Boundary */}
                <div className="pt-2 border-t border-[var(--border-panel)]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                      <IconBoundary size={14} />
                      Subtree Boundary
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNode(selectedNode.id, {
                          boundary: {
                            enabled: !selectedNode.boundary?.enabled,
                            label: selectedNode.boundary?.label || '',
                          },
                        })
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        selectedNode.boundary?.enabled
                          ? 'bg-sky-500 text-white'
                          : 'bg-[var(--bg-input)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {selectedNode.boundary?.enabled ? 'Enabled' : 'Off'}
                    </button>
                  </div>
                  {selectedNode.boundary?.enabled && (
                    <input
                      type="text"
                      aria-label="Boundary summary label"
                      placeholder="Optional boundary label..."
                      value={selectedNode.boundary.label || ''}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.id, {
                          boundary: {
                            enabled: true,
                            label: e.target.value,
                            color: selectedNode.boundary?.color,
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
                    />
                  )}
                </div>

                {/* Map Line Style */}
                <div className="pt-2 border-t border-[var(--border-panel)]">
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Map Branch Line Style
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'tapered', label: 'Tapered' },
                        { id: 'bezier', label: 'Bézier' },
                        { id: 'orthogonal', label: 'Step' },
                      ] as { id: LineStyle; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateLineStyle(opt.id)}
                        className={`px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          doc.lineStyle === opt.id
                            ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                            : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenNotesDrawer}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--accent-soft)] border border-[var(--accent-primary)]/40 text-[var(--accent-primary)] hover:opacity-90 transition-opacity"
                >
                  <IconNote size={14} />
                  Open Rich Markdown Editor
                </button>

                {/* Rich Node Notes */}
                <div>
                  <label
                    htmlFor="node-notes-editor"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Node Notes (Markdown supported)
                  </label>
                  <textarea
                    id="node-notes-editor"
                    rows={7}
                    placeholder="Add detailed notes, context, or checklists for this topic..."
                    value={selectedNode.notes || ''}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, { notes: e.target.value })
                    }
                    className="w-full p-3 text-xs leading-relaxed rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400 resize-y"
                  />
                </div>

                {/* Offline Image Attachment */}
                <div className="pt-1">
                  <div className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                    Node Image (Stored Offline)
                  </div>
                  <input
                    ref={imgInputRef}
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setImgLoading(true);
                      try {
                        const dataUrl = await compressImageFileToDataUrl(file);
                        onUpdateNode(selectedNode.id, { image: dataUrl });
                        onNotify('Attached image to node');
                      } catch (err) {
                        onNotify(
                          err instanceof Error ? err.message : 'Invalid image'
                        );
                      } finally {
                        setImgLoading(false);
                      }
                    }}
                    className="hidden"
                  />
                  {selectedNode.image ? (
                    <div className="space-y-2">
                      <img
                        src={selectedNode.image}
                        alt="Node preview"
                        className="w-full max-h-32 object-cover rounded-lg border border-[var(--border-panel)]"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={imgLoading}
                          onClick={() => imgInputRef.current?.click()}
                          className="py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-input)] border border-[var(--border-panel)] hover:border-sky-400 text-[var(--text-primary)]"
                        >
                          {imgLoading ? 'Compressing...' : 'Replace'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateNode(selectedNode.id, { image: undefined })
                          }
                          className="py-1.5 rounded-lg text-xs font-medium bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={imgLoading}
                      onClick={() => imgInputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium bg-[var(--bg-input)] border border-dashed border-[var(--border-strong)] hover:border-sky-400 text-[var(--text-primary)]"
                    >
                      <IconImage size={14} />
                      {imgLoading ? 'Compressing...' : 'Upload Image (or Paste Ctrl+V)'}
                    </button>
                  )}
                </div>

                {/* Hyperlink */}
                <div>
                  <label
                    htmlFor="node-hyperlink-input"
                    className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Hyperlink URL
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="node-hyperlink-input"
                      type="url"
                      placeholder="https://example.com"
                      value={selectedNode.hyperlink || ''}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.id, {
                          hyperlink: e.target.value,
                        })
                      }
                      className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
                    />
                    {selectedNode.hyperlink?.trim() && (
                      <a
                        href={selectedNode.hyperlink}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="Open hyperlink"
                        className="p-2 rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-sky-400 hover:text-sky-300"
                      >
                        <IconExternalLink size={14} />
                      </a>
                    )}
                  </div>
                </div>

                {/* Inter-Map Link & Merge Branch */}
                {otherMaps.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border-panel)] space-y-3">
                    <div>
                      <label
                        htmlFor="node-linked-map-select"
                        className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                      >
                        Link to Another Map
                      </label>
                      <select
                        id="node-linked-map-select"
                        disabled={readOnly}
                        value={selectedNode.linkedMapId || ''}
                        onChange={(e) =>
                          onUpdateNode(selectedNode.id, {
                            linkedMapId: e.target.value || undefined,
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400 disabled:opacity-50"
                      >
                        <option value="">None</option>
                        {otherMaps.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    {onMergeMapBranch && (
                      <div>
                        <label
                          htmlFor="merge-map-branch-select"
                          className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                        >
                          Merge Branch from Another Map
                        </label>
                        <div className="flex items-center gap-1.5">
                          <select
                            id="merge-map-branch-select"
                            disabled={readOnly}
                            value={mergeMapId}
                            onChange={(e) => setMergeMapId(e.target.value)}
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400 disabled:opacity-50"
                          >
                            <option value="">Choose map...</option>
                            {otherMaps.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.title}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={readOnly || !mergeMapId}
                            onClick={() => {
                              const src = otherMaps.find((m) => m.id === mergeMapId);
                              if (src) {
                                onMergeMapBranch(selectedNode.id, src);
                                setMergeMapId('');
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--text-primary)] hover:opacity-85 disabled:opacity-40 whitespace-nowrap shrink-0"
                          >
                            Merge
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </aside>
  );
};
