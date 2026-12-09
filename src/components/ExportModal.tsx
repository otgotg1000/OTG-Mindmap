import React, { useRef, useState } from 'react';
import { LayoutResult, MindMapDocument, ThemeMode } from '../types/mindmap';
import {
  exportMapAsHtml,
  exportMapAsJson,
  exportMapAsMarkdown,
  exportMapAsOpml,
  exportMapAsPng,
  exportMapAsSvg,
  exportTasksAsCsvFile,
  exportWorkspaceBackup,
} from '../engine/export';
import {
  exportToMarkdown,
  importFromMarkdown,
  importFromOpml,
  validateAndNormalizeDocument,
  validateWorkspaceBackup,
} from '../engine/treeOps';
import { IconClose, IconCopy, IconDownload, IconFileHtml } from './Icons';

interface ExportModalProps {
  doc: MindMapDocument;
  allMaps: MindMapDocument[];
  layout: LayoutResult;
  theme: ThemeMode;
  onClose: () => void;
  onPrintOutline: () => void;
  onImportDocument: (doc: MindMapDocument) => void;
  onRestoreWorkspace: (maps: MindMapDocument[]) => void;
  onNotify: (msg: string) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  doc,
  allMaps,
  layout,
  theme,
  onClose,
  onPrintOutline,
  onImportDocument,
  onRestoreWorkspace,
  onNotify,
}) => {
  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [pngScale, setPngScale] = useState<2 | 3>(2);
  const [transparentBg, setTransparentBg] = useState(false);
  const [mdInput, setMdInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [exportingPng, setExportingPng] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCopyMarkdown = async () => {
    const md = exportToMarkdown(doc);
    try {
      await navigator.clipboard.writeText(md);
      onNotify('Copied Markdown to clipboard');
    } catch {
      onNotify('Markdown downloaded (clipboard unavailable)');
      exportMapAsMarkdown(doc);
    }
  };

  const handlePngDownload = async () => {
    setExportingPng(true);
    setError(null);
    try {
      await exportMapAsPng(doc, layout, theme, pngScale, transparentBg);
      onNotify(`Exported ${pngScale}x high-res PNG`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PNG export failed');
    } finally {
      setExportingPng(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (file.name.endsWith('.json')) {
        const parsed = JSON.parse(text);
        if (
          file.name.endsWith('.otg-backup.json') ||
          (parsed && typeof parsed === 'object' && Array.isArray(parsed.maps))
        ) {
          const restored = validateWorkspaceBackup(parsed);
          onRestoreWorkspace(restored);
          onNotify(`Restored ${restored.length} maps from backup`);
          onClose();
        } else {
          const imported = validateAndNormalizeDocument(parsed);
          onImportDocument(imported);
          onNotify(`Imported "${imported.title}"`);
          onClose();
        }
      } else if (
        file.name.toLowerCase().endsWith('.opml') ||
        file.name.toLowerCase().endsWith('.xml') ||
        text.includes('<opml')
      ) {
        const title = file.name.replace(/\.(opml|xml)$/i, '');
        const imported = importFromOpml(text, title || 'Imported OPML');
        onImportDocument(imported);
        onNotify(`Imported OPML "${imported.title}"`);
        onClose();
      } else {
        const title = file.name.replace(/\.(md|markdown|txt)$/i, '');
        const imported = importFromMarkdown(text, title || 'Imported Map');
        onImportDocument(imported);
        onNotify(`Generated map from "${file.name}"`);
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not parse uploaded file.'
      );
    }
  };

  const handleImportMarkdownText = () => {
    setError(null);
    if (!mdInput.trim()) {
      setError('Paste Markdown headings or bullet list first.');
      return;
    }
    const imported = importFromMarkdown(mdInput, 'Markdown Mindmap');
    onImportDocument(imported);
    onNotify(`Created "${imported.title}" from Markdown`);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export and Import"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg hud-panel rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Export & Import
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Export Modal"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--bg-input)]">
            <button
              type="button"
              onClick={() => setTab('export')}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === 'export'
                  ? 'bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Export Map
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === 'import'
                  ? 'bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Import & Restore
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 text-xs">
              {error}
            </div>
          )}

          {tab === 'export' ? (
            <>
              {/* Image Options */}
              <div className="p-3.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-panel)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    SVG & PNG Options
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPngScale(2)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium tabular-nums ${
                        pngScale === 2
                          ? 'bg-sky-500 text-white'
                          : 'bg-[var(--bg-panel-solid)] text-[var(--text-secondary)]'
                      }`}
                    >
                      2x Retina
                    </button>
                    <button
                      type="button"
                      onClick={() => setPngScale(3)}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium tabular-nums ${
                        pngScale === 3
                          ? 'bg-sky-500 text-white'
                          : 'bg-[var(--bg-panel-solid)] text-[var(--text-secondary)]'
                      }`}
                    >
                      3x Print
                    </button>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                    className="rounded accent-sky-500"
                  />
                  Transparent background (instead of current {theme} theme)
                </label>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      exportMapAsSvg(doc, layout, theme, transparentBg);
                      onNotify('Exported vector SVG');
                    }}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[var(--bg-panel-solid)] border border-[var(--border-panel)] hover:border-sky-400 text-[var(--text-primary)] transition-colors"
                  >
                    <IconDownload size={14} />
                    Vector SVG (.svg)
                  </button>
                  <button
                    type="button"
                    disabled={exportingPng}
                    onClick={handlePngDownload}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-sky-500 hover:bg-sky-400 text-white transition-colors disabled:opacity-60"
                  >
                    <IconDownload size={14} />
                    {exportingPng ? 'Rendering...' : `High-DPI PNG (${pngScale}x)`}
                  </button>
                </div>
              </div>

              {/* Document Formats */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    exportMapAsHtml(doc, theme);
                    onNotify('Exported standalone HTML report (.html)');
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-panel)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]"
                >
                  <IconFileHtml size={14} />
                  HTML Report (.html)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportMapAsJson(doc);
                    onNotify('Exported lossless .mind.json');
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-panel)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]"
                >
                  <IconDownload size={14} />
                  Native JSON (.mind.json)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportMapAsMarkdown(doc);
                    onNotify('Exported Markdown (.md)');
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-panel)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]"
                >
                  <IconDownload size={14} />
                  Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-panel)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]"
                >
                  <IconCopy size={14} />
                  Copy Markdown
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportMapAsOpml(doc);
                    onNotify('Exported OPML (.opml)');
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-panel)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]"
                >
                  <IconDownload size={14} />
                  OPML (.opml)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportTasksAsCsvFile(doc);
                    onNotify('Exported Tasks CSV (.csv)');
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-panel)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]"
                >
                  <IconDownload size={14} />
                  Tasks CSV (.csv)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setTimeout(() => window.print(), 120);
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-panel)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]"
                >
                  Print Canvas (PDF)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPrintOutline();
                  }}
                  className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-panel)] hover:bg-[var(--bg-panel-hover)] text-[var(--text-primary)]"
                >
                  Print Outline Document
                </button>
              </div>
              {/* Workspace Backup */}
              <div className="p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-panel)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Full Workspace Backup
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Save all {allMaps.length} offline maps as a single .otg-backup.json file
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    exportWorkspaceBackup(allMaps);
                    onNotify(`Backed up ${allMaps.length} maps`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--bg-panel-solid)] border border-[var(--border-panel)] hover:border-sky-400 text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
                >
                  <IconDownload size={13} />
                  Backup All
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.mind.json,.otg-backup.json,.opml,.xml,.md,.markdown,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 px-4 rounded-xl border border-dashed border-[var(--border-strong)] hover:border-sky-400 text-xs font-medium text-[var(--text-primary)] bg-[var(--bg-input)] transition-colors"
                >
                  Choose .mind.json, .otg-backup.json, .opml, or .md file
                </button>
              </div>

              <div>
                <label
                  htmlFor="paste-markdown-import"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Or paste Markdown outline to generate a Mind Map
                </label>
                <textarea
                  id="paste-markdown-import"
                  rows={6}
                  placeholder={`# Product Launch\n## Engineering\n- Core Engine\n- Offline Sync\n## Design\n- Dark Theme`}
                  value={mdInput}
                  onChange={(e) => setMdInput(e.target.value)}
                  className="w-full p-3 text-xs font-mono rounded-xl bg-[var(--bg-input)] border border-[var(--border-panel)] text-[var(--text-primary)] outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={handleImportMarkdownText}
                  className="mt-2.5 w-full py-2 rounded-lg text-xs font-medium bg-sky-500 hover:bg-sky-400 text-white transition-colors"
                >
                  Generate Mind Map from Markdown
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
