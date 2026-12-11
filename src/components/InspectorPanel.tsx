import React, { useState } from 'react';
import {
  CrossLink,
  LineStyle,
  MindMapDocument,
  MindNode,
  NodeMarker,
  NodeShape,
  NodeSizeScale,
  NodeVisualVariant,
  PriorityLevel,
  ProgressState,
  StylePreset,
} from '../types/mindmap';
import { BRANCH_PALETTE } from '../engine/colors';
import { compressImageFileToDataUrl } from '../engine/imageUtils';
import {
  deleteAudioBlob,
  deleteStylePreset,
  getAudioBlob,
  loadStylePresets,
  saveAudioBlob,
  saveStylePreset,
} from '../engine/storage';
import {
  collectAllTags,
  formatAudioDuration,
  generateId,
  normalizeTag,
  resolveBranchColor,
} from '../engine/treeOps';
import {
  IconBoundary,
  IconBrace,
  IconChecklist,
  IconClose,
  IconExternalLink,
  IconFlag,
  IconIdea,
  IconImage,
  IconMic,
  IconMovePin,
  IconNote,
  IconPaintBrush,
  IconPreset,
  IconStar,
  IconStop,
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
  onAddSummaryBracket?: (
    parentId: string,
    startIndex: number,
    endIndex: number,
    label: string
  ) => void;
  onDeleteSummaryBracket?: (bracketId: string) => void;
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
  onAddSummaryBracket,
  onDeleteSummaryBracket,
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
  const [sumStartIdx, setSumStartIdx] = useState(0);
  const [sumEndIdx, setSumEndIdx] = useState(1);
  const [sumLabel, setSumLabel] = useState('Summary');
  const [imgLoading, setImgLoading] = useState(false);
  const [stylePresets, setStylePresets] = useState<StylePreset[]>(() =>
    loadStylePresets()
  );
  const [presetDraft, setPresetDraft] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const mediaStreamRef = React.useRef<MediaStream | null>(null);
  const recordTimerRef = React.useRef<number | null>(null);
  const recordStartRef = React.useRef<number>(0);
  const imgInputRef = React.useRef<HTMLInputElement | null>(null);
  const otherMaps = React.useMemo(
    () => allMaps.filter((m) => m.id !== doc.id),
    [allMaps, doc.id]
  );

  // Sync tab when explicitly opened via Note button & clamp summary indices when node changes
  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab, selectedNode?.id]);

  React.useEffect(() => {
    const len = selectedNode?.childrenIds.length || 0;
    setSumStartIdx(0);
    setSumEndIdx(Math.max(0, len - 1));
  }, [selectedNode?.id, selectedNode?.childrenIds.length]);

  // Load saved offline voice memo blob URL when selectedNode audioNote changes
  React.useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    const audioId = selectedNode?.audioNote?.id;
    if (!audioId) {
      setAudioUrl(null);
      return;
    }
    getAudioBlob(audioId).then((blob) => {
      if (!active || !blob) {
        if (active) setAudioUrl(null);
        return;
      }
      createdUrl = URL.createObjectURL(blob);
      setAudioUrl(createdUrl);
    });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [selectedNode?.audioNote?.id]);

  // Clean up recorder stream if unmounted while recording
  React.useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startVoiceRecording = async () => {
    if (!selectedNode || readOnly || recording) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onNotify('Audio recording is not supported in this browser');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setRecording(false);
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordStartRef.current) / 1000)
        );
        const blob = new Blob(chunks, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size === 0) return;
        const audioId = generateId('aud');
        if (selectedNode.audioNote?.id) {
          await deleteAudioBlob(selectedNode.audioNote.id);
        }
        await saveAudioBlob(audioId, blob);
        onUpdateNode(selectedNode.id, {
          audioNote: {
            id: audioId,
            durationSec,
            mimeType: blob.type || 'audio/webm',
            createdAt: Date.now(),
          },
        });
        onNotify(`Saved ${formatAudioDuration(durationSec)} voice memo offline`);
      };
      recordStartRef.current = Date.now();
      setRecordSecs(0);
      setRecording(true);
      mediaRecorderRef.current = recorder;
      recorder.start();
      recordTimerRef.current = window.setInterval(() => {
        setRecordSecs(Math.round((Date.now() - recordStartRef.current) / 1000));
      }, 400);
    } catch {
      setRecording(false);
      onNotify('Microphone permission denied or unavailable');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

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
      className="no-print fixed md:right-4 md:top-16 md:bottom-16 md:w-80 max-md:inset-x-2 max-md:bottom-2 max-md:h-[62vh] z-30 hud-panel rounded-xl max-md:rounded-2xl flex flex-col overflow-hidden"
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

                {/* Text Size & Card Fill */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Text Size
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'sm', label: 'S' },
                          { id: 'md', label: 'M' },
                          { id: 'lg', label: 'L' },
                        ] as { id: NodeSizeScale; label: string }[]
                      ).map((sz) => {
                        const active = (selectedNode.fontSize || 'md') === sz.id;
                        return (
                          <button
                            key={sz.id}
                            type="button"
                            disabled={readOnly}
                            aria-label={`Text size ${sz.label}`}
                            onClick={() =>
                              onUpdateNode(selectedNode.id, {
                                fontSize: sz.id === 'md' ? undefined : sz.id,
                              })
                            }
                            className={`py-1 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50 ${
                              active
                                ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                                : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {sz.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                      Card Fill
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'filled', label: 'Solid' },
                          { id: 'outline', label: 'Tint' },
                        ] as { id: NodeVisualVariant; label: string }[]
                      ).map((v) => {
                        const active = (selectedNode.variant || 'filled') === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            disabled={readOnly || selectedNode.id === doc.rootId}
                            aria-label={`Card fill ${v.label}`}
                            onClick={() =>
                              onUpdateNode(selectedNode.id, {
                                variant: v.id === 'filled' ? undefined : v.id,
                              })
                            }
                            className={`py-1 rounded-lg text-xs font-medium border transition-colors disabled:opacity-45 ${
                              active
                                ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                                : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {v.label}
                          </button>
                        );
                      })}
                    </div>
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

                {/* Saved Style Presets */}
                <div className="pt-2 border-t border-[var(--border-panel)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]">
                      <IconPreset size={13} />
                      <span>Style Presets</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {stylePresets.map((preset) => (
                      <div
                        key={preset.id}
                        className="inline-flex items-center rounded-lg border border-[var(--border-panel)] bg-[var(--bg-input)] overflow-hidden"
                      >
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => {
                            onUpdateNode(selectedNode.id, {
                              shape: preset.shape,
                              fontSize: preset.fontSize,
                              variant:
                                selectedNode.id === doc.rootId
                                  ? undefined
                                  : preset.variant,
                              color: preset.color,
                            });
                            onNotify(`Applied preset "${preset.name}"`);
                          }}
                          className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-45"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: preset.color || effectiveColor }}
                          />
                          <span>{preset.name}</span>
                        </button>
                        {!preset.isBuiltIn && (
                          <button
                            type="button"
                            aria-label={`Delete preset ${preset.name}`}
                            onClick={() => setStylePresets(deleteStylePreset(preset.id))}
                            className="px-1 py-1 text-[10px] text-[var(--text-muted)] hover:text-rose-400"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      aria-label="New style preset name"
                      placeholder="Save current style as..."
                      value={presetDraft}
                      onChange={(e) => setPresetDraft(e.target.value)}
                      className="flex-1 min-w-0 px-2.5 py-1 text-[11px] rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      disabled={!presetDraft.trim()}
                      onClick={() => {
                        const clean = presetDraft.trim();
                        if (!clean) return;
                        const next = saveStylePreset({
                          id: generateId('pre'),
                          name: clean,
                          shape: selectedNode.shape,
                          fontSize: selectedNode.fontSize,
                          variant: selectedNode.variant,
                          color: effectiveColor,
                          createdAt: Date.now(),
                        });
                        setStylePresets(next);
                        setPresetDraft('');
                        onNotify(`Saved style preset "${clean}"`);
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--text-primary)] hover:opacity-85 disabled:opacity-40 whitespace-nowrap"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {/* Inline Checklist Quick Insert & Pinned Position */}
                <div className="pt-2 border-t border-[var(--border-panel)] flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={readOnly}
                    aria-label="Add Inline Checklist Item"
                    onClick={() => {
                      const baseText = (selectedNode.text || '').trimEnd();
                      const nextText = baseText
                        ? `${baseText}\n- [ ] New task`
                        : '- [ ] New task';
                      onUpdateNode(selectedNode.id, { text: nextText });
                      onNotify('Added interactive canvas checklist item');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-[var(--border-panel)] bg-[var(--bg-input)] text-[var(--text-primary)] hover:border-sky-400 disabled:opacity-45"
                  >
                    <IconChecklist size={12} />
                    <span>+ Canvas Checklist</span>
                  </button>

                  {((selectedNode.dx && Math.abs(selectedNode.dx) >= 1) ||
                    (selectedNode.dy && Math.abs(selectedNode.dy) >= 1)) && (
                    <button
                      type="button"
                      disabled={readOnly}
                      aria-label="Reset Pinned Node Position"
                      onClick={() =>
                        onUpdateNode(selectedNode.id, {
                          dx: undefined,
                          dy: undefined,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 disabled:opacity-45"
                    >
                      <IconMovePin size={12} />
                      <span>Reset Pin</span>
                    </button>
                  )}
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

                {/* Summary Brackets ({ grouping) */}
                {selectedNode.childrenIds.length >= 1 &&
                  doc.layoutMode !== 'org' &&
                  doc.layoutMode !== 'fishbone' &&
                  onAddSummaryBracket && (
                    <div className="pt-2 border-t border-[var(--border-panel)] space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                        <IconBrace size={14} />
                        <span>Summary Bracket</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          aria-label="Summary start child"
                          disabled={readOnly}
                          value={sumStartIdx}
                          onChange={(e) => {
                            const nextS = Number(e.target.value);
                            setSumStartIdx(nextS);
                            if (sumEndIdx < nextS) setSumEndIdx(nextS);
                          }}
                          className="px-2 py-1 text-[11px] rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none"
                        >
                          {selectedNode.childrenIds.map((cid, i) => (
                            <option key={cid} value={i}>
                              From #{i + 1}: {(doc.nodes[cid]?.text || 'Child').slice(0, 14)}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Summary end child"
                          disabled={readOnly}
                          value={sumEndIdx}
                          onChange={(e) => {
                            const nextE = Number(e.target.value);
                            setSumEndIdx(Math.max(sumStartIdx, nextE));
                          }}
                          className="px-2 py-1 text-[11px] rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none"
                        >
                          {selectedNode.childrenIds.map((cid, i) => (
                            <option key={cid} value={i} disabled={i < sumStartIdx}>
                              To #{i + 1}: {(doc.nodes[cid]?.text || 'Child').slice(0, 14)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          disabled={readOnly}
                          aria-label="Summary bracket label"
                          placeholder="Summary label..."
                          value={sumLabel}
                          onChange={(e) => setSumLabel(e.target.value)}
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
                        />
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => {
                            onAddSummaryBracket(
                              selectedNode.id,
                              sumStartIdx,
                              sumEndIdx,
                              sumLabel
                            );
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--text-primary)] hover:opacity-85 disabled:opacity-45 whitespace-nowrap shrink-0"
                        >
                          Add Brace
                        </button>
                      </div>
                      {(doc.summaryBrackets || [])
                        .filter((sb) => sb.parentId === selectedNode.id)
                        .map((sb) => (
                          <div
                            key={sb.id}
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[11px]"
                          >
                            <span className="truncate text-[var(--text-primary)] font-medium tabular-nums">
                              #{sb.startIndex + 1}–#{sb.endIndex + 1}: {sb.label}
                            </span>
                            {!readOnly && onDeleteSummaryBracket && (
                              <button
                                type="button"
                                aria-label={`Delete summary ${sb.label}`}
                                onClick={() => onDeleteSummaryBracket(sb.id)}
                                className="p-0.5 text-[var(--text-muted)] hover:text-rose-400"
                              >
                                <IconTrash size={12} />
                              </button>
                            )}
                          </div>
                        ))}
                    </div>
                  )}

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

                {/* Schedule Dates */}
                <div className="pt-2 border-t border-[var(--border-panel)]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Schedule Dates
                    </span>
                    {(selectedNode.startDate || selectedNode.dueDate) && !readOnly && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateNode(selectedNode.id, {
                            startDate: undefined,
                            dueDate: undefined,
                          })
                        }
                        className="text-[11px] text-sky-400 hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label
                        htmlFor="node-start-date-input"
                        className="block text-[10px] text-[var(--text-muted)] mb-1"
                      >
                        Start Date
                      </label>
                      <input
                        id="node-start-date-input"
                        type="date"
                        disabled={readOnly}
                        value={selectedNode.startDate || ''}
                        onChange={(e) =>
                          onUpdateNode(selectedNode.id, {
                            startDate: e.target.value || undefined,
                          })
                        }
                        className="w-full px-2 py-1 text-[11px] font-mono tabular-nums rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400 disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="node-due-date-input"
                        className="block text-[10px] text-[var(--text-muted)] mb-1"
                      >
                        Due Date
                      </label>
                      <input
                        id="node-due-date-input"
                        type="date"
                        disabled={readOnly}
                        value={selectedNode.dueDate || ''}
                        onChange={(e) =>
                          onUpdateNode(selectedNode.id, {
                            dueDate: e.target.value || undefined,
                          })
                        }
                        className="w-full px-2 py-1 text-[11px] font-mono tabular-nums rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400 disabled:opacity-50"
                      />
                    </div>
                  </div>
                </div>

                {/* Offline Voice Memo */}
                <div className="pt-2 border-t border-[var(--border-panel)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                      <IconMic size={13} />
                      <span>Offline Voice Memo</span>
                    </span>
                    {selectedNode.audioNote && (
                      <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                        {formatAudioDuration(selectedNode.audioNote.durationSec)}
                      </span>
                    )}
                  </div>

                  {recording ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-rose-400 tabular-nums">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        Recording {formatAudioDuration(recordSecs)}
                      </span>
                      <button
                        type="button"
                        onClick={stopVoiceRecording}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500 text-white hover:bg-rose-400"
                      >
                        <IconStop size={11} />
                        <span>Stop & Save</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={readOnly}
                        aria-label="Record Offline Voice Memo"
                        onClick={startVoiceRecording}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg text-xs font-medium bg-[var(--bg-input)] border border-[var(--border-panel)] hover:border-sky-400 text-[var(--text-primary)] disabled:opacity-45"
                      >
                        <IconMic size={13} />
                        <span>
                          {selectedNode.audioNote ? 'Re-record Memo' : 'Record Voice Memo'}
                        </span>
                      </button>
                      {selectedNode.audioNote && !readOnly && (
                        <button
                          type="button"
                          aria-label="Delete Voice Memo"
                          onClick={async () => {
                            const oldId = selectedNode.audioNote?.id;
                            onUpdateNode(selectedNode.id, { audioNote: undefined });
                            if (oldId) await deleteAudioBlob(oldId);
                            onNotify('Removed voice memo');
                          }}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 bg-[var(--bg-input)] border border-[var(--border-panel)]"
                        >
                          <IconTrash size={13} />
                        </button>
                      )}
                    </div>
                  )}

                  {audioUrl && (
                    <audio
                      controls
                      src={audioUrl}
                      className="w-full h-8 rounded-lg"
                    />
                  )}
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
