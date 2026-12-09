import React, { useMemo, useRef, useState } from 'react';
import { CustomTemplate, MindMapDocument } from '../types/mindmap';
import { MINDMAP_TEMPLATES } from '../engine/templates';
import { exportWorkspaceBackup } from '../engine/export';
import { validateWorkspaceBackup } from '../engine/treeOps';
import {
  IconClose,
  IconCopy,
  IconDownload,
  IconPlus,
  IconSearch,
  IconTrash,
} from './Icons';

interface MapsDrawerProps {
  maps: MindMapDocument[];
  activeMapId: string;
  customTemplates: CustomTemplate[];
  onClose: () => void;
  onSelectMap: (id: string) => void;
  onCreateMap: (title: string, templateId?: string) => void;
  onCreateFromCustomTemplate: (tpl: CustomTemplate, title?: string) => void;
  onSaveCurrentAsTemplate: (name: string) => void;
  onDeleteCustomTemplate: (id: string) => void;
  onDuplicateMap: (id: string) => void;
  onRenameMap: (id: string, title: string) => void;
  onDeleteMap: (id: string) => void;
  onRestoreWorkspace: (restored: MindMapDocument[]) => void;
  onNotify: (msg: string) => void;
}

export const MapsDrawer: React.FC<MapsDrawerProps> = ({
  maps,
  activeMapId,
  customTemplates,
  onClose,
  onSelectMap,
  onCreateMap,
  onCreateFromCustomTemplate,
  onSaveCurrentAsTemplate,
  onDeleteCustomTemplate,
  onDuplicateMap,
  onRenameMap,
  onDeleteMap,
  onRestoreWorkspace,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('blank');
  const [tplNameDraft, setTplNameDraft] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return maps;
    return maps.filter((m) => m.title.toLowerCase().includes(q));
  }, [maps, search]);

  const activeTemplate = useMemo(
    () =>
      MINDMAP_TEMPLATES.find((t) => t.id === selectedTemplateId) ||
      MINDMAP_TEMPLATES[0],
    [selectedTemplateId]
  );

  const selectedCustomTpl = useMemo(
    () => customTemplates.find((t) => t.id === selectedTemplateId) || null,
    [customTemplates, selectedTemplateId]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCustomTpl) {
      onCreateFromCustomTemplate(selectedCustomTpl, newTitle.trim() || undefined);
    } else {
      onCreateMap(newTitle.trim(), selectedTemplateId);
    }
    setNewTitle('');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setRestoreError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const restored = validateWorkspaceBackup(parsed);
      onRestoreWorkspace(restored);
      onNotify(`Restored ${restored.length} maps from backup`);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Invalid workspace backup file.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="My Maps Library"
      className="no-print fixed inset-0 z-50 flex bg-black/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm h-full hud-panel border-r border-[var(--border-panel)] flex flex-col">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-panel)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              My Maps
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Stored offline in IndexedDB
            </p>
          </div>
          <button
            type="button"
            aria-label="Close My Maps"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        {/* Create New Map + Template Picker */}
        <form
          onSubmit={handleCreate}
          className="p-3 border-b border-[var(--border-panel)] space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="New mind map title"
              placeholder={`${selectedCustomTpl ? selectedCustomTpl.name : activeTemplate.name} title...`}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500 text-white hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0"
            >
              <IconPlus size={14} />
              New Map
            </button>
          </div>

          <div>
            <div className="text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">
              Start from template
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {MINDMAP_TEMPLATES.map((tpl) => {
                const active = tpl.id === selectedTemplateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-input)] border-[var(--border-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold truncate">
                      {tpl.name}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[10px] text-[var(--text-muted)]">
              {selectedCustomTpl
                ? `Custom template (${Object.keys(selectedCustomTpl.doc.nodes).length} nodes)`
                : activeTemplate.description}
            </p>
          </div>

          {/* Custom Templates */}
          <div className="pt-2 border-t border-[var(--border-panel)] space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                aria-label="Save current map as template name"
                placeholder="Template name (from current map)..."
                value={tplNameDraft}
                onChange={(e) => setTplNameDraft(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1 text-[11px] rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveCurrentAsTemplate(tplNameDraft);
                  setTplNameDraft('');
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--bg-input)] border border-[var(--border-panel)] hover:border-sky-400 text-[var(--text-primary)] whitespace-nowrap shrink-0"
              >
                Save Template
              </button>
            </div>

            {customTemplates.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {customTemplates.map((ct) => {
                  const active = selectedTemplateId === ct.id;
                  return (
                    <div
                      key={ct.id}
                      className={`inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg border text-[11px] ${
                        active
                          ? 'bg-[var(--accent-soft)] border-sky-400 text-[var(--text-primary)]'
                          : 'bg-[var(--bg-input)] border-[var(--border-panel)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedTemplateId(ct.id)}
                        className="font-medium truncate max-w-[110px]"
                      >
                        {ct.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete custom template ${ct.name}`}
                        onClick={() => {
                          if (selectedTemplateId === ct.id) {
                            setSelectedTemplateId('blank');
                          }
                          onDeleteCustomTemplate(ct.id);
                        }}
                        className="p-0.5 rounded text-[var(--text-muted)] hover:text-rose-400"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </form>

        {/* Search */}
        <div className="px-3 py-2 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)]">
            <IconSearch size={13} className="text-[var(--text-muted)]" />
            <input
              type="text"
              aria-label="Filter saved maps"
              placeholder="Search maps..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
            />
          </div>
        </div>

        {/* Maps List */}
        <div className="flex-1 overflow-y-auto otg-scroll p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              No saved maps match your search.
            </div>
          ) : (
            filtered.map((m) => {
              const isActive = m.id === activeMapId;
              const nodeCount = Object.keys(m.nodes).length;
              const dateStr = new Date(m.updatedAt).toLocaleDateString();

              return (
                <div
                  key={m.id}
                  className={`group rounded-xl p-2.5 border transition-colors ${
                    isActive
                      ? 'bg-[var(--accent-soft)] border-sky-400/60'
                      : 'border-transparent hover:bg-[var(--bg-panel-hover)]'
                  }`}
                >
                  {renamingId === m.id ? (
                    <input
                      type="text"
                      autoFocus
                      aria-label={`Rename map ${m.title}`}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (renameDraft.trim()) {
                            onRenameMap(m.id, renameDraft.trim());
                          }
                          setRenamingId(null);
                        } else if (e.key === 'Escape') {
                          setRenamingId(null);
                        }
                      }}
                      onBlur={() => {
                        if (renameDraft.trim()) {
                          onRenameMap(m.id, renameDraft.trim());
                        }
                        setRenamingId(null);
                      }}
                      className="w-full px-2 py-1 text-xs rounded bg-[var(--bg-input)] border border-sky-400 outline-none"
                    />
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectMap(m.id);
                          onClose();
                        }}
                        onDoubleClick={() => {
                          setRenamingId(m.id);
                          setRenameDraft(m.title);
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {m.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                          {nodeCount} nodes · {dateStr}
                        </div>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          title="Duplicate map"
                          aria-label={`Duplicate ${m.title}`}
                          onClick={() => onDuplicateMap(m.id)}
                          className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10"
                        >
                          <IconCopy size={13} />
                        </button>
                        {maps.length > 1 && (
                          <button
                            type="button"
                            title="Delete map"
                            aria-label={`Delete ${m.title}`}
                            onClick={() => setConfirmDeleteId(m.id)}
                            className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/15"
                          >
                            <IconTrash size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {confirmDeleteId === m.id && (
                    <div className="mt-2 pt-2 border-t border-[var(--border-panel)] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-rose-400">
                        Delete this map?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded text-[11px] text-[var(--text-secondary)] hover:bg-white/10"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteMap(m.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-0.5 rounded text-[11px] font-medium bg-rose-500 text-white hover:bg-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Workspace Backup & Restore Footer */}
        <div className="p-3 border-t border-[var(--border-panel)] space-y-2">
          {restoreError && (
            <div className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 text-[11px]">
              {restoreError}
            </div>
          )}
          <input
            ref={backupInputRef}
            type="file"
            accept=".otg-backup.json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                exportWorkspaceBackup(maps);
                onNotify(`Backed up ${maps.length} maps`);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-input)] border border-[var(--border-panel)] hover:border-sky-400 text-[var(--text-primary)] transition-colors"
            >
              <IconDownload size={13} />
              Backup All ({maps.length})
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-input)] border border-[var(--border-panel)] hover:border-sky-400 text-[var(--text-primary)] transition-colors"
            >
              Restore Backup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
