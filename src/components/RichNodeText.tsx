import React from 'react';
import {
  MathToken,
  parseMathTokens,
  parseTextWithMath,
} from '../engine/mathRender';

function renderMathTokens(
  tokens: MathToken[],
  keyPrefix: string
): React.ReactNode {
  return tokens.map((tok, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (tok.kind === 'symbol' || tok.kind === 'text') {
      return <React.Fragment key={key}>{tok.value}</React.Fragment>;
    }
    if (tok.kind === 'sup') {
      return (
        <span key={key} className="inline-flex items-baseline">
          {tok.base ? renderMathTokens([tok.base], `${key}-b`) : null}
          <sup className="text-[0.74em] leading-none ml-[1px] -top-[0.35em] relative">
            {renderMathTokens(tok.script, `${key}-s`)}
          </sup>
        </span>
      );
    }
    if (tok.kind === 'sub') {
      return (
        <span key={key} className="inline-flex items-baseline">
          {tok.base ? renderMathTokens([tok.base], `${key}-b`) : null}
          <sub className="text-[0.74em] leading-none ml-[1px] -bottom-[0.2em] relative">
            {renderMathTokens(tok.script, `${key}-s`)}
          </sub>
        </span>
      );
    }
    if (tok.kind === 'frac') {
      return (
        <span
          key={key}
          className="inline-flex flex-col items-center justify-center align-middle mx-[2px] text-[0.78em] leading-[1.08]"
        >
          <span className="px-1 border-b border-current">
            {renderMathTokens(tok.num, `${key}-n`)}
          </span>
          <span className="px-1">{renderMathTokens(tok.den, `${key}-d`)}</span>
        </span>
      );
    }
    // sqrt
    return (
      <span key={key} className="inline-flex items-baseline mx-[1px]">
        <span aria-hidden="true">√</span>
        <span className="border-t border-current px-[2px] leading-[1.1]">
          {renderMathTokens(tok.inner, `${key}-r`)}
        </span>
      </span>
    );
  });
}

/**
 * Safely renders multi-line node text with lightweight inline Markdown & offline LaTeX math:
 * $...$, **bold**, *italic*, `code`, checklists, and clickable https:// URLs.
 */
export const RichNodeText: React.FC<{
  text: string;
  isRoot?: boolean;
  readOnly?: boolean;
  onToggleChecklistLine?: (lineIndex: number) => void;
}> = ({ text, isRoot, readOnly = false, onToggleChecklistLine }) => {
  const lines = (text || ' ').split('\n');

  const renderMarkdownSegment = (chunk: string, segPrefix: string) => {
    const tokens = chunk.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|https?:\/\/[^\s]+)/g);
    return tokens.map((tok, i) => {
      if (!tok) return null;
      const key = `${segPrefix}-${i}`;
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
        return (
          <strong key={key} className="font-bold">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
        return (
          <em key={key} className="italic opacity-90">
            {tok.slice(1, -1)}
          </em>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
        return (
          <code
            key={key}
            className={`font-mono text-[0.86em] px-1 py-0.5 rounded break-words [overflow-wrap:anywhere] ${
              isRoot
                ? 'bg-white/15 text-sky-200'
                : 'bg-slate-500/15 text-sky-600 dark:text-sky-300'
            }`}
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      if (/^https?:\/\/[^\s]+$/.test(tok)) {
        return (
          <a
            key={key}
            href={tok}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            className="underline decoration-sky-400/70 hover:text-sky-400 break-words [overflow-wrap:anywhere]"
          >
            {tok.replace(/^https?:\/\//, '').slice(0, 28)}
            {tok.replace(/^https?:\/\//, '').length > 28 ? '…' : ''}
          </a>
        );
      }
      return <React.Fragment key={key}>{tok}</React.Fragment>;
    });
  };

  const renderInline = (line: string, lineIdx: number) => {
    const segments = parseTextWithMath(line);
    return segments.map((seg, sIdx) => {
      const segKey = `${lineIdx}-s${sIdx}`;
      if (seg.type === 'math') {
        const tokens = parseMathTokens(seg.content);
        return (
          <span
            key={segKey}
            data-math-inline="true"
            className={`inline-flex items-baseline font-serif italic px-1 py-[1px] mx-[1px] rounded ${
              isRoot ? 'bg-white/12 text-amber-100' : 'bg-sky-500/10'
            }`}
          >
            {renderMathTokens(tokens, segKey)}
          </span>
        );
      }
      return (
        <React.Fragment key={segKey}>
          {renderMarkdownSegment(seg.content, segKey)}
        </React.Fragment>
      );
    });
  };

  return (
    <span className="block max-w-full leading-[1.35] break-words [overflow-wrap:anywhere]">
      {lines.map((line, idx) => {
        const cbMatch = line.match(/^\s*(?:-\s*)?\[([ xX])\]\s+(.*)$/);
        if (cbMatch) {
          const checked = cbMatch[1].toLowerCase() === 'x';
          const content = cbMatch[2];
          return (
            <span
              key={idx}
              className="flex items-start gap-1.5 text-left my-[1px]"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-label={`Toggle checklist item: ${content}`}
                disabled={readOnly || !onToggleChecklistLine}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!readOnly && onToggleChecklistLine) {
                    onToggleChecklistLine(idx);
                  }
                }}
                className={`mt-[2px] w-3.5 h-3.5 rounded-[4px] border shrink-0 flex items-center justify-center transition-colors ${
                  checked
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : isRoot
                    ? 'border-white/50 bg-white/10 hover:border-white'
                    : 'border-slate-400/70 bg-transparent hover:border-sky-400'
                } disabled:cursor-default`}
              >
                {checked && (
                  <svg
                    width="9"
                    height="9"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M2.5 6.2 5 8.7 9.5 3.5" />
                  </svg>
                )}
              </button>
              <span
                className={`flex-1 min-w-0 ${
                  checked ? 'line-through opacity-65' : ''
                }`}
              >
                {content ? renderInline(content, idx) : '\u00A0'}
              </span>
            </span>
          );
        }

        return (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {line ? renderInline(line, idx) : '\u00A0'}
          </React.Fragment>
        );
      })}
    </span>
  );
};
