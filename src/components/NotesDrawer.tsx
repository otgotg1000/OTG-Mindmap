import React, { useMemo, useRef, useState } from 'react';
import { MindNode } from '../types/mindmap';
import { compressImageFileToDataUrl } from '../engine/imageUtils';
import {
  computeNotesStats,
  toggleMarkdownCheckboxAtLine,
} from '../engine/treeOps';
import {
  IconClose,
  IconImage,
  IconNote,
  IconTrash,
} from './Icons';

interface NotesDrawerProps {
  node: MindNode;
  onUpdateNode: (
    nodeId: string,
    patch: Partial<Omit<MindNode, 'id' | 'parentId' | 'childrenIds'>>
  ) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

function renderInlineTokens(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[var(--text-primary)]">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {raw.slice(1, -1)}
        </em>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1 py-0.5 rounded text-[11px] font-mono bg-[var(--bg-input)] border border-[var(--border-panel)]"
        >
          {raw.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + raw.length;
  }
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export const NotesDrawer: React.FC<NotesDrawerProps> = ({
  node,
  onUpdateNode,
  onNotify,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'split' | 'write' | 'preview'>('split');
  const [imgUploading, setImgUploading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  const notes = node.notes || '';
  const stats = useMemo(() => computeNotesStats(notes), [notes]);

  const insertSnippet = (prefix: string, suffix = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      const next = notes ? `${notes}\n${prefix}${placeholder}${suffix}` : `${prefix}${placeholder}${suffix}`;
      onUpdateNode(node.id, { notes: next });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = notes.slice(start, end) || placeholder;
    const next = `${notes.slice(0, start)}${prefix}${selected}${suffix}${notes.slice(end)}`;
    onUpdateNode(node.id, { notes: next });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(
        start + prefix.length,
        start + prefix.length + selected.length
      );
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImgUploading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      onUpdateNode(node.id, { image: compressed });
      onNotify('Attached compressed offline image');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load image');
    } finally {
      setImgUploading(false);
    }
  };

  const previewLines = useMemo(() => notes.replace(/\r\n/g, '\n').split('\n'), [notes]);

  const renderMarkdownPreview = () => {
    if (!notes.trim()) {
      return (
        <div className="py-12 text-center text-xs text-[var(--text-muted)]">
          No notes yet. Switch to Write or Split mode to add Markdown notes or `- [ ]` checklists.
        </div>
      );
    }

    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeLines: string[] = [];

    previewLines.forEach((rawLine, idx) => {
      const trimmed = rawLine.trim();
      if (trimmed.startsWith('```')) {
        if (!inCodeBlock) {
          inCodeBlock = true;
          codeLines = [];
        } else {
          inCodeBlock = false;
          elements.push(
            <pre
              key={`pre-${idx}`}
              className="p-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[11px] font-mono overflow-x-auto my-2"
            >
              {codeLines.join('\n')}
            </pre>
          );
        }
        return;
      }

      if (inCodeBlock) {
        codeLines.push(rawLine);
        return;
      }

      if (!trimmed) {
        elements.push(<div key={`sp-${idx}`} className="h-2" />);
        return;
      }

      const cbMatch = rawLine.match(/^(\s*)(?:[-*+]|\d+\.)?\s*\[([ xX])\]\s+(.*)$/);
      if (cbMatch) {
        const indentPx = Math.min(48, cbMatch[1].length * 8);
        const checked = cbMatch[2].toLowerCase() === 'x';
        elements.push(
          <label
            key={`cb-${idx}`}
            style={{ paddingLeft: `${indentPx}px` }}
            className="flex items-start gap-2 py-0.5 text-xs cursor-pointer select-none"
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() =>
                onUpdateNode(node.id, {
                  notes: toggleMarkdownCheckboxAtLine(notes, idx),
                })
              }
              className="mt-0.5 rounded accent-sky-500 cursor-pointer"
            />
            <span
              className={
                checked
                  ? 'line-through text-[var(--text-muted)]'
                  : 'text-[var(--text-primary)]'
              }
            >
              {renderInlineTokens(cbMatch[3])}
            </span>
          </label>
        );
        return;
      }

      if (trimmed.startsWith('### ')) {
        elements.push(
          <h4 key={`h3-${idx}`} className="text-xs font-bold text-[var(--text-primary)] pt-2">
            {renderInlineTokens(trimmed.slice(4))}
          </h4>
        );
        return;
      }
      if (trimmed.startsWith('## ')) {
        elements.push(
          <h3 key={`h2-${idx}`} className="text-sm font-bold text-[var(--text-primary)] pt-2">
            {renderInlineTokens(trimmed.slice(3))}
          </h3>
        );
        return;
      }
      if (trimmed.startsWith('# ')) {
        elements.push(
          <h2 key={`h1-${idx}`} className="text-base font-bold text-[var(--text-primary)] pt-2">
            {renderInlineTokens(trimmed.slice(2))}
          </h2>
        );
        return;
      }
      if (trimmed.startsWith('> ')) {
        elements.push(
          <blockquote
            key={`bq-${idx}`}
            className="pl-3 border-l-2 border-sky-400/70 text-xs italic text-[var(--text-secondary)] my-1"
          >
            {renderInlineTokens(trimmed.slice(2))}
          </blockquote>
        );
        return;
      }
      if (/^[-*+]\s+/.test(trimmed)) {
        elements.push(
          <div key={`li-${idx}`} className="flex items-start gap-1.5 text-xs text-[var(--text-secondary)] pl-1">
            <span aria-hidden="true">•</span>
            <span>{renderInlineTokens(trimmed.replace(/^[-*+]\s+/, ''))}</span>
          </div>
        );
        return;
      }

      elements.push(
        <p key={`p-${idx}`} className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {renderInlineTokens(rawLine)}
        </p>
      );
    });

    if (inCodeBlock && codeLines.length > 0) {
      elements.push(
        <pre
          key="pre-unclosed"
          className="p-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)] text-[11px] font-mono overflow-x-auto my-2"
        >
          {codeLines.join('\n')}
        </pre>
      );
    }

    return <div className="space-y-1">{elements}</div>;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rich Markdown Notes Editor"
      className="no-print fixed inset-0 z-50 flex items-end md:items-stretch justify-end bg-black/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl h-[82vh] md:h-full max-md:rounded-t-2xl hud-panel border-t md:border-t-0 md:border-l border-[var(--border-panel)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] shrink-0">
              <IconNote size={15} />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {node.emoji ? `${node.emoji} ` : ''}
                {node.text.replace(/\r?\n/g, ' ')}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {stats.words} words · {stats.chars} chars
                {stats.totalCheckboxes > 0
                  ? ` · ${stats.checkedCount}/${stats.totalCheckboxes} checklist done`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-0.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-panel)]">
              {(
                [
                  { id: 'write', label: 'Write' },
                  { id: 'split', label: 'Split' },
                  { id: 'preview', label: 'Preview' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                    viewMode === mode.id
                      ? 'bg-[var(--bg-panel-solid)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label="Close Notes Drawer"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              <IconClose size={15} />
            </button>
          </div>
        </div>

        {/* Formatting Toolbar + Image Attachment Bar */}
        <div className="px-5 py-2 border-b border-[var(--border-panel)] flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-input)]/50">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => insertSnippet('## ', '', 'Section Heading')}
              className="px-2 py-1 rounded text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              H2
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('**', '**', 'bold')}
              className="px-2 py-1 rounded text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              B
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('*', '*', 'italic')}
              className="px-2 py-1 rounded text-[11px] italic text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              I
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('`', '`', 'code')}
              className="px-2 py-1 rounded text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              Code
            </button>
            <button
              type="button"
              onClick={() => insertSnippet('- [ ] ', '', 'Action item')}
              className="px-2 py-1 rounded text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              [ ] Checklist
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              ref={imgInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={imgUploading}
              onClick={() => imgInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--bg-panel-solid)] border border-[var(--border-panel)] hover:border-sky-400 text-[var(--text-primary)]"
            >
              <IconImage size={13} />
              {imgUploading ? 'Compressing...' : node.image ? 'Replace Image' : 'Attach Image'}
            </button>
            {node.image && (
              <button
                type="button"
                aria-label="Remove node image"
                onClick={() => onUpdateNode(node.id, { image: undefined })}
                className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/15"
              >
                <IconTrash size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Attached Image Preview if present */}
        {node.image && (
          <div className="px-5 py-2.5 border-b border-[var(--border-panel)] flex items-center gap-3 bg-[var(--bg-input)]/30">
            <img
              src={node.image}
              alt="Node attachment"
              className="h-16 w-24 object-cover rounded-lg border border-[var(--border-panel)]"
            />
            <span className="text-[11px] text-[var(--text-muted)]">
              Compressed offline image attached to this node.
            </span>
          </div>
        )}

        {/* Editor / Split / Preview Body */}
        <div
          className={`flex-1 min-h-0 grid ${
            viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {(viewMode === 'write' || viewMode === 'split') && (
            <div className="flex flex-col min-h-0 border-b md:border-b-0 md:border-r border-[var(--border-panel)]">
              <textarea
                ref={textareaRef}
                aria-label="Markdown Notes Input"
                value={notes}
                placeholder={`# Topic Context\nWrite Markdown notes, **key points**, or interactive checklists:\n- [ ] First milestone\n- [x] Completed step`}
                onChange={(e) => onUpdateNode(node.id, { notes: e.target.value })}
                className="flex-1 w-full p-4 bg-transparent text-xs font-mono leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none resize-none otg-scroll"
              />
            </div>
          )}

          {(viewMode === 'preview' || viewMode === 'split') && (
            <div
              aria-label="Markdown Notes Preview"
              className="p-4 overflow-y-auto otg-scroll bg-[var(--bg-input)]/25"
            >
              {renderMarkdownPreview()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
