import React from 'react';

/**
 * Safely renders multi-line node text with lightweight inline Markdown:
 * **bold**, *italic*, `code`, and clickable https:// URLs.
 */
export const RichNodeText: React.FC<{
  text: string;
  isRoot?: boolean;
}> = ({ text, isRoot }) => {
  const lines = (text || ' ').split('\n');

  const renderInline = (line: string, lineIdx: number) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|https?:\/\/[^\s]+)/g);
    return tokens.map((tok, i) => {
      if (!tok) return null;
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
        return (
          <strong key={`${lineIdx}-${i}`} className="font-bold">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
        return (
          <em key={`${lineIdx}-${i}`} className="italic opacity-90">
            {tok.slice(1, -1)}
          </em>
        );
      }
      if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
        return (
          <code
            key={`${lineIdx}-${i}`}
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
            key={`${lineIdx}-${i}`}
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
      return <React.Fragment key={`${lineIdx}-${i}`}>{tok}</React.Fragment>;
    });
  };

  return (
    <span className="block max-w-full leading-[1.35] break-words [overflow-wrap:anywhere]">
      {lines.map((line, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && <br />}
          {line ? renderInline(line, idx) : '\u00A0'}
        </React.Fragment>
      ))}
    </span>
  );
};
