import {
  LayoutResult,
  LayoutSummaryBracket,
  MindMapDocument,
  MindNode,
  PositionedNode,
  ThemeMode,
} from '../types/mindmap';
import { getThemePreset, hexToRgba } from './colors';
import { encryptBackupPayload } from './crypto';
import { buildSmoothSketchPath, stripMathSyntax } from './mathRender';
import {
  exportTasksToCsv,
  exportToMarkdown,
  exportToMermaid,
  exportToOpml,
} from './treeOps';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'otg-mindmap'
  );
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportMapAsJson(doc: MindMapDocument): void {
  const json = JSON.stringify(doc, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.mind.json`);
}

export function exportMapAsMarkdown(doc: MindMapDocument): string {
  const md = exportToMarkdown(doc);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.md`);
  return md;
}

export function exportWorkspaceBackup(maps: MindMapDocument[]): void {
  const payload = {
    version: 1,
    exportedAt: Date.now(),
    maps,
  };
  const dateStamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `otg-mindmap-backup-${dateStamp}.otg-backup.json`);
}

export async function exportEncryptedWorkspace(
  maps: MindMapDocument[],
  password: string,
  titleHint = 'otg-mindmap'
): Promise<void> {
  const encrypted = await encryptBackupPayload(maps, password);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([encrypted], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, `${sanitizeFilename(titleHint)}-${dateStamp}.otg.enc`);
}

export function buildCurlyBracePath(
  sb: Pick<LayoutSummaryBracket, 'anchorX' | 'topY' | 'bottomY' | 'side'>
): string {
  const dir = sb.side === 'left' ? -1 : 1;
  const x0 = sb.anchorX;
  const tipX = sb.anchorX + dir * 13;
  const midX = sb.anchorX + dir * 6;
  const y0 = sb.topY;
  const y1 = sb.bottomY;
  const midY = (y0 + y1) / 2;
  const span = Math.max(12, y1 - y0);
  const c = Math.min(18, span * 0.22);

  return [
    `M ${x0} ${y0}`,
    `C ${midX} ${y0}, ${midX} ${y0 + c}, ${midX} ${midY - c}`,
    `C ${midX} ${midY}, ${tipX} ${midY}, ${tipX} ${midY}`,
    `C ${midX} ${midY}, ${midX} ${y1 - c}, ${midX} ${y1 - c}`,
    `C ${midX} ${y1}, ${midX} ${y1}, ${x0} ${y1}`,
  ].join(' ');
}

export function computeCrossLinkGeometry(
  from: PositionedNode,
  to: PositionedNode
): { pathD: string; midX: number; midY: number } {
  const dx = to.cx - from.cx;
  const dy = to.cy - from.cy;
  const dist = Math.hypot(dx, dy) || 1;
  let nx = -dy / dist;
  let ny = dx / dist;

  // Bias perpendicular curve away from origin (0,0) so cross-links arc around the root node
  const midLinearX = (from.cx + to.cx) / 2;
  const midLinearY = (from.cy + to.cy) / 2;
  const dotOrigin = midLinearX * nx + midLinearY * ny;
  if (dotOrigin < 0) {
    nx = -nx;
    ny = -ny;
  } else if (Math.abs(dotOrigin) < 1 && ny > 0) {
    // Prefer upward arc when symmetric across origin
    nx = -nx;
    ny = -ny;
  }

  const nearOrigin = Math.hypot(midLinearX, midLinearY) < 120;
  const curveOffset = Math.min(
    nearOrigin ? 145 : 105,
    Math.max(nearOrigin ? 95 : 40, dist * (nearOrigin ? 0.34 : 0.24))
  );
  const ctrlX = midLinearX + nx * curveOffset;
  const ctrlY = midLinearY + ny * curveOffset;

  // Quadratic Bézier midpoint at t = 0.5
  const midX = 0.25 * from.cx + 0.5 * ctrlX + 0.25 * to.cx;
  const midY = 0.25 * from.cy + 0.5 * ctrlY + 0.25 * to.cy;

  return {
    pathD: `M ${from.cx} ${from.cy} Q ${ctrlX} ${ctrlY} ${to.cx} ${to.cy}`,
    midX,
    midY,
  };
}

export function buildStandaloneSvg(
  doc: MindMapDocument,
  layout: LayoutResult,
  theme: ThemeMode,
  transparentBg = false
): { svg: string; width: number; height: number } {
  const pad = 48;
  let boundMinX = layout.bounds.minX;
  let boundMinY = layout.bounds.minY;
  let boundMaxX = layout.bounds.maxX;
  let boundMaxY = layout.bounds.maxY;
  for (const sk of doc.sketches || []) {
    for (const pt of sk.points) {
      if (pt.x < boundMinX) boundMinX = pt.x;
      if (pt.y < boundMinY) boundMinY = pt.y;
      if (pt.x > boundMaxX) boundMaxX = pt.x;
      if (pt.y > boundMaxY) boundMaxY = pt.y;
    }
  }
  const minX = boundMinX - pad;
  const minY = boundMinY - pad;
  const width = Math.max(320, Math.ceil(boundMaxX - boundMinX + pad * 2));
  const height = Math.max(240, Math.ceil(boundMaxY - boundMinY + pad * 2));

  const preset = getThemePreset(theme);
  const isDark = preset.isDark;
  const bg = preset.bg;
  const nodeBg = preset.nodeBg;
  const rootBg = preset.rootBg;
  const textPrimary = preset.textPrimary;
  const rootText = preset.rootText;
  const linkColor = preset.linkColor;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}">`
  );
  parts.push(`<defs>
    <marker id="otg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${linkColor}" />
    </marker>
    <style>
      .otg-text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
    </style>
  </defs>`);

  if (!transparentBg) {
    parts.push(`<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="${bg}" />`);
  }

  // Boundaries
  for (const b of layout.boundaries) {
    parts.push(
      `<rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="16" fill="${hexToRgba(
        b.color,
        isDark ? 0.09 : 0.08
      )}" stroke="${hexToRgba(b.color, 0.55)}" stroke-width="1.5" stroke-dasharray="6 4" />`
    );
    if (b.label?.trim()) {
      parts.push(
        `<text x="${b.x + 14}" y="${b.y + 18}" class="otg-text" font-size="11" font-weight="600" fill="${b.color}">${escapeXml(
          b.label.trim()
        )}</text>`
      );
    }
  }

  // Branches
  for (const br of layout.branches) {
    if (br.isTapered) {
      parts.push(`<path d="${br.pathD}" fill="${br.color}" opacity="0.92" />`);
    } else {
      const strokeW = br.depth === 1 ? 2.6 : 1.9;
      parts.push(
        `<path d="${br.pathD}" fill="none" stroke="${br.color}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round" />`
      );
    }
  }

  // Cross-links
  for (const cl of doc.crossLinks) {
    const from = layout.positionedNodes[cl.fromId];
    const to = layout.positionedNodes[cl.toId];
    if (!from || !to) continue;
    const geom = computeCrossLinkGeometry(from, to);
    const stroke = cl.color || linkColor;
    parts.push(
      `<path d="${geom.pathD}" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-dasharray="5 4" marker-end="url(#otg-arrow)" />`
    );
    if (cl.label?.trim()) {
      const labelText = cl.label.trim();
      const boxW = Math.max(74, labelText.length * 6.8 + 20);
      parts.push(
        `<rect x="${geom.midX - boxW / 2}" y="${geom.midY - 10}" width="${boxW}" height="20" rx="6" fill="${nodeBg}" stroke="${stroke}" stroke-width="1" />`
      );
      parts.push(
        `<text x="${geom.midX}" y="${geom.midY + 4}" text-anchor="middle" class="otg-text" font-size="11" font-weight="500" fill="${textPrimary}">${escapeXml(
          labelText
        )}</text>`
      );
    }
  }

  // Summary Brackets ({ grouping)
  for (const sb of layout.summaryBrackets || []) {
    const braceD = buildCurlyBracePath(sb);
    parts.push(
      `<path d="${braceD}" fill="none" stroke="${sb.color}" stroke-width="2" stroke-linecap="round" />`
    );
    const labelText = sb.label.trim() || 'Summary';
    const boxW = Math.max(66, labelText.length * 7 + 18);
    const boxX = sb.side === 'left' ? sb.labelX - boxW : sb.labelX;
    parts.push(
      `<rect x="${boxX}" y="${sb.labelY - 12}" width="${boxW}" height="24" rx="7" fill="${nodeBg}" stroke="${sb.color}" stroke-width="1.2" />`
    );
    parts.push(
      `<text x="${boxX + boxW / 2}" y="${sb.labelY + 4}" text-anchor="middle" class="otg-text" font-size="11" font-weight="600" fill="${textPrimary}">${escapeXml(
        labelText
      )}</text>`
    );
  }

  // Highlighter sketches behind nodes
  for (const sk of doc.sketches || []) {
    if (sk.tool !== 'highlighter') continue;
    const d = buildSmoothSketchPath(sk.points);
    if (!d) continue;
    parts.push(
      `<path d="${d}" fill="none" stroke="${escapeXml(sk.color)}" stroke-width="${sk.width}" stroke-opacity="${
        sk.opacity ?? 0.35
      }" stroke-linecap="round" stroke-linejoin="round" />`
    );
  }

  // Nodes
  for (const id of layout.orderedNodeIds) {
    const p = layout.positionedNodes[id];
    const isRoot = p.depth === 0;
    const shape = p.node.shape || (isRoot ? 'pill' : 'rect');
    const isOutline = p.node.variant === 'outline' && !isRoot;
    const fill = isRoot ? rootBg : isOutline ? hexToRgba(p.branchColor, 0.08) : nodeBg;
    const stroke = p.branchColor;

    if (shape === 'underline' && !isRoot) {
      parts.push(
        `<line x1="${p.x}" y1="${p.y + p.height}" x2="${p.x + p.width}" y2="${
          p.y + p.height
        }" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />`
      );
    } else if (shape === 'diamond') {
      const hw = p.width / 2;
      const hh = p.height / 2;
      const pts = `${p.cx},${p.y} ${p.x + p.width},${p.cy} ${p.cx},${
        p.y + p.height
      } ${p.x},${p.cy}`;
      parts.push(
        `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${
          isRoot ? 2.4 : 1.6
        }" />`
      );
      void hw;
      void hh;
    } else {
      const rx = shape === 'pill' ? Math.round(p.height / 2) : 10;
      parts.push(
        `<rect x="${p.x}" y="${p.y}" width="${p.width}" height="${
          p.height
        }" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${
          isRoot ? 2.4 : 1.6
        }" />`
      );
    }

    const fontScale =
      p.node.fontSize === 'lg' ? 1.16 : p.node.fontSize === 'sm' ? 0.88 : 1;
    const fontSize = Math.round((isRoot ? 15 : 13) * fontScale);
    const lineHeight = Math.round((isRoot ? 20 : 17) * fontScale);
    const charW = (isRoot ? 8.6 : 7.4) * fontScale;
    const maxCharsPerLine = Math.max(10, Math.floor((p.width - 28) / charW));
    const rawLines = stripMathSyntax(p.node.text || '')
      .replace(/\*\*|\*|`/g, '')
      .split('\n');
    const prefix = p.node.emoji ? `${p.node.emoji} ` : '';
    const wrappedLines: string[] = [];

    rawLines.forEach((rawLine, lineIdx) => {
      const fullLine = lineIdx === 0 ? `${prefix}${rawLine}` : rawLine;
      if (!fullLine) {
        wrappedLines.push('');
        return;
      }
      const words = fullLine.split(/(\s+)/);
      let cur = '';
      for (const part of words) {
        if (cur.length + part.length <= maxCharsPerLine) {
          cur += part;
        } else {
          if (cur.trim()) wrappedLines.push(cur.trim());
          if (part.trim().length > maxCharsPerLine) {
            let rem = part.trim();
            while (rem.length > maxCharsPerLine) {
              wrappedLines.push(rem.slice(0, maxCharsPerLine));
              rem = rem.slice(maxCharsPerLine);
            }
            cur = rem ? `${rem}` : '';
          } else {
            cur = part.trimStart();
          }
        }
      }
      if (cur.trim() || wrappedLines.length === 0) {
        wrappedLines.push(cur.trim());
      }
    });

    const hasImg = Boolean(p.node.image);
    const imgReserveH = hasImg ? 104 : 0;
    if (hasImg && p.node.image) {
      const imgW = Math.max(48, p.width - 20);
      const imgH = 92;
      const imgX = p.x + (p.width - imgW) / 2;
      const imgY = p.y + 8;
      parts.push(
        `<image href="${escapeXml(
          p.node.image
        )}" x="${imgX}" y="${imgY}" width="${imgW}" height="${imgH}" preserveAspectRatio="xMidYMid slice" />`
      );
    }

    const totalTextH = wrappedLines.length * lineHeight;
    const textCenterY = hasImg ? p.y + imgReserveH + (p.height - imgReserveH) / 2 : p.cy;
    const startTextY = textCenterY - totalTextH / 2 + fontSize * 0.85;

    wrappedLines.forEach((content, idx) => {
      parts.push(
        `<text x="${p.cx}" y="${
          startTextY + idx * lineHeight
        }" text-anchor="middle" class="otg-text" font-size="${fontSize}" font-weight="${
          isRoot ? 700 : p.depth === 1 ? 600 : 500
        }" fill="${isRoot ? rootText : textPrimary}">${escapeXml(content)}</text>`
      );
    });

    if (p.hiddenDescendantCount > 0) {
      const badgeX = p.side === 'left' ? p.x - 16 : p.x + p.width + 16;
      parts.push(
        `<circle cx="${badgeX}" cy="${p.cy}" r="11" fill="${p.branchColor}" />`
      );
      parts.push(
        `<text x="${badgeX}" y="${p.cy + 3.5}" text-anchor="middle" class="otg-text" font-size="10" font-weight="700" fill="#0E1015">+${p.hiddenDescendantCount}</text>`
      );
    }
  }

  // Pen ink sketches above nodes
  for (const sk of doc.sketches || []) {
    if (sk.tool !== 'pen') continue;
    const d = buildSmoothSketchPath(sk.points);
    if (!d) continue;
    parts.push(
      `<path d="${d}" fill="none" stroke="${escapeXml(sk.color)}" stroke-width="${sk.width}" stroke-opacity="${
        sk.opacity ?? 0.95
      }" stroke-linecap="round" stroke-linejoin="round" />`
    );
  }

  parts.push('</svg>');
  return { svg: parts.join('\n'), width, height };
}

export function exportMapAsSvg(
  doc: MindMapDocument,
  layout: LayoutResult,
  theme: ThemeMode,
  transparentBg = false
): void {
  const { svg } = buildStandaloneSvg(doc, layout, theme, transparentBg);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.svg`);
}

export async function exportMapAsPng(
  doc: MindMapDocument,
  layout: LayoutResult,
  theme: ThemeMode,
  scale: 2 | 3 = 2,
  transparentBg = false
): Promise<void> {
  const { svg, width, height } = buildStandaloneSvg(
    doc,
    layout,
    theme,
    transparentBg
  );
  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize SVG'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.min(8192, Math.round(width * scale));
    canvas.height = Math.min(8192, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    ctx.scale(canvas.width / width, canvas.height / height);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))),
        'image/png'
      );
    });
    triggerDownload(pngBlob, `${sanitizeFilename(doc.title)}-${scale}x.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatSafeNotesHtml(notes: string): string {
  const lines = notes.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const cb = trimmed.match(/^(?:[-*+]|\d+\.)?\s*\[([ xX])\]\s+(.+)$/);
    if (cb) {
      const checked = cb[1].toLowerCase() === 'x';
      out.push(
        `<div class="note-check"><span class="cb ${
          checked ? 'checked' : ''
        }">${checked ? '✓' : ''}</span><span>${escapeHtml(cb[2])}</span></div>`
      );
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      out.push(`<div class="note-li">• ${escapeHtml(trimmed.slice(2))}</div>`);
    } else {
      out.push(`<p>${escapeHtml(trimmed)}</p>`);
    }
  }
  return out.join('');
}

export function buildStandaloneHtml(
  doc: MindMapDocument,
  theme: ThemeMode
): string {
  const preset = getThemePreset(theme);
  const root = doc.nodes[doc.rootId];
  const nodeCount = Object.keys(doc.nodes).length;
  const dateStr = new Date(doc.updatedAt).toLocaleString();

  const renderNodeSection = (node: MindNode, depth: number): string => {
    const title = escapeHtml(node.text.replace(/\r?\n/g, ' ').trim());
    const badges: string[] = [];
    if (node.priority) {
      badges.push(`<span class="badge p${node.priority}">P${node.priority}</span>`);
    }
    if (node.progress) {
      const label = node.progress === 'done' ? 'Done' : node.progress === 'todo' ? 'To Do' : `${node.progress}%`;
      badges.push(`<span class="badge prog">${escapeHtml(label)}</span>`);
    }
    if (node.dueDate) {
      badges.push(`<span class="badge">Due ${escapeHtml(node.dueDate)}</span>`);
    }
    if (node.tags && node.tags.length > 0) {
      for (const t of node.tags) {
        badges.push(`<span class="tag">#${escapeHtml(t)}</span>`);
      }
    }

    const safeHref =
      node.hyperlink && /^https?:\/\//i.test(node.hyperlink.trim())
        ? `<a class="ext-link" href="${escapeHtml(node.hyperlink.trim())}" target="_blank" rel="noopener noreferrer">${escapeHtml(node.hyperlink.trim())}</a>`
        : '';

    const imgHtml = node.image
      ? `<div class="node-img-wrap"><img src="${escapeHtml(node.image)}" alt="${title}" /></div>`
      : '';

    const notesHtml = node.notes?.trim()
      ? `<div class="notes-box">${formatSafeNotesHtml(node.notes)}</div>`
      : '';

    const childrenHtml = node.childrenIds
      .map((cid) => doc.nodes[cid])
      .filter((c): c is MindNode => Boolean(c))
      .map((c) => renderNodeSection(c, depth + 1))
      .join('\n');

    if (depth === 0) {
      return `
        <section class="root-section">
          ${imgHtml}
          ${notesHtml}
          ${safeHref}
          <div class="branches">${childrenHtml}</div>
        </section>`;
    }

    const headingTag = depth === 1 ? 'h2' : depth === 2 ? 'h3' : 'h4';
    return `
      <article class="node-item depth-${Math.min(depth, 4)}">
        <div class="node-head">
          <${headingTag}>${node.emoji ? `${escapeHtml(node.emoji)} ` : ''}${title}</${headingTag}>
          ${badges.length > 0 ? `<div class="badges">${badges.join('')}</div>` : ''}
        </div>
        ${safeHref}
        ${imgHtml}
        ${notesHtml}
        ${childrenHtml ? `<div class="children">${childrenHtml}</div>` : ''}
      </article>`;
  };

  const bodyContent = root ? renderNodeSection(root, 0) : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(doc.title)} — OTG Mindmap Report</title>
  <style>
    :root {
      --bg: ${preset.isDark ? '#0f172a' : '#f8fafc'};
      --card: ${preset.isDark ? '#1e293b' : '#ffffff'};
      --text: ${preset.isDark ? '#f1f5f9' : '#0f172a'};
      --muted: ${preset.isDark ? '#94a3b8' : '#475569'};
      --border: ${preset.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)'};
      --accent: ${preset.accent};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 36px 20px 64px;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      line-height: 1.6;
    }
    .container {
      max-width: 860px;
      margin: 0 auto;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 36px 40px;
    }
    header {
      border-bottom: 1px solid var(--border);
      padding-bottom: 18px;
      margin-bottom: 24px;
    }
    header h1 {
      margin: 0 0 6px;
      font-size: 28px;
      line-height: 1.25;
    }
    .meta {
      font-size: 13px;
      color: var(--muted);
    }
    .node-item {
      margin-top: 14px;
    }
    .depth-1 {
      padding: 16px 18px;
      border-radius: 12px;
      border: 1px solid var(--border);
      border-left: 4px solid var(--accent);
      margin-top: 20px;
    }
    .children {
      margin-left: 18px;
      padding-left: 14px;
      border-left: 1px dashed var(--border);
    }
    .node-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    h2, h3, h4 {
      margin: 0;
      font-weight: 600;
    }
    h2 { font-size: 18px; }
    h3 { font-size: 15px; }
    h4 { font-size: 14px; }
    .badges { display: inline-flex; flex-wrap: wrap; gap: 6px; }
    .badge, .tag {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 6px;
      background: ${preset.isDark ? 'rgba(56,189,248,0.16)' : '#e0f2fe'};
      color: ${preset.isDark ? '#38bdf8' : '#0369a1'};
    }
    .p1 { background: rgba(244,63,94,0.16); color: #f43f5e; }
    .p2 { background: rgba(245,158,11,0.16); color: #d97706; }
    .notes-box {
      margin-top: 8px;
      padding: 10px 14px;
      border-radius: 10px;
      background: ${preset.isDark ? 'rgba(15,23,42,0.55)' : '#f8fafc'};
      border: 1px solid var(--border);
      font-size: 13.5px;
      color: var(--muted);
    }
    .notes-box p { margin: 4px 0; }
    .note-check { display: flex; align-items: center; gap: 8px; margin: 4px 0; }
    .cb {
      width: 15px; height: 15px;
      border-radius: 4px;
      border: 1.5px solid var(--muted);
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 10px; font-weight: 700;
    }
    .cb.checked { background: #10b981; border-color: #10b981; color: #fff; }
    .node-img-wrap { margin-top: 10px; }
    .node-img-wrap img {
      max-width: 320px;
      max-height: 220px;
      border-radius: 10px;
      border: 1px solid var(--border);
      display: block;
    }
    .ext-link {
      display: inline-block;
      margin-top: 4px;
      font-size: 12px;
      color: var(--accent);
      word-break: break-all;
    }
    @media print {
      body { background: #fff; color: #0f172a; padding: 0; }
      .container { border: none; padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <main class="container">
    <header>
      <h1>${escapeHtml(doc.title)}</h1>
      <div class="meta">${nodeCount} topics · Updated ${escapeHtml(dateStr)}</div>
    </header>
    ${bodyContent}
  </main>
</body>
</html>`;
}

export function exportMapAsHtml(
  doc: MindMapDocument,
  theme: ThemeMode
): void {
  const html = buildStandaloneHtml(doc, theme);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.html`);
}

export function exportMapAsOpml(doc: MindMapDocument): string {
  const opml = exportToOpml(doc);
  const blob = new Blob([opml], { type: 'text/x-opml;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.opml`);
  return opml;
}

export function exportTasksAsCsvFile(doc: MindMapDocument): string {
  const csv = exportTasksToCsv(doc);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}-tasks.csv`);
  return csv;
}

export function exportMapAsMermaid(doc: MindMapDocument): string {
  const mmd = exportToMermaid(doc);
  const blob = new Blob([mmd], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}.mmd`);
  return mmd;
}

/**
 * Generates a self-contained offline interactive HTML presentation deck.
 * Supports ArrowLeft/ArrowRight/Space keyboard and button navigation across branches.
 */
export function buildPresentationDeckHtml(
  doc: MindMapDocument,
  theme: ThemeMode
): string {
  const preset = getThemePreset(theme);
  const root = doc.nodes[doc.rootId];
  const slides: {
    id: string;
    title: string;
    breadcrumbs: string[];
    bullets: string[];
    notes?: string;
    depth: number;
  }[] = [];

  if (root) {
    const collectSlides = (node: MindNode, trail: string[], depth: number) => {
      const title = node.text.replace(/\r?\n/g, ' ').trim() || 'Untitled';
      const children = node.childrenIds
        .map((cid) => doc.nodes[cid])
        .filter((c): c is MindNode => Boolean(c));
      if (depth === 0 || children.length > 0 || node.notes?.trim()) {
        slides.push({
          id: node.id,
          title: `${node.emoji ? `${node.emoji} ` : ''}${title}`,
          breadcrumbs: trail,
          bullets: children.map(
            (c) =>
              `${c.emoji ? `${c.emoji} ` : ''}${c.text
                .replace(/\r?\n/g, ' ')
                .trim()}`
          ),
          notes: node.notes?.trim() || undefined,
          depth,
        });
      }
      for (const child of children) {
        collectSlides(child, [...trail, title], depth + 1);
      }
    };
    collectSlides(root, [], 0);
  }

  const slideMarkup = slides
    .map((sl, idx) => {
      const crumbs =
        sl.breadcrumbs.length > 0
          ? `<div class="crumbs">${sl.breadcrumbs
              .map((c) => escapeHtml(c))
              .join(' &rsaquo; ')}</div>`
          : `<div class="crumbs">Overview</div>`;
      const bulletsHtml =
        sl.bullets.length > 0
          ? `<ul class="bullets">${sl.bullets
              .map((b) => `<li>${escapeHtml(b)}</li>`)
              .join('')}</ul>`
          : '';
      const notesHtml = sl.notes
        ? `<div class="notes">${formatSafeNotesHtml(sl.notes)}</div>`
        : '';
      return `<section class="slide${
        idx === 0 ? ' active' : ''
      }" data-idx="${idx}">
        <div class="slide-inner">
          ${crumbs}
          <h1>${escapeHtml(sl.title)}</h1>
          ${bulletsHtml}
          ${notesHtml}
        </div>
      </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(doc.title)} — Slide Deck</title>
  <style>
    :root {
      --bg: ${preset.isDark ? '#0b1120' : '#f8fafc'};
      --card: ${preset.isDark ? '#1e293b' : '#ffffff'};
      --text: ${preset.isDark ? '#f8fafc' : '#0f172a'};
      --muted: ${preset.isDark ? '#94a3b8' : '#475569'};
      --border: ${preset.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)'};
      --accent: ${preset.accent};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      display: flex;
      flex-direction: column;
    }
    main {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 32px 24px 88px;
    }
    .slide {
      display: none;
      width: 100%;
      max-width: 900px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 44px 48px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.22);
    }
    .slide.active { display: block; }
    .crumbs {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-weight: 700;
      color: var(--accent);
      margin-bottom: 12px;
    }
    h1 {
      margin: 0 0 20px;
      font-size: clamp(26px, 4vw, 40px);
      line-height: 1.18;
    }
    .bullets {
      margin: 0;
      padding-left: 22px;
      display: grid;
      gap: 10px;
      font-size: 18px;
      line-height: 1.5;
    }
    .notes {
      margin-top: 22px;
      padding: 14px 18px;
      border-radius: 12px;
      background: ${preset.isDark ? 'rgba(15,23,42,0.5)' : '#f8fafc'};
      border: 1px solid var(--border);
      color: var(--muted);
      font-size: 14px;
    }
    .nav {
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 12px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 6px 14px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.2);
    }
    .nav button {
      border: none;
      background: transparent;
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 999px;
      cursor: pointer;
    }
    .nav button:hover { background: var(--border); }
    .counter { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
  </style>
</head>
<body>
  <main>
    ${slideMarkup}
  </main>
  <nav class="nav" aria-label="Slide controls">
    <button type="button" id="prevBtn">&larr; Prev</button>
    <span class="counter" id="counter">1 / ${Math.max(1, slides.length)}</span>
    <button type="button" id="nextBtn">Next &rarr;</button>
  </nav>
  <script>
    (function () {
      var slides = Array.prototype.slice.call(document.querySelectorAll('.slide'));
      var counter = document.getElementById('counter');
      var idx = 0;
      function show(next) {
        if (!slides.length) return;
        idx = (next + slides.length) % slides.length;
        slides.forEach(function (el, i) { el.classList.toggle('active', i === idx); });
        if (counter) counter.textContent = (idx + 1) + ' / ' + slides.length;
      }
      document.getElementById('prevBtn').addEventListener('click', function () { show(idx - 1); });
      document.getElementById('nextBtn').addEventListener('click', function () { show(idx + 1); });
      window.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); show(idx + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); show(idx - 1); }
      });
    })();
  </script>
</body>
</html>`;
}

export function exportMapAsDeckHtml(
  doc: MindMapDocument,
  theme: ThemeMode
): void {
  const html = buildPresentationDeckHtml(doc, theme);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFilename(doc.title)}-deck.html`);
}


