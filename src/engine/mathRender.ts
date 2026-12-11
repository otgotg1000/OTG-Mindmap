import { SketchPoint } from '../types/mindmap';

export interface MathSegment {
  type: 'text' | 'math';
  content: string;
}

export type MathToken =
  | { kind: 'symbol'; value: string }
  | { kind: 'text'; value: string }
  | { kind: 'sup'; base: MathToken | null; script: MathToken[] }
  | { kind: 'sub'; base: MathToken | null; script: MathToken[] }
  | { kind: 'frac'; num: MathToken[]; den: MathToken[] }
  | { kind: 'sqrt'; inner: MathToken[] };

const LATEX_SYMBOLS: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Sigma: 'Σ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  mp: '∓',
  neq: '≠',
  ne: '≠',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  approx: '≈',
  equiv: '≡',
  propto: '∝',
  infty: '∞',
  rightarrow: '→',
  to: '→',
  leftarrow: '←',
  leftrightarrow: '↔',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  Leftrightarrow: '⇔',
  sum: '∑',
  prod: '∏',
  int: '∫',
  partial: '∂',
  nabla: '∇',
  forall: '∀',
  exists: '∃',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  emptyset: '∅',
  therefore: '∴',
  because: '∵',
  degree: '°',
  deg: '°',
  angle: '∠',
  perp: '⊥',
  parallel: '∥',
  cdotp: '·',
  dots: '…',
  ldots: '…',
};

/**
 * Splits a single line of text into plain text and inline `$...$` LaTeX math segments.
 * Escaped `\$` or unmatched single `$` remain plain text.
 */
export function parseTextWithMath(line: string): MathSegment[] {
  if (!line || !line.includes('$')) {
    return line ? [{ type: 'text', content: line }] : [];
  }

  const segments: MathSegment[] = [];
  let i = 0;
  let textBuf = '';

  while (i < line.length) {
    if (line[i] === '\\' && line[i + 1] === '$') {
      textBuf += '$';
      i += 2;
      continue;
    }
    if (line[i] === '$') {
      // Skip $$ display delimiter by treating it cleanly as inline math too
      const isDouble = line[i + 1] === '$';
      const openLen = isDouble ? 2 : 1;
      const closeIdx = line.indexOf(isDouble ? '$$' : '$', i + openLen);
      if (closeIdx > i + openLen) {
        const expr = line.slice(i + openLen, closeIdx).trim();
        if (expr.length > 0 && !expr.includes('\n')) {
          if (textBuf) {
            segments.push({ type: 'text', content: textBuf });
            textBuf = '';
          }
          segments.push({ type: 'math', content: expr });
          i = closeIdx + openLen;
          continue;
        }
      }
    }
    textBuf += line[i];
    i++;
  }

  if (textBuf) {
    segments.push({ type: 'text', content: textBuf });
  }
  return segments;
}

function readBracedGroup(src: string, start: number): { content: string; nextIndex: number } {
  let idx = start;
  while (idx < src.length && src[idx] === ' ') idx++;
  if (idx >= src.length) return { content: '', nextIndex: idx };

  if (src[idx] === '{') {
    let depth = 1;
    let out = '';
    idx++;
    while (idx < src.length && depth > 0) {
      if (src[idx] === '{') depth++;
      else if (src[idx] === '}') {
        depth--;
        if (depth === 0) {
          idx++;
          break;
        }
      }
      out += src[idx];
      idx++;
    }
    return { content: out, nextIndex: idx };
  }

  // Single command like \alpha
  if (src[idx] === '\\') {
    const match = src.slice(idx + 1).match(/^[A-Za-z]+/);
    if (match) {
      return {
        content: `\\${match[0]}`,
        nextIndex: idx + 1 + match[0].length,
      };
    }
  }

  // Single character
  return { content: src[idx], nextIndex: idx + 1 };
}

/**
 * Pure TypeScript LaTeX math expression AST parser for offline inline rendering.
 * Supports: \frac{a}{b}, \sqrt{x}, ^{sup}, _{sub}, Greek letters & operators.
 */
export function parseMathTokens(expr: string): MathToken[] {
  const tokens: MathToken[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (ch === '{') {
      const grp = readBracedGroup(expr, i);
      tokens.push(...parseMathTokens(grp.content));
      i = grp.nextIndex;
      continue;
    }

    if (ch === '^' || ch === '_') {
      const grp = readBracedGroup(expr, i + 1);
      const script = parseMathTokens(grp.content);
      const prev = tokens.length > 0 ? tokens.pop()! : null;
      tokens.push({
        kind: ch === '^' ? 'sup' : 'sub',
        base: prev,
        script,
      });
      i = grp.nextIndex;
      continue;
    }

    if (ch === '\\') {
      const cmdMatch = expr.slice(i + 1).match(/^[A-Za-z]+/);
      if (cmdMatch) {
        const cmd = cmdMatch[0];
        i += 1 + cmd.length;
        if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
          const numGrp = readBracedGroup(expr, i);
          const denGrp = readBracedGroup(expr, numGrp.nextIndex);
          tokens.push({
            kind: 'frac',
            num: parseMathTokens(numGrp.content),
            den: parseMathTokens(denGrp.content),
          });
          i = denGrp.nextIndex;
          continue;
        }
        if (cmd === 'sqrt') {
          const innerGrp = readBracedGroup(expr, i);
          tokens.push({
            kind: 'sqrt',
            inner: parseMathTokens(innerGrp.content),
          });
          i = innerGrp.nextIndex;
          continue;
        }
        if (LATEX_SYMBOLS[cmd]) {
          tokens.push({ kind: 'symbol', value: LATEX_SYMBOLS[cmd] });
          continue;
        }
        tokens.push({ kind: 'text', value: cmd });
        continue;
      }
      // Escaped char like \{ or \%
      if (i + 1 < expr.length) {
        tokens.push({ kind: 'text', value: expr[i + 1] });
        i += 2;
        continue;
      }
    }

    if (ch === '-' && expr[i + 1] !== '>') {
      tokens.push({ kind: 'symbol', value: '−' });
      i++;
      continue;
    }

    if (ch === '*') {
      tokens.push({ kind: 'symbol', value: '·' });
      i++;
      continue;
    }

    tokens.push({ kind: 'text', value: ch });
    i++;
  }

  return tokens;
}

/**
 * Strips $...$ wrappers and LaTeX command noise for accurate text width estimation.
 */
export function stripMathSyntax(text: string): string {
  return text.replace(/\$([^$]+)\$/g, (_, inner: string) =>
    inner
      .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2')
      .replace(/\\sqrt\{([^}]*)\}/g, '√$1')
      .replace(/\\[A-Za-z]+/g, 'x')
      .replace(/[{}^_]/g, '')
  );
}

/**
 * Converts sampled pointer coordinates into a smooth quadratic SVG path string.
 */
export function buildSmoothSketchPath(points: SketchPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.1} ${p.y + 0.1}`;
  }
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = Number(((points[i].x + points[i + 1].x) / 2).toFixed(1));
    const midY = Number(((points[i].y + points[i + 1].y) / 2).toFixed(1));
    d += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}
