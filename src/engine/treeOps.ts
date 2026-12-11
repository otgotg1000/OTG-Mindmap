import {
  CrossLink,
  CustomTemplate,
  InboxItem,
  LayoutMode,
  LineStyle,
  MapFilterState,
  MindMapDocument,
  MindNode,
  ProgressState,
  SearchMatch,
  SketchStroke,
  StickyNote,
  SummaryBracket,
} from '../types/mindmap';
import { pickBranchColor } from './colors';

export function generateId(prefix = 'n'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36).slice(-4);
  return `${prefix}_${time}${rand}`;
}

export function createEmptyDocument(title = 'Untitled Mindmap'): MindMapDocument {
  const now = Date.now();
  const rootId = generateId('root');
  return {
    id: generateId('map'),
    title,
    createdAt: now,
    updatedAt: now,
    layoutMode: 'mindmap',
    lineStyle: 'tapered',
    rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        parentId: null,
        childrenIds: [],
        text: title,
        shape: 'pill',
      },
    },
    crossLinks: [],
  };
}

export function isDescendant(
  nodes: Record<string, MindNode>,
  ancestorId: string,
  candidateId: string
): boolean {
  if (ancestorId === candidateId) return true;
  let curr: MindNode | undefined = nodes[candidateId];
  const visited = new Set<string>();
  while (curr && curr.parentId) {
    if (visited.has(curr.id)) break;
    visited.add(curr.id);
    if (curr.parentId === ancestorId) return true;
    curr = nodes[curr.parentId];
  }
  return false;
}

export function collectSubtreeIds(
  nodes: Record<string, MindNode>,
  nodeId: string
): string[] {
  const result: string[] = [];
  const stack = [nodeId];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const node = nodes[id];
    if (!node) continue;
    result.push(id);
    for (let i = node.childrenIds.length - 1; i >= 0; i--) {
      stack.push(node.childrenIds[i]);
    }
  }
  return result;
}

export function countDescendants(
  nodes: Record<string, MindNode>,
  nodeId: string
): number {
  const ids = collectSubtreeIds(nodes, nodeId);
  return Math.max(0, ids.length - 1);
}

export function addChildNode(
  doc: MindMapDocument,
  parentId: string,
  text = 'New Idea'
): { doc: MindMapDocument; newNodeId: string } {
  const parent = doc.nodes[parentId];
  if (!parent) return { doc, newNodeId: parentId };

  const newNodeId = generateId('node');
  const isRootParent = parentId === doc.rootId;

  // Inherit or assign side for balanced mindmap when adding directly to root
  let side: 'left' | 'right' | undefined;
  if (isRootParent && doc.layoutMode === 'mindmap') {
    let rightCount = 0;
    let leftCount = 0;
    parent.childrenIds.forEach((cid, idx) => {
      const c = doc.nodes[cid];
      const s = c?.side ?? (idx % 2 === 0 ? 'right' : 'left');
      if (s === 'right') rightCount++;
      else leftCount++;
    });
    side = rightCount <= leftCount ? 'right' : 'left';
  }

  const newNode: MindNode = {
    id: newNodeId,
    parentId,
    childrenIds: [],
    text,
    shape: isRootParent ? 'rect' : 'rect',
    side,
  };

  const nextNodes: Record<string, MindNode> = {
    ...doc.nodes,
    [newNodeId]: newNode,
    [parentId]: {
      ...parent,
      collapsed: false,
      childrenIds: [...parent.childrenIds, newNodeId],
    },
  };

  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      nodes: nextNodes,
    },
    newNodeId,
  };
}

export function addSiblingNode(
  doc: MindMapDocument,
  nodeId: string,
  text = 'New Topic'
): { doc: MindMapDocument; newNodeId: string } {
  const node = doc.nodes[nodeId];
  if (!node) return { doc, newNodeId: nodeId };
  if (!node.parentId) {
    return addChildNode(doc, nodeId, text);
  }
  const parent = doc.nodes[node.parentId];
  if (!parent) return { doc, newNodeId: nodeId };

  const newNodeId = generateId('node');
  const index = parent.childrenIds.indexOf(nodeId);
  const nextChildren = [...parent.childrenIds];
  nextChildren.splice(index + 1, 0, newNodeId);

  const newNode: MindNode = {
    id: newNodeId,
    parentId: parent.id,
    childrenIds: [],
    text,
    shape: node.shape || 'rect',
    side: node.side,
  };

  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      nodes: {
        ...doc.nodes,
        [newNodeId]: newNode,
        [parent.id]: {
          ...parent,
          childrenIds: nextChildren,
        },
      },
    },
    newNodeId,
  };
}

export function updateNode(
  doc: MindMapDocument,
  nodeId: string,
  patch: Partial<Omit<MindNode, 'id' | 'parentId' | 'childrenIds'>>
): MindMapDocument {
  const existing = doc.nodes[nodeId];
  if (!existing) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: {
      ...doc.nodes,
      [nodeId]: {
        ...existing,
        ...patch,
      },
    },
  };
}

export function deleteNodes(
  doc: MindMapDocument,
  targetIds: string[]
): { doc: MindMapDocument; nextSelectedId: string } {
  const toRemove = new Set<string>();
  let fallbackSelectedId = doc.rootId;

  for (const id of targetIds) {
    if (id === doc.rootId || !doc.nodes[id]) continue;
    const node = doc.nodes[id];
    if (node.parentId && doc.nodes[node.parentId]) {
      const parent = doc.nodes[node.parentId];
      const idx = parent.childrenIds.indexOf(id);
      if (idx > 0) fallbackSelectedId = parent.childrenIds[idx - 1];
      else if (idx + 1 < parent.childrenIds.length)
        fallbackSelectedId = parent.childrenIds[idx + 1];
      else fallbackSelectedId = parent.id;
    }
    for (const subId of collectSubtreeIds(doc.nodes, id)) {
      toRemove.add(subId);
    }
  }

  if (toRemove.size === 0) {
    return { doc, nextSelectedId: doc.rootId };
  }

  const nextNodes: Record<string, MindNode> = {};
  for (const [id, node] of Object.entries(doc.nodes)) {
    if (toRemove.has(id)) continue;
    const filteredChildren = node.childrenIds.filter((cid) => !toRemove.has(cid));
    nextNodes[id] =
      filteredChildren.length === node.childrenIds.length
        ? node
        : { ...node, childrenIds: filteredChildren };
  }

  const nextCrossLinks = doc.crossLinks.filter(
    (cl) => !toRemove.has(cl.fromId) && !toRemove.has(cl.toId)
  );

  const nextBrackets = (doc.summaryBrackets || [])
    .filter((sb) => !toRemove.has(sb.parentId) && nextNodes[sb.parentId])
    .map((sb) => {
      const len = nextNodes[sb.parentId].childrenIds.length;
      if (len === 0) return null;
      const start = Math.max(0, Math.min(sb.startIndex, len - 1));
      const end = Math.max(start, Math.min(sb.endIndex, len - 1));
      return { ...sb, startIndex: start, endIndex: end };
    })
    .filter((sb): sb is SummaryBracket => Boolean(sb));

  if (toRemove.has(fallbackSelectedId) || !nextNodes[fallbackSelectedId]) {
    fallbackSelectedId = doc.rootId;
  }

  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      nodes: nextNodes,
      crossLinks: nextCrossLinks,
      summaryBrackets: nextBrackets.length > 0 ? nextBrackets : undefined,
    },
    nextSelectedId: fallbackSelectedId,
  };
}

export function reparentNode(
  doc: MindMapDocument,
  nodeId: string,
  newParentId: string,
  insertIndex?: number,
  sideHint?: 'left' | 'right'
): MindMapDocument {
  if (nodeId === doc.rootId || nodeId === newParentId) return doc;
  const node = doc.nodes[nodeId];
  const newParent = doc.nodes[newParentId];
  if (!node || !newParent || !node.parentId) return doc;

  // Prevent circular drop onto self or any descendant
  if (isDescendant(doc.nodes, nodeId, newParentId)) return doc;

  const oldParent = doc.nodes[node.parentId];
  if (!oldParent) return doc;

  const nextNodes = { ...doc.nodes };

  if (oldParent.id === newParentId) {
    const siblings = oldParent.childrenIds.filter((id) => id !== nodeId);
    const targetIdx =
      insertIndex !== undefined
        ? Math.max(0, Math.min(siblings.length, insertIndex))
        : siblings.length;
    siblings.splice(targetIdx, 0, nodeId);
    nextNodes[oldParent.id] = {
      ...oldParent,
      childrenIds: siblings,
    };
    if (sideHint !== undefined && newParentId === doc.rootId) {
      nextNodes[nodeId] = { ...node, side: sideHint };
    }
  } else {
    nextNodes[oldParent.id] = {
      ...oldParent,
      childrenIds: oldParent.childrenIds.filter((id) => id !== nodeId),
    };
    const nextNewChildren = [...newParent.childrenIds];
    const targetIdx =
      insertIndex !== undefined
        ? Math.max(0, Math.min(nextNewChildren.length, insertIndex))
        : nextNewChildren.length;
    nextNewChildren.splice(targetIdx, 0, nodeId);
    nextNodes[newParentId] = {
      ...newParent,
      collapsed: false,
      childrenIds: nextNewChildren,
    };
    nextNodes[nodeId] = {
      ...node,
      parentId: newParentId,
      side: newParentId === doc.rootId ? sideHint ?? node.side : undefined,
    };
  }

  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: nextNodes,
  };
}

export function reorderSibling(
  doc: MindMapDocument,
  nodeId: string,
  direction: 'up' | 'down'
): MindMapDocument {
  const node = doc.nodes[nodeId];
  if (!node || !node.parentId) return doc;
  const parent = doc.nodes[node.parentId];
  if (!parent) return doc;

  const idx = parent.childrenIds.indexOf(nodeId);
  if (idx === -1) return doc;

  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= parent.childrenIds.length) return doc;

  const nextChildren = [...parent.childrenIds];
  [nextChildren[idx], nextChildren[swapIdx]] = [
    nextChildren[swapIdx],
    nextChildren[idx],
  ];

  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: {
      ...doc.nodes,
      [parent.id]: {
        ...parent,
        childrenIds: nextChildren,
      },
    },
  };
}

export function duplicateSubtree(
  doc: MindMapDocument,
  nodeId: string
): { doc: MindMapDocument; newNodeId: string } {
  const source = doc.nodes[nodeId];
  if (!source || !source.parentId) return { doc, newNodeId: nodeId };
  const parent = doc.nodes[source.parentId];
  if (!parent) return { doc, newNodeId: nodeId };

  const nextNodes = { ...doc.nodes };

  const cloneRecursive = (srcId: string, newParentId: string): string => {
    const orig = doc.nodes[srcId];
    const clonedId = generateId('node');
    const clonedChildren = orig.childrenIds.map((cid) =>
      cloneRecursive(cid, clonedId)
    );
    nextNodes[clonedId] = {
      ...orig,
      id: clonedId,
      parentId: newParentId,
      childrenIds: clonedChildren,
      tags: orig.tags ? [...orig.tags] : undefined,
      boundary: orig.boundary ? { ...orig.boundary } : undefined,
    };
    return clonedId;
  };

  const clonedRootId = cloneRecursive(nodeId, parent.id);
  const idx = parent.childrenIds.indexOf(nodeId);
  const nextParentChildren = [...parent.childrenIds];
  nextParentChildren.splice(idx + 1, 0, clonedRootId);
  nextNodes[parent.id] = {
    ...parent,
    childrenIds: nextParentChildren,
  };

  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      nodes: nextNodes,
    },
    newNodeId: clonedRootId,
  };
}

export function toggleCollapse(
  doc: MindMapDocument,
  nodeId: string
): MindMapDocument {
  const node = doc.nodes[nodeId];
  if (!node || node.childrenIds.length === 0 || nodeId === doc.rootId) {
    return doc;
  }
  return updateNode(doc, nodeId, { collapsed: !node.collapsed });
}

export function expandAncestors(
  doc: MindMapDocument,
  nodeId: string
): MindMapDocument {
  let curr = doc.nodes[nodeId];
  if (!curr) return doc;
  let changed = false;
  const nextNodes = { ...doc.nodes };
  const visited = new Set<string>();
  while (curr && curr.parentId) {
    if (visited.has(curr.id)) break;
    visited.add(curr.id);
    const parent = nextNodes[curr.parentId];
    if (!parent) break;
    if (parent.collapsed) {
      nextNodes[parent.id] = { ...parent, collapsed: false };
      changed = true;
    }
    curr = parent;
  }
  return changed ? { ...doc, nodes: nextNodes } : doc;
}

export function addCrossLink(
  doc: MindMapDocument,
  fromId: string,
  toId: string,
  label = ''
): { doc: MindMapDocument; linkId: string | null } {
  if (fromId === toId || !doc.nodes[fromId] || !doc.nodes[toId]) {
    return { doc, linkId: null };
  }
  const exists = doc.crossLinks.find(
    (l) => l.fromId === fromId && l.toId === toId
  );
  if (exists) return { doc, linkId: exists.id };

  const linkId = generateId('link');
  const link: CrossLink = {
    id: linkId,
    fromId,
    toId,
    label: label.trim() || undefined,
  };
  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      crossLinks: [...doc.crossLinks, link],
    },
    linkId,
  };
}

export function updateCrossLink(
  doc: MindMapDocument,
  linkId: string,
  patch: Partial<Omit<CrossLink, 'id'>>
): MindMapDocument {
  return {
    ...doc,
    updatedAt: Date.now(),
    crossLinks: doc.crossLinks.map((cl) =>
      cl.id === linkId ? { ...cl, ...patch } : cl
    ),
  };
}

export function deleteCrossLink(
  doc: MindMapDocument,
  linkId: string
): MindMapDocument {
  return {
    ...doc,
    updatedAt: Date.now(),
    crossLinks: doc.crossLinks.filter((cl) => cl.id !== linkId),
  };
}

export function resolveBranchColor(
  doc: MindMapDocument,
  nodeId: string
): string {
  const node = doc.nodes[nodeId];
  if (!node) return pickBranchColor(0);
  if (node.color) return node.color;
  if (nodeId === doc.rootId) return '#38BDF8';

  // Walk up to Level 1 ancestor
  let curr: MindNode = node;
  const visited = new Set<string>();
  while (curr.parentId && curr.parentId !== doc.rootId) {
    if (visited.has(curr.id)) break;
    visited.add(curr.id);
    const parent = doc.nodes[curr.parentId];
    if (!parent) break;
    if (parent.color) return parent.color;
    curr = parent;
  }

  const root = doc.nodes[doc.rootId];
  const idx = root ? root.childrenIds.indexOf(curr.id) : 0;
  return pickBranchColor(idx >= 0 ? idx : 0);
}

export function searchNodes(doc: MindMapDocument, rawQuery: string): SearchMatch[] {
  const query = rawQuery.trim().toLowerCase();
  const matches: SearchMatch[] = [];

  const getPath = (nodeId: string): string[] => {
    const parts: string[] = [];
    let curr = doc.nodes[nodeId];
    const visited = new Set<string>();
    while (curr && curr.parentId) {
      if (visited.has(curr.id)) break;
      visited.add(curr.id);
      const p = doc.nodes[curr.parentId];
      if (p) parts.unshift(p.text.replace(/\n/g, ' '));
      curr = p;
    }
    return parts;
  };

  for (const node of Object.values(doc.nodes)) {
    const titleLower = node.text.toLowerCase();
    const notesLower = (node.notes || '').toLowerCase();
    const tagsLower = (node.tags || []).map((t) => `#${t.toLowerCase()}`);
    const tagMatch =
      query.length > 0 &&
      tagsLower.some(
        (t) => t === query || t.slice(1) === query || t.includes(query)
      );

    if (!query) {
      matches.push({
        nodeId: node.id,
        text: node.text,
        notes: node.notes,
        pathLabels: getPath(node.id),
        score: node.id === doc.rootId ? 100 : 1,
      });
      continue;
    }

    let score = 0;
    if (titleLower === query) score = 100;
    else if (titleLower.startsWith(query)) score = 80;
    else if (tagMatch) score = 70;
    else if (titleLower.includes(query)) score = 60;
    else if (notesLower.includes(query)) score = 30;
    else {
      // Simple fuzzy subsequence check on title
      let qi = 0;
      for (let ti = 0; ti < titleLower.length && qi < query.length; ti++) {
        if (titleLower[ti] === query[qi]) qi++;
      }
      if (qi === query.length) score = 15;
    }

    if (score > 0) {
      matches.push({
        nodeId: node.id,
        text: node.text,
        notes: node.notes,
        pathLabels: getPath(node.id),
        score,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score || a.text.localeCompare(b.text));
  return matches;
}

export function exportToMarkdown(doc: MindMapDocument): string {
  const lines: string[] = [];
  const root = doc.nodes[doc.rootId];
  if (!root) return '';

  const formatTitle = (n: MindNode) => n.text.replace(/\r?\n/g, ' ').trim();

  lines.push(`# ${formatTitle(root)}`);
  if (root.notes?.trim()) {
    lines.push('');
    lines.push(
      root.notes
        .trim()
        .split('\n')
        .map((l) => `> ${l}`)
        .join('\n')
    );
  }

  const walk = (nodeId: string, depth: number) => {
    const node = doc.nodes[nodeId];
    if (!node) return;
    if (depth === 1) {
      lines.push('');
      lines.push(`## ${formatTitle(node)}`);
      if (node.tags && node.tags.length > 0) {
        lines.push(`> Tags: ${node.tags.join(', ')}`);
      }
      if (node.hyperlink) lines.push(`> Link: ${node.hyperlink}`);
      if (node.notes?.trim()) {
        lines.push(
          node.notes
            .trim()
            .split('\n')
            .map((l) => `> ${l}`)
            .join('\n')
        );
      }
    } else if (depth >= 2) {
      const indent = '  '.repeat(depth - 2);
      const suffix = node.hyperlink ? ` (${node.hyperlink})` : '';
      lines.push(`${indent}- ${formatTitle(node)}${suffix}`);
      if (node.tags && node.tags.length > 0) {
        lines.push(`${indent}  > Tags: ${node.tags.join(', ')}`);
      }
      if (node.notes?.trim()) {
        for (const nl of node.notes.trim().split('\n')) {
          lines.push(`${indent}  > ${nl}`);
        }
      }
    }
    for (const cid of node.childrenIds) {
      walk(cid, depth + 1);
    }
  };

  for (const cid of root.childrenIds) {
    walk(cid, 1);
  }

  return lines.join('\n').trim() + '\n';
}

export function importFromMarkdown(
  markdown: string,
  fallbackTitle = 'Imported Mindmap'
): MindMapDocument {
  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n');
  const now = Date.now();
  const rootId = generateId('root');
  const nodes: Record<string, MindNode> = {
    [rootId]: {
      id: rootId,
      parentId: null,
      childrenIds: [],
      text: fallbackTitle,
      shape: 'pill',
    },
  };

  // Stack tracks { depth, id } where heading depths map to 0..5 and list depths offset from current heading
  let currentHeadingDepth = 0;
  let lastHeadingId = rootId;
  const stack: Array<{ level: number; id: string }> = [{ level: 0, id: rootId }];
  let lastCreatedId = rootId;
  let rootTitleSet = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Note blockquote line attached to last created node
    if (trimmed.startsWith('>')) {
      const noteLine = trimmed.slice(1).trim();
      const target = nodes[lastCreatedId];
      if (target && noteLine) {
        if (noteLine.startsWith('Link:')) {
          target.hyperlink = noteLine.slice(5).trim();
        } else if (noteLine.startsWith('Tags:')) {
          const parsedTags = noteLine
            .slice(5)
            .split(',')
            .map((t) => normalizeTag(t))
            .filter(Boolean);
          if (parsedTags.length > 0) {
            target.tags = Array.from(new Set(parsedTags));
          }
        } else {
          target.notes = target.notes ? `${target.notes}\n${noteLine}` : noteLine;
        }
      }
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();

      if (level === 1 && !rootTitleSet && nodes[rootId].childrenIds.length === 0) {
        nodes[rootId].text = text;
        rootTitleSet = true;
        lastCreatedId = rootId;
        lastHeadingId = rootId;
        currentHeadingDepth = 1;
        stack.length = 0;
        stack.push({ level: 1, id: rootId });
        continue;
      }

      const effectiveLevel = level === 1 ? 2 : level;
      while (stack.length > 1 && stack[stack.length - 1].level >= effectiveLevel) {
        stack.pop();
      }
      const parentId = stack[stack.length - 1]?.id ?? rootId;
      const newId = generateId('node');
      nodes[newId] = {
        id: newId,
        parentId,
        childrenIds: [],
        text,
        shape: 'rect',
      };
      nodes[parentId].childrenIds.push(newId);
      stack.push({ level: effectiveLevel, id: newId });
      currentHeadingDepth = effectiveLevel;
      lastHeadingId = newId;
      lastCreatedId = newId;
      continue;
    }

    const bulletMatch = rawLine.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      const indentSpaces = bulletMatch[1].replace(/\t/g, '  ').length;
      const text = bulletMatch[2].trim();
      const listLevel = Math.max(currentHeadingDepth, 1) + 1 + Math.floor(indentSpaces / 2);

      while (stack.length > 1 && stack[stack.length - 1].level >= listLevel) {
        stack.pop();
      }
      const parentId = stack[stack.length - 1]?.id ?? lastHeadingId ?? rootId;
      const newId = generateId('node');
      nodes[newId] = {
        id: newId,
        parentId,
        childrenIds: [],
        text,
        shape: 'rect',
      };
      nodes[parentId].childrenIds.push(newId);
      stack.push({ level: listLevel, id: newId });
      lastCreatedId = newId;
      continue;
    }

    // Plain line fallback: attach as top-level node if no root set yet or child of root
    if (!rootTitleSet && nodes[rootId].childrenIds.length === 0) {
      nodes[rootId].text = trimmed;
      rootTitleSet = true;
    } else {
      const newId = generateId('node');
      nodes[newId] = {
        id: newId,
        parentId: rootId,
        childrenIds: [],
        text: trimmed,
        shape: 'rect',
      };
      nodes[rootId].childrenIds.push(newId);
      lastCreatedId = newId;
    }
  }

  const rootTitle = nodes[rootId].text.split('\n')[0] || fallbackTitle;
  return {
    id: generateId('map'),
    title: rootTitle,
    createdAt: now,
    updatedAt: now,
    layoutMode: 'mindmap',
    lineStyle: 'tapered',
    rootId,
    nodes,
    crossLinks: [],
  };
}

export function validateAndNormalizeDocument(raw: unknown): MindMapDocument {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid mind map JSON structure.');
  }
  const obj = raw as Partial<MindMapDocument>;
  if (!obj.rootId || !obj.nodes || typeof obj.nodes !== 'object') {
    throw new Error('Missing rootId or nodes in mind map file.');
  }
  if (!obj.nodes[obj.rootId]) {
    throw new Error('Root node referenced by rootId does not exist.');
  }

  const validLayouts: LayoutMode[] = [
    'mindmap',
    'logic-right',
    'logic-left',
    'org',
    'fishbone',
  ];
  const validLines: LineStyle[] = ['tapered', 'bezier', 'orthogonal'];
  const now = Date.now();

  const normalizedNodes: Record<string, MindNode> = {};
  for (const [id, n] of Object.entries(obj.nodes)) {
    if (!n || typeof n !== 'object') continue;
    normalizedNodes[id] = {
      ...n,
      id,
      parentId: id === obj.rootId ? null : n.parentId ?? obj.rootId,
      childrenIds: Array.isArray(n.childrenIds)
        ? n.childrenIds.filter((cid) => Boolean(obj.nodes?.[cid]))
        : [],
      tags: Array.isArray(n.tags)
        ? Array.from(
            new Set(n.tags.map((t) => normalizeTag(String(t))).filter(Boolean))
          )
        : undefined,
      image: typeof n.image === 'string' && n.image ? n.image : undefined,
      linkedMapId:
        typeof n.linkedMapId === 'string' && n.linkedMapId
          ? n.linkedMapId
          : undefined,
      fontSize:
        n.fontSize === 'sm' || n.fontSize === 'md' || n.fontSize === 'lg'
          ? n.fontSize
          : undefined,
      variant:
        n.variant === 'filled' || n.variant === 'outline'
          ? n.variant
          : undefined,
      startDate:
        typeof n.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(n.startDate)
          ? n.startDate
          : undefined,
      dueDate:
        typeof n.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(n.dueDate)
          ? n.dueDate
          : undefined,
      dx: typeof n.dx === 'number' && Number.isFinite(n.dx) && n.dx !== 0 ? n.dx : undefined,
      dy: typeof n.dy === 'number' && Number.isFinite(n.dy) && n.dy !== 0 ? n.dy : undefined,
      audioNote:
        n.audioNote &&
        typeof n.audioNote === 'object' &&
        typeof n.audioNote.id === 'string'
          ? {
              id: n.audioNote.id,
              durationSec: Number(n.audioNote.durationSec) || 0,
              mimeType:
                typeof n.audioNote.mimeType === 'string'
                  ? n.audioNote.mimeType
                  : 'audio/webm',
              createdAt: Number(n.audioNote.createdAt) || now,
            }
          : undefined,
      text: typeof n.text === 'string' ? n.text : 'Untitled',
    };
  }

  const normalizedCrossLinks = Array.isArray(obj.crossLinks)
    ? obj.crossLinks.filter(
        (cl) =>
          cl &&
          typeof cl.fromId === 'string' &&
          typeof cl.toId === 'string' &&
          Boolean(normalizedNodes[cl.fromId]) &&
          Boolean(normalizedNodes[cl.toId])
      )
    : [];

  const normalizedStickies = Array.isArray(obj.stickyNotes)
    ? obj.stickyNotes
        .filter(
          (s) =>
            s &&
            typeof s.id === 'string' &&
            typeof s.x === 'number' &&
            typeof s.y === 'number'
        )
        .map((s) => ({
          id: s.id,
          x: s.x,
          y: s.y,
          text: typeof s.text === 'string' ? s.text : '',
          color: typeof s.color === 'string' && s.color ? s.color : '#FEF08A',
          width: typeof s.width === 'number' ? s.width : undefined,
        }))
    : undefined;

  const normalizedInbox = Array.isArray(obj.inboxItems)
    ? obj.inboxItems
        .filter((item) => item && typeof item.id === 'string' && typeof item.text === 'string')
        .map((item) => ({
          id: item.id,
          text: item.text,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
        }))
    : undefined;

  const normalizedBrackets = Array.isArray(obj.summaryBrackets)
    ? obj.summaryBrackets
        .filter(
          (sb) =>
            sb &&
            typeof sb.id === 'string' &&
            typeof sb.parentId === 'string' &&
            Boolean(normalizedNodes[sb.parentId]) &&
            normalizedNodes[sb.parentId].childrenIds.length > 0
        )
        .map((sb) => {
          const maxIdx = normalizedNodes[sb.parentId].childrenIds.length - 1;
          const s = Math.max(0, Math.min(Number(sb.startIndex) || 0, maxIdx));
          const e = Math.max(s, Math.min(Number(sb.endIndex) || s, maxIdx));
          return {
            id: sb.id,
            parentId: sb.parentId,
            startIndex: s,
            endIndex: e,
            label: typeof sb.label === 'string' ? sb.label : 'Summary',
            color: typeof sb.color === 'string' && sb.color ? sb.color : undefined,
          };
        })
    : undefined;

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : generateId('map'),
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim()
        : normalizedNodes[obj.rootId].text || 'Imported Map',
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: now,
    layoutMode: validLayouts.includes(obj.layoutMode as LayoutMode)
      ? (obj.layoutMode as LayoutMode)
      : 'mindmap',
    lineStyle: validLines.includes(obj.lineStyle as LineStyle)
      ? (obj.lineStyle as LineStyle)
      : 'tapered',
    rootId: obj.rootId,
    nodes: normalizedNodes,
    crossLinks: normalizedCrossLinks,
    summaryBrackets:
      normalizedBrackets && normalizedBrackets.length > 0
        ? normalizedBrackets
        : undefined,
    stickyNotes:
      normalizedStickies && normalizedStickies.length > 0
        ? normalizedStickies
        : undefined,
    inboxItems:
      normalizedInbox && normalizedInbox.length > 0
        ? normalizedInbox
        : undefined,
    sketches: Array.isArray(obj.sketches)
      ? obj.sketches
          .filter(
            (sk): sk is SketchStroke =>
              Boolean(sk) &&
              typeof sk.id === 'string' &&
              (sk.tool === 'pen' || sk.tool === 'highlighter') &&
              typeof sk.color === 'string' &&
              typeof sk.width === 'number' &&
              Array.isArray(sk.points) &&
              sk.points.length > 0
          )
          .map((sk) => ({
            id: sk.id,
            tool: sk.tool,
            color: sk.color,
            width: Math.max(1, Math.min(48, sk.width)),
            opacity: typeof sk.opacity === 'number' ? sk.opacity : undefined,
            points: sk.points
              .filter(
                (pt) =>
                  pt &&
                  typeof pt.x === 'number' &&
                  typeof pt.y === 'number' &&
                  Number.isFinite(pt.x) &&
                  Number.isFinite(pt.y)
              )
              .map((pt) => ({
                x: Number(pt.x.toFixed(1)),
                y: Number(pt.y.toFixed(1)),
              })),
          }))
          .filter((sk) => sk.points.length > 0)
      : undefined,
    autoRollupProgress:
      typeof obj.autoRollupProgress === 'boolean'
        ? obj.autoRollupProgress
        : undefined,
    autoNumbering:
      typeof obj.autoNumbering === 'boolean' ? obj.autoNumbering : undefined,
    locked: typeof obj.locked === 'boolean' ? obj.locked : undefined,
    viewport: obj.viewport,
  };
}

export interface SubtreeSnapshot {
  rootId: string;
  nodes: Record<string, MindNode>;
}

export function cloneSubtreeSnapshot(
  nodes: Record<string, MindNode>,
  nodeId: string
): SubtreeSnapshot | null {
  if (!nodes[nodeId]) return null;
  const ids = collectSubtreeIds(nodes, nodeId);
  const cloned: Record<string, MindNode> = {};
  for (const id of ids) {
    const n = nodes[id];
    if (!n) continue;
    cloned[id] = {
      ...n,
      childrenIds: [...n.childrenIds],
      tags: n.tags ? [...n.tags] : undefined,
      boundary: n.boundary ? { ...n.boundary } : undefined,
    };
  }
  return { rootId: nodeId, nodes: cloned };
}

export function pasteSubtree(
  doc: MindMapDocument,
  targetParentId: string,
  snapshot: SubtreeSnapshot
): { doc: MindMapDocument; newNodeId: string } {
  const parent = doc.nodes[targetParentId];
  if (!parent || !snapshot.nodes[snapshot.rootId]) {
    return { doc, newNodeId: targetParentId };
  }

  const nextNodes = { ...doc.nodes };
  const cloneRecursive = (srcId: string, newParentId: string): string => {
    const orig = snapshot.nodes[srcId];
    const clonedId = generateId('node');
    const clonedChildren = orig.childrenIds
      .filter((cid) => Boolean(snapshot.nodes[cid]))
      .map((cid) => cloneRecursive(cid, clonedId));
    nextNodes[clonedId] = {
      ...orig,
      id: clonedId,
      parentId: newParentId,
      childrenIds: clonedChildren,
      side: newParentId === doc.rootId ? orig.side : undefined,
      tags: orig.tags ? [...orig.tags] : undefined,
      boundary: orig.boundary ? { ...orig.boundary } : undefined,
    };
    return clonedId;
  };

  const newRootId = cloneRecursive(snapshot.rootId, targetParentId);
  nextNodes[targetParentId] = {
    ...parent,
    collapsed: false,
    childrenIds: [...parent.childrenIds, newRootId],
  };

  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      nodes: nextNodes,
    },
    newNodeId: newRootId,
  };
}

export interface SubtreeProgressRollup {
  totalTasks: number;
  completedTasks: number;
  percent: number;
}

const PROGRESS_WEIGHT: Record<string, number> = {
  todo: 0,
  '25': 0.25,
  '50': 0.5,
  '75': 0.75,
  done: 1,
};

export function computeSubtreeProgress(
  nodes: Record<string, MindNode>,
  nodeId: string
): SubtreeProgressRollup | null {
  const node = nodes[nodeId];
  if (!node || node.childrenIds.length === 0) return null;

  let totalTasks = 0;
  let completedTasks = 0;
  let weightSum = 0;

  const stack = [...node.childrenIds];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const curr = nodes[id];
    if (!curr) continue;
    if (curr.progress && curr.progress in PROGRESS_WEIGHT) {
      totalTasks++;
      if (curr.progress === 'done') completedTasks++;
      weightSum += PROGRESS_WEIGHT[curr.progress];
    }
    for (const cid of curr.childrenIds) {
      stack.push(cid);
    }
  }

  if (totalTasks === 0) return null;
  return {
    totalTasks,
    completedTasks,
    percent: Math.round((weightSum / totalTasks) * 100),
  };
}

export function buildPresentationSequence(doc: MindMapDocument): string[] {
  const seq: string[] = [];
  const visited = new Set<string>();
  const walk = (nodeId: string) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const n = doc.nodes[nodeId];
    if (!n) return;
    seq.push(nodeId);
    for (const cid of n.childrenIds) {
      walk(cid);
    }
  };
  walk(doc.rootId);
  return seq;
}

export interface WorkspaceBackupPayload {
  version: number;
  exportedAt: number;
  maps: MindMapDocument[];
}

export function validateWorkspaceBackup(raw: unknown): MindMapDocument[] {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  const obj = raw as Partial<WorkspaceBackupPayload>;
  if (!Array.isArray(obj.maps) || obj.maps.length === 0) {
    throw new Error('Backup file contains no mind maps.');
  }
  return obj.maps.map((m) => validateAndNormalizeDocument(m));
}

export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
}

export function addNodeTag(
  doc: MindMapDocument,
  nodeId: string,
  rawTag: string
): MindMapDocument {
  const node = doc.nodes[nodeId];
  const tag = normalizeTag(rawTag);
  if (!node || !tag) return doc;
  const existing = node.tags || [];
  if (existing.includes(tag)) return doc;
  return updateNode(doc, nodeId, { tags: [...existing, tag] });
}

export function removeNodeTag(
  doc: MindMapDocument,
  nodeId: string,
  tag: string
): MindMapDocument {
  const node = doc.nodes[nodeId];
  if (!node || !node.tags || node.tags.length === 0) return doc;
  const next = node.tags.filter((t) => t !== tag);
  return updateNode(doc, nodeId, { tags: next.length > 0 ? next : undefined });
}

export function collectAllTags(doc: MindMapDocument): string[] {
  const set = new Set<string>();
  for (const n of Object.values(doc.nodes)) {
    if (n.tags) {
      for (const t of n.tags) {
        if (t) set.add(t);
      }
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function collapseToDepth(
  doc: MindMapDocument,
  maxDepth: number
): MindMapDocument {
  const nextNodes: Record<string, MindNode> = { ...doc.nodes };
  let changed = false;

  const walk = (nodeId: string, depth: number) => {
    const node = nextNodes[nodeId];
    if (!node) return;
    const hasChildren = node.childrenIds.length > 0;
    const shouldCollapse =
      depth > 0 && hasChildren && Number.isFinite(maxDepth) && depth >= maxDepth;
    if (Boolean(node.collapsed) !== shouldCollapse) {
      nextNodes[nodeId] = { ...node, collapsed: shouldCollapse };
      changed = true;
    }
    for (const cid of node.childrenIds) {
      walk(cid, depth + 1);
    }
  };

  walk(doc.rootId, 0);
  if (!changed) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: nextNodes,
  };
}

export function computeFilterMatchIds(
  doc: MindMapDocument,
  filter: MapFilterState
): { activeIds: Set<string>; matchCount: number } | null {
  const hasPriority = filter.priority !== undefined;
  const hasProgress = filter.progress !== undefined;
  const hasTag = Boolean(filter.tag);
  if (!hasPriority && !hasProgress && !hasTag) return null;

  const activeIds = new Set<string>();
  let matchCount = 0;

  for (const node of Object.values(doc.nodes)) {
    let ok = true;
    if (hasPriority && node.priority !== filter.priority) ok = false;
    if (hasProgress) {
      if (filter.progress === 'todo-only' && node.progress !== 'todo') {
        ok = false;
      } else if (
        filter.progress === 'in-progress' &&
        node.progress !== '25' &&
        node.progress !== '50' &&
        node.progress !== '75'
      ) {
        ok = false;
      } else if (filter.progress === 'done-only' && node.progress !== 'done') {
        ok = false;
      }
    }
    if (hasTag && !(node.tags || []).includes(filter.tag!)) ok = false;

    if (ok) {
      matchCount++;
      activeIds.add(node.id);
      // Include ancestors so the hierarchy remains legible
      let curr: MindNode | undefined = node;
      const visited = new Set<string>();
      while (curr && curr.parentId) {
        if (visited.has(curr.id)) break;
        visited.add(curr.id);
        activeIds.add(curr.parentId);
        curr = doc.nodes[curr.parentId];
      }
    }
  }

  return { activeIds, matchCount };
}

export function exportSubtreeAsIndentedText(
  doc: MindMapDocument,
  nodeId: string
): string {
  const lines: string[] = [];
  const walk = (id: string, level: number) => {
    const n = doc.nodes[id];
    if (!n) return;
    const indent = '  '.repeat(level);
    lines.push(`${indent}- ${n.text.replace(/\r?\n/g, ' ').trim()}`);
    for (const cid of n.childrenIds) {
      walk(cid, level + 1);
    }
  };
  walk(nodeId, 0);
  return lines.join('\n');
}

export interface ParsedBulletItem {
  text: string;
  children: ParsedBulletItem[];
}

export function parseIndentedListToSubtree(
  rawText: string
): ParsedBulletItem[] {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];

  const roots: ParsedBulletItem[] = [];
  const stack: Array<{ indent: number; item: ParsedBulletItem }> = [];

  for (const rawLine of lines) {
    const indentMatch = rawLine.match(/^(\s*)/);
    const indent = (indentMatch?.[1] || '').replace(/\t/g, '  ').length;
    const cleaned = rawLine
      .trim()
      .replace(/^(?:[-*+]|\d+[.)]|\[[ xX]\])\s+/, '')
      .trim();
    if (!cleaned) continue;

    const item: ParsedBulletItem = { text: cleaned, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(item);
    } else {
      stack[stack.length - 1].item.children.push(item);
    }
    stack.push({ indent, item });
  }

  return roots;
}

export function insertBulletListAsChildren(
  doc: MindMapDocument,
  parentId: string,
  rawText: string
): { doc: MindMapDocument; insertedIds: string[] } {
  const parent = doc.nodes[parentId];
  const parsed = parseIndentedListToSubtree(rawText);
  if (!parent || parsed.length === 0) {
    return { doc, insertedIds: [] };
  }

  const nextNodes: Record<string, MindNode> = { ...doc.nodes };
  const topLevelIds: string[] = [];
  const isRootParent = parentId === doc.rootId;

  let rightCount = 0;
  let leftCount = 0;
  if (isRootParent && doc.layoutMode === 'mindmap') {
    parent.childrenIds.forEach((cid, idx) => {
      const c = doc.nodes[cid];
      const s = c?.side ?? (idx % 2 === 0 ? 'right' : 'left');
      if (s === 'right') rightCount++;
      else leftCount++;
    });
  }

  const addRecursive = (
    item: ParsedBulletItem,
    pId: string,
    isTopLevel: boolean
  ): string => {
    const id = generateId('node');
    let side: 'left' | 'right' | undefined;
    if (isTopLevel && isRootParent && doc.layoutMode === 'mindmap') {
      if (rightCount <= leftCount) {
        side = 'right';
        rightCount++;
      } else {
        side = 'left';
        leftCount++;
      }
    }
    const childIds = item.children.map((ch) => addRecursive(ch, id, false));
    nextNodes[id] = {
      id,
      parentId: pId,
      childrenIds: childIds,
      text: item.text,
      shape: 'rect',
      side,
    };
    return id;
  };

  for (const item of parsed) {
    topLevelIds.push(addRecursive(item, parentId, true));
  }

  nextNodes[parentId] = {
    ...parent,
    collapsed: false,
    childrenIds: [...parent.childrenIds, ...topLevelIds],
  };

  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      nodes: nextNodes,
    },
    insertedIds: topLevelIds,
  };
}

export interface FindReplaceOptions {
  matchCase?: boolean;
  includeNotes?: boolean;
}

export interface FindReplacePreviewItem {
  nodeId: string;
  field: 'text' | 'notes';
  before: string;
  after: string;
  occurrences: number;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function previewFindAndReplace(
  doc: MindMapDocument,
  query: string,
  replacement: string,
  options: FindReplaceOptions = {}
): FindReplacePreviewItem[] {
  if (!query) return [];
  const flags = options.matchCase ? 'g' : 'gi';
  const re = new RegExp(escapeRegExp(query), flags);
  const items: FindReplacePreviewItem[] = [];

  for (const node of Object.values(doc.nodes)) {
    const textMatches = node.text.match(re);
    if (textMatches && textMatches.length > 0) {
      items.push({
        nodeId: node.id,
        field: 'text',
        before: node.text,
        after: node.text.replace(re, replacement),
        occurrences: textMatches.length,
      });
    }
    if (options.includeNotes && node.notes) {
      const noteMatches = node.notes.match(re);
      if (noteMatches && noteMatches.length > 0) {
        items.push({
          nodeId: node.id,
          field: 'notes',
          before: node.notes,
          after: node.notes.replace(re, replacement),
          occurrences: noteMatches.length,
        });
      }
    }
  }

  return items;
}

export function findAndReplaceInMap(
  doc: MindMapDocument,
  query: string,
  replacement: string,
  options: FindReplaceOptions = {}
): { doc: MindMapDocument; replacedCount: number; affectedNodeCount: number } {
  if (!query) return { doc, replacedCount: 0, affectedNodeCount: 0 };
  const flags = options.matchCase ? 'g' : 'gi';
  const re = new RegExp(escapeRegExp(query), flags);
  const nextNodes: Record<string, MindNode> = { ...doc.nodes };
  let replacedCount = 0;
  let affectedNodeCount = 0;
  let nextTitle = doc.title;

  for (const [id, node] of Object.entries(doc.nodes)) {
    let updatedNode = node;
    let nodeTouched = false;

    const textMatches = node.text.match(re);
    if (textMatches && textMatches.length > 0) {
      const replacedText = node.text.replace(re, replacement) || node.text;
      replacedCount += textMatches.length;
      updatedNode = { ...updatedNode, text: replacedText };
      nodeTouched = true;
      if (id === doc.rootId && doc.title === node.text) {
        nextTitle = replacedText.split('\n')[0];
      }
    }

    if (options.includeNotes && node.notes) {
      const noteMatches = node.notes.match(re);
      if (noteMatches && noteMatches.length > 0) {
        replacedCount += noteMatches.length;
        updatedNode = {
          ...updatedNode,
          notes: node.notes.replace(re, replacement),
        };
        nodeTouched = true;
      }
    }

    if (nodeTouched) {
      nextNodes[id] = updatedNode;
      affectedNodeCount++;
    }
  }

  if (replacedCount === 0) {
    return { doc, replacedCount: 0, affectedNodeCount: 0 };
  }

  return {
    doc: {
      ...doc,
      title: nextTitle,
      updatedAt: Date.now(),
      nodes: nextNodes,
    },
    replacedCount,
    affectedNodeCount,
  };
}

export function toggleMarkdownCheckboxAtLine(
  notes: string,
  lineIndex: number
): string {
  const lines = notes.replace(/\r\n/g, '\n').split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return notes;
  const line = lines[lineIndex];
  const m = line.match(/^(\s*(?:[-*+]|\d+\.)?\s*\[)([ xX])(\].*)$/);
  if (!m) return notes;
  const nextMark = m[2] === ' ' ? 'x' : ' ';
  lines[lineIndex] = `${m[1]}${nextMark}${m[3]}`;
  return lines.join('\n');
}

export function computeNotesStats(notes: string): {
  words: number;
  chars: number;
  checkedCount: number;
  totalCheckboxes: number;
} {
  const normalized = (notes || '').replace(/\r\n/g, '\n');
  const trimmed = normalized.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const chars = normalized.length;
  let totalCheckboxes = 0;
  let checkedCount = 0;
  for (const line of normalized.split('\n')) {
    const m = line.match(/^\s*(?:[-*+]|\d+\.)?\s*\[([ xX])\]/);
    if (m) {
      totalCheckboxes++;
      if (m[1].toLowerCase() === 'x') checkedCount++;
    }
  }
  return { words, chars, checkedCount, totalCheckboxes };
}

export function applyStyleToSiblings(
  doc: MindMapDocument,
  nodeId: string
): MindMapDocument {
  const source = doc.nodes[nodeId];
  if (!source || !source.parentId) return doc;
  const parent = doc.nodes[source.parentId];
  if (!parent || parent.childrenIds.length <= 1) return doc;

  const sourceColor = source.color ?? resolveBranchColor(doc, source.id);
  const nextNodes: Record<string, MindNode> = { ...doc.nodes };
  let changed = false;

  for (const sibId of parent.childrenIds) {
    if (sibId === nodeId) continue;
    const sib = nextNodes[sibId];
    if (!sib) continue;
    nextNodes[sibId] = {
      ...sib,
      shape: source.shape ?? sib.shape,
      color: source.color !== undefined ? sourceColor : sib.color,
    };
    changed = true;
  }

  if (!changed) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: nextNodes,
  };
}

export function applyStyleToBranch(
  doc: MindMapDocument,
  nodeId: string
): MindMapDocument {
  const source = doc.nodes[nodeId];
  if (!source || source.childrenIds.length === 0) return doc;

  const sourceColor = source.color ?? resolveBranchColor(doc, source.id);
  const nextNodes: Record<string, MindNode> = { ...doc.nodes };
  const descendantIds = collectSubtreeIds(doc.nodes, nodeId).filter(
    (id) => id !== nodeId
  );
  if (descendantIds.length === 0) return doc;

  for (const id of descendantIds) {
    const target = nextNodes[id];
    if (!target) continue;
    nextNodes[id] = {
      ...target,
      shape: source.shape ?? target.shape,
      color: source.color !== undefined ? sourceColor : target.color,
    };
  }

  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: nextNodes,
  };
}

export type KanbanColumnId = 'todo' | 'in-progress' | 'done';

export interface KanbanTaskItem {
  node: MindNode;
  column: KanbanColumnId;
  branchColor: string;
  pathLabels: string[];
}

export function collectKanbanTasks(doc: MindMapDocument): KanbanTaskItem[] {
  const items: KanbanTaskItem[] = [];
  const visited = new Set<string>();

  const walk = (nodeId: string, path: string[]) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const node = doc.nodes[nodeId];
    if (!node) return;

    if (node.progress) {
      let column: KanbanColumnId = 'todo';
      if (node.progress === 'done') column = 'done';
      else if (
        node.progress === '25' ||
        node.progress === '50' ||
        node.progress === '75'
      ) {
        column = 'in-progress';
      }
      items.push({
        node,
        column,
        branchColor: resolveBranchColor(doc, node.id),
        pathLabels: path,
      });
    }

    const cleanLabel = node.text.replace(/\r?\n/g, ' ').trim();
    const nextPath = node.id === doc.rootId ? path : [...path, cleanLabel];
    for (const cid of node.childrenIds) {
      walk(cid, nextPath);
    }
  };

  walk(doc.rootId, []);
  return items;
}

export function moveKanbanTaskToColumn(
  doc: MindMapDocument,
  nodeId: string,
  column: KanbanColumnId
): MindMapDocument {
  const node = doc.nodes[nodeId];
  if (!node) return doc;
  let nextProgress = node.progress;
  if (column === 'todo') {
    nextProgress = 'todo';
  } else if (column === 'in-progress') {
    nextProgress =
      node.progress === '25' || node.progress === '50' || node.progress === '75'
        ? node.progress
        : '50';
  } else {
    nextProgress = 'done';
  }
  if (nextProgress === node.progress) return doc;
  return updateNode(doc, nodeId, { progress: nextProgress });
}

export function sanitizeTemplateDoc(
  doc: MindMapDocument,
  name: string,
  description = 'Custom saved mind map template'
): CustomTemplate {
  const clonedDoc: MindMapDocument = JSON.parse(JSON.stringify(doc));
  const cleanName = name.trim() || doc.title || 'Custom Template';
  return {
    id: generateId('tpl'),
    name: cleanName,
    description: description.trim() || undefined,
    createdAt: Date.now(),
    doc: clonedDoc,
  };
}

export function instantiateCustomTemplate(
  template: CustomTemplate,
  customTitle?: string
): MindMapDocument {
  const now = Date.now();
  const cloned: MindMapDocument = JSON.parse(JSON.stringify(template.doc));
  const title = customTitle?.trim() || template.name || cloned.title;
  const fresh: MindMapDocument = {
    ...cloned,
    id: generateId('map'),
    title,
    createdAt: now,
    updatedAt: now,
  };
  if (customTitle?.trim() && fresh.nodes[fresh.rootId]) {
    fresh.nodes[fresh.rootId] = {
      ...fresh.nodes[fresh.rootId],
      text: customTitle.trim(),
    };
  }
  return fresh;
}

export function cycleNodeProgress(
  doc: MindMapDocument,
  nodeId: string
): MindMapDocument {
  const node = doc.nodes[nodeId];
  if (!node) return doc;
  let nextProgress: ProgressState = '50';
  if (node.progress === 'todo' || !node.progress) nextProgress = '50';
  else if (node.progress === '25') nextProgress = '50';
  else if (node.progress === '50' || node.progress === '75') nextProgress = 'done';
  else nextProgress = 'todo';
  return updateNode(doc, nodeId, { progress: nextProgress });
}

export function autoBalanceSides(doc: MindMapDocument): MindMapDocument {
  const root = doc.nodes[doc.rootId];
  if (!root || root.childrenIds.length === 0) return doc;

  // Compute subtree weight per level-1 branch so heavier branches balance evenly across left/right
  const weighted = root.childrenIds
    .map((cid, index) => ({
      cid,
      index,
      weight: collectSubtreeIds(doc.nodes, cid).length,
    }))
    .sort((a, b) => b.weight - a.weight || a.index - b.index);

  let rightWeight = 0;
  let leftWeight = 0;
  const sideMap = new Map<string, 'left' | 'right'>();

  for (const item of weighted) {
    if (rightWeight <= leftWeight) {
      sideMap.set(item.cid, 'right');
      rightWeight += item.weight;
    } else {
      sideMap.set(item.cid, 'left');
      leftWeight += item.weight;
    }
  }

  const nextNodes: Record<string, MindNode> = { ...doc.nodes };
  for (const cid of root.childrenIds) {
    const child = nextNodes[cid];
    if (!child) continue;
    nextNodes[cid] = {
      ...child,
      side: sideMap.get(cid) ?? 'right',
    };
  }

  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: nextNodes,
  };
}

export function mergeMapAsSubtree(
  doc: MindMapDocument,
  targetParentId: string,
  sourceMap: MindMapDocument
): { doc: MindMapDocument; newNodeId: string } {
  const parent = doc.nodes[targetParentId];
  const srcRoot = sourceMap.nodes[sourceMap.rootId];
  if (!parent || !srcRoot) return { doc, newNodeId: targetParentId };

  const nextNodes: Record<string, MindNode> = { ...doc.nodes };
  const cloneRecursive = (srcId: string, newParentId: string): string => {
    const orig = sourceMap.nodes[srcId];
    const clonedId = generateId('node');
    const clonedChildren = orig.childrenIds
      .filter((cid) => Boolean(sourceMap.nodes[cid]))
      .map((cid) => cloneRecursive(cid, clonedId));
    nextNodes[clonedId] = {
      ...orig,
      id: clonedId,
      parentId: newParentId,
      childrenIds: clonedChildren,
      shape: srcId === sourceMap.rootId ? 'rect' : orig.shape || 'rect',
      side: undefined,
      tags: orig.tags ? [...orig.tags] : undefined,
      boundary: orig.boundary ? { ...orig.boundary } : undefined,
    };
    return clonedId;
  };

  const newRootId = cloneRecursive(sourceMap.rootId, targetParentId);
  if (targetParentId === doc.rootId && doc.layoutMode === 'mindmap') {
    let rightCount = 0;
    let leftCount = 0;
    parent.childrenIds.forEach((cid, idx) => {
      const s = doc.nodes[cid]?.side ?? (idx % 2 === 0 ? 'right' : 'left');
      if (s === 'right') rightCount++;
      else leftCount++;
    });
    nextNodes[newRootId] = {
      ...nextNodes[newRootId],
      side: rightCount <= leftCount ? 'right' : 'left',
    };
  }

  nextNodes[targetParentId] = {
    ...parent,
    collapsed: false,
    childrenIds: [...parent.childrenIds, newRootId],
  };

  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      nodes: nextNodes,
    },
    newNodeId: newRootId,
  };
}

export function addStickyNote(
  doc: MindMapDocument,
  x: number,
  y: number,
  text = '',
  color = '#FEF08A'
): { doc: MindMapDocument; stickyId: string } {
  const sticky: StickyNote = {
    id: generateId('sticky'),
    x: Math.round(x),
    y: Math.round(y),
    text,
    color,
    width: 210,
  };
  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      stickyNotes: [...(doc.stickyNotes || []), sticky],
    },
    stickyId: sticky.id,
  };
}

export function updateStickyNote(
  doc: MindMapDocument,
  stickyId: string,
  patch: Partial<Omit<StickyNote, 'id'>>
): MindMapDocument {
  const list = doc.stickyNotes || [];
  if (!list.some((s) => s.id === stickyId)) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    stickyNotes: list.map((s) => (s.id === stickyId ? { ...s, ...patch } : s)),
  };
}

export function deleteStickyNote(
  doc: MindMapDocument,
  stickyId: string
): MindMapDocument {
  const list = doc.stickyNotes || [];
  const next = list.filter((s) => s.id !== stickyId);
  if (next.length === list.length) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    stickyNotes: next.length > 0 ? next : undefined,
  };
}

export function addInboxItem(
  doc: MindMapDocument,
  rawText: string
): { doc: MindMapDocument; itemId: string | null } {
  const clean = rawText.trim();
  if (!clean) return { doc, itemId: null };
  const item: InboxItem = {
    id: generateId('inbox'),
    text: clean,
    createdAt: Date.now(),
  };
  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      inboxItems: [item, ...(doc.inboxItems || [])],
    },
    itemId: item.id,
  };
}

export function deleteInboxItem(
  doc: MindMapDocument,
  itemId: string
): MindMapDocument {
  const list = doc.inboxItems || [];
  const next = list.filter((it) => it.id !== itemId);
  if (next.length === list.length) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    inboxItems: next.length > 0 ? next : undefined,
  };
}

export function promoteInboxItemToNode(
  doc: MindMapDocument,
  itemId: string,
  targetParentId: string
): { doc: MindMapDocument; newNodeId: string | null } {
  const list = doc.inboxItems || [];
  const item = list.find((it) => it.id === itemId);
  if (!item || !doc.nodes[targetParentId]) {
    return { doc, newNodeId: null };
  }
  const { doc: withChild, newNodeId } = addChildNode(doc, targetParentId, item.text);
  const remaining = list.filter((it) => it.id !== itemId);
  return {
    doc: {
      ...withChild,
      inboxItems: remaining.length > 0 ? remaining : undefined,
    },
    newNodeId,
  };
}

export interface BranchInsight {
  id: string;
  label: string;
  color: string;
  nodeCount: number;
}

export interface MapInsights {
  totalNodes: number;
  maxDepth: number;
  progressCounts: {
    done: number;
    inProgress: number;
    todo: number;
    untracked: number;
  };
  priorityCounts: {
    p1: number;
    p2: number;
    p3: number;
  };
  notesCount: number;
  imagesCount: number;
  linksCount: number;
  crossLinksCount: number;
  stickyCount: number;
  inboxCount: number;
  branches: BranchInsight[];
}

export function computeMapInsights(doc: MindMapDocument): MapInsights {
  let maxDepth = 0;
  let done = 0;
  let inProgress = 0;
  let todo = 0;
  let untracked = 0;
  let p1 = 0;
  let p2 = 0;
  let p3 = 0;
  let notesCount = 0;
  let imagesCount = 0;
  let linksCount = 0;

  const visited = new Set<string>();
  const walkDepth = (nodeId: string, depth: number) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const n = doc.nodes[nodeId];
    if (!n) return;
    if (depth > maxDepth) maxDepth = depth;

    if (n.progress === 'done') done++;
    else if (n.progress === '25' || n.progress === '50' || n.progress === '75')
      inProgress++;
    else if (n.progress === 'todo') todo++;
    else untracked++;

    if (n.priority === 1) p1++;
    else if (n.priority === 2) p2++;
    else if (n.priority === 3) p3++;

    if (n.notes?.trim()) notesCount++;
    if (n.image) imagesCount++;
    if (n.hyperlink?.trim() || n.linkedMapId) linksCount++;

    for (const cid of n.childrenIds) {
      walkDepth(cid, depth + 1);
    }
  };
  walkDepth(doc.rootId, 0);

  const root = doc.nodes[doc.rootId];
  const branches: BranchInsight[] = (root?.childrenIds || [])
    .map((cid) => {
      const child = doc.nodes[cid];
      if (!child) return null;
      return {
        id: cid,
        label: child.text.replace(/\r?\n/g, ' ').trim() || 'Branch',
        color: resolveBranchColor(doc, cid),
        nodeCount: collectSubtreeIds(doc.nodes, cid).length,
      };
    })
    .filter((b): b is BranchInsight => Boolean(b));

  return {
    totalNodes: visited.size || Object.keys(doc.nodes).length,
    maxDepth,
    progressCounts: { done, inProgress, todo, untracked },
    priorityCounts: { p1, p2, p3 },
    notesCount,
    imagesCount,
    linksCount,
    crossLinksCount: doc.crossLinks.length,
    stickyCount: doc.stickyNotes?.length || 0,
    inboxCount: doc.inboxItems?.length || 0,
    branches,
  };
}

function escapeXmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
}

export function exportToOpml(doc: MindMapDocument): string {
  const root = doc.nodes[doc.rootId];
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head>',
    `    <title>${escapeXmlAttr(doc.title)}</title>`,
    '  </head>',
    '  <body>',
  ];

  const writeOutline = (nodeId: string, indentLevel: number) => {
    const n = doc.nodes[nodeId];
    if (!n) return;
    const indent = '  '.repeat(indentLevel);
    const textAttr = escapeXmlAttr(n.text.replace(/\r?\n/g, ' ').trim());
    const noteAttr = n.notes?.trim()
      ? ` _note="${escapeXmlAttr(n.notes.trim())}"`
      : '';
    if (n.childrenIds.length === 0) {
      lines.push(`${indent}<outline text="${textAttr}"${noteAttr} />`);
    } else {
      lines.push(`${indent}<outline text="${textAttr}"${noteAttr}>`);
      for (const cid of n.childrenIds) {
        writeOutline(cid, indentLevel + 1);
      }
      lines.push(`${indent}</outline>`);
    }
  };

  if (root) {
    if (root.childrenIds.length > 0) {
      for (const cid of root.childrenIds) {
        writeOutline(cid, 2);
      }
    } else {
      writeOutline(root.id, 2);
    }
  }

  lines.push('  </body>', '</opml>');
  return lines.join('\n') + '\n';
}

export function importFromOpml(
  opmlXml: string,
  fallbackTitle = 'Imported OPML'
): MindMapDocument {
  const now = Date.now();
  const titleMatch = opmlXml.match(/<title>([\s\S]*?)<\/title>/i);
  const headTitle = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : '';
  const mapTitle = headTitle || fallbackTitle;

  const rootId = generateId('root');
  const nodes: Record<string, MindNode> = {
    [rootId]: {
      id: rootId,
      parentId: null,
      childrenIds: [],
      text: mapTitle,
      shape: 'pill',
    },
  };

  const stack: string[] = [rootId];
  const tagRegex = /<\/outline\s*>|<outline\b([^>]*?)(\/?)>/gi;
  let match: RegExpExecArray | null;

  const parseAttrs = (raw: string): Record<string, string> => {
    const attrs: Record<string, string> = {};
    const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m: RegExpExecArray | null;
    while ((m = attrRe.exec(raw)) !== null) {
      attrs[m[1].toLowerCase()] = decodeXmlEntities(m[2] ?? m[3] ?? '');
    }
    return attrs;
  };

  while ((match = tagRegex.exec(opmlXml)) !== null) {
    const full = match[0];
    if (full.toLowerCase().startsWith('</outline')) {
      if (stack.length > 1) stack.pop();
      continue;
    }

    const attrs = parseAttrs(match[1] || '');
    const selfClosing = match[2] === '/';
    const text = (attrs.text || attrs.title || 'Untitled').trim();
    const note = attrs._note?.trim() || undefined;
    const parentId = stack[stack.length - 1] || rootId;

    const newId = generateId('node');
    nodes[newId] = {
      id: newId,
      parentId,
      childrenIds: [],
      text,
      notes: note,
      shape: 'rect',
    };
    nodes[parentId].childrenIds.push(newId);

    if (!selfClosing) {
      stack.push(newId);
    }
  }

  // If OPML had a single top-level wrapper outline matching the title, unwrap or keep clean
  return {
    id: generateId('map'),
    title: mapTitle,
    createdAt: now,
    updatedAt: now,
    layoutMode: 'mindmap',
    lineStyle: 'tapered',
    rootId,
    nodes,
    crossLinks: [],
  };
}

function escapeCsvCell(value: string): string {
  const needsQuotes = /[",\n\r]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

export function exportTasksToCsv(doc: MindMapDocument): string {
  const rows: string[] = [
    ['Task', 'Branch Path', 'Status', 'Progress', 'Priority', 'Start Date', 'Due Date', 'Tags', 'Notes']
      .map(escapeCsvCell)
      .join(','),
  ];

  const visited = new Set<string>();
  const walk = (nodeId: string, path: string[]) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const n = doc.nodes[nodeId];
    if (!n) return;

    const cleanTitle = n.text.replace(/\r?\n/g, ' ').trim();
    const isTask = Boolean(n.progress || n.priority || n.dueDate || n.startDate);

    if (isTask) {
      const status =
        n.progress === 'done'
          ? 'Done'
          : n.progress === '25' || n.progress === '50' || n.progress === '75'
          ? 'In Progress'
          : n.progress === 'todo'
          ? 'To Do'
          : 'Tracked';
      const pct =
        n.progress === 'done'
          ? '100%'
          : n.progress === 'todo'
          ? '0%'
          : n.progress
          ? `${n.progress}%`
          : '';
      const prio = n.priority ? `P${n.priority}` : '';
      const tags = (n.tags || []).map((t) => `#${t}`).join(' ');
      const notes = (n.notes || '').replace(/\r?\n/g, ' ').trim();
      rows.push(
        [
          cleanTitle,
          path.join(' > '),
          status,
          pct,
          prio,
          n.startDate || '',
          n.dueDate || '',
          tags,
          notes,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    const nextPath = nodeId === doc.rootId ? path : [...path, cleanTitle];
    for (const cid of n.childrenIds) {
      walk(cid, nextPath);
    }
  };

  walk(doc.rootId, []);
  return rows.join('\n') + '\n';
}

export interface HoistBreadcrumb {
  id: string;
  label: string;
}

/**
 * Builds a non-destructive hoisted view of a subtree as the temporary root,
 * alongside clickable breadcrumbs back up to the real map root.
 */
export function buildHoistedDocument(
  doc: MindMapDocument,
  hoistRootId: string | null
): { doc: MindMapDocument; breadcrumbs: HoistBreadcrumb[] } {
  if (!hoistRootId || hoistRootId === doc.rootId || !doc.nodes[hoistRootId]) {
    const rootNode = doc.nodes[doc.rootId];
    return {
      doc,
      breadcrumbs: rootNode
        ? [{ id: doc.rootId, label: rootNode.text.replace(/\r?\n/g, ' ').trim() || doc.title }]
        : [],
    };
  }

  const breadcrumbs: HoistBreadcrumb[] = [];
  const visited = new Set<string>();
  let currId: string | null = hoistRootId;
  while (currId && doc.nodes[currId] && !visited.has(currId)) {
    visited.add(currId);
    const n: MindNode = doc.nodes[currId];
    breadcrumbs.unshift({
      id: currId,
      label: n.text.replace(/\r?\n/g, ' ').trim() || 'Topic',
    });
    currId = n.parentId;
  }

  const subIds = new Set(collectSubtreeIds(doc.nodes, hoistRootId));
  const hoistedNodes: Record<string, MindNode> = {};
  for (const id of subIds) {
    const n = doc.nodes[id];
    if (!n) continue;
    hoistedNodes[id] =
      id === hoistRootId
        ? {
            ...n,
            parentId: null,
            collapsed: false,
            shape: n.shape || 'pill',
          }
        : n;
  }

  const crossLinks = doc.crossLinks.filter(
    (cl) => subIds.has(cl.fromId) && subIds.has(cl.toId)
  );
  const summaryBrackets = (doc.summaryBrackets || []).filter((sb) =>
    subIds.has(sb.parentId)
  );

  return {
    doc: {
      ...doc,
      rootId: hoistRootId,
      nodes: hoistedNodes,
      crossLinks,
      summaryBrackets: summaryBrackets.length > 0 ? summaryBrackets : undefined,
    },
    breadcrumbs,
  };
}

export function batchUpdateNodes(
  doc: MindMapDocument,
  nodeIds: string[],
  patch: Partial<MindNode>
): MindMapDocument {
  if (nodeIds.length === 0) return doc;
  const nextNodes = { ...doc.nodes };
  let changed = false;
  for (const id of nodeIds) {
    const existing = nextNodes[id];
    if (!existing) continue;
    nextNodes[id] = {
      ...existing,
      ...patch,
    };
    changed = true;
  }
  if (!changed) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: nextNodes,
  };
}

export function groupNodesIntoParent(
  doc: MindMapDocument,
  nodeIds: string[],
  groupTitle = 'Group'
): { doc: MindMapDocument; newParentId: string | null } {
  const candidates = Array.from(
    new Set(nodeIds.filter((id) => id !== doc.rootId && Boolean(doc.nodes[id])))
  );
  if (candidates.length === 0) return { doc, newParentId: null };

  // Filter out nodes whose ancestor is also inside candidates to prevent cycles
  const candidateSet = new Set(candidates);
  const topCandidates = candidates.filter((id) => {
    let cur = doc.nodes[id]?.parentId || null;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      if (candidateSet.has(cur)) return false;
      cur = doc.nodes[cur]?.parentId || null;
    }
    return true;
  });
  if (topCandidates.length === 0) return { doc, newParentId: null };

  const first = doc.nodes[topCandidates[0]];
  const sharedParentId = first.parentId && doc.nodes[first.parentId] ? first.parentId : doc.rootId;
  const sharedParent = doc.nodes[sharedParentId];
  if (!sharedParent) return { doc, newParentId: null };

  const firstIdx = Math.max(0, sharedParent.childrenIds.indexOf(topCandidates[0]));
  const newParentId = generateId('node');
  const nextNodes: Record<string, MindNode> = { ...doc.nodes };

  const topSet = new Set(topCandidates);
  // Remove topCandidates from their old parents
  for (const cid of topCandidates) {
    const node = nextNodes[cid];
    if (!node || !node.parentId || !nextNodes[node.parentId]) continue;
    const oldP = nextNodes[node.parentId];
    nextNodes[oldP.id] = {
      ...oldP,
      childrenIds: oldP.childrenIds.filter((x) => !topSet.has(x)),
    };
  }

  // Recompute insertion index after filtering old parent children
  const parentRemaining = nextNodes[sharedParentId].childrenIds;
  const insertIdx = Math.min(firstIdx, parentRemaining.length);
  const nextParentChildren = [...parentRemaining];
  nextParentChildren.splice(insertIdx, 0, newParentId);

  nextNodes[sharedParentId] = {
    ...nextNodes[sharedParentId],
    collapsed: false,
    childrenIds: nextParentChildren,
  };

  nextNodes[newParentId] = {
    id: newParentId,
    parentId: sharedParentId,
    childrenIds: [...topCandidates],
    text: groupTitle.trim() || 'Group',
    shape: 'rect',
    side: sharedParentId === doc.rootId ? first.side : undefined,
    color: sharedParentId === doc.rootId ? first.color || pickBranchColor(insertIdx) : first.color,
  };

  for (const cid of topCandidates) {
    const child = nextNodes[cid];
    if (!child) continue;
    nextNodes[cid] = {
      ...child,
      parentId: newParentId,
      side: undefined,
    };
  }

  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      nodes: nextNodes,
    },
    newParentId,
  };
}

export function addSummaryBracket(
  doc: MindMapDocument,
  parentId: string,
  startIndex: number,
  endIndex: number,
  label = 'Summary'
): { doc: MindMapDocument; bracketId: string | null } {
  const parent = doc.nodes[parentId];
  if (!parent || parent.childrenIds.length === 0) {
    return { doc, bracketId: null };
  }
  const maxIdx = parent.childrenIds.length - 1;
  const s = Math.max(0, Math.min(startIndex, maxIdx));
  const e = Math.max(s, Math.min(endIndex, maxIdx));
  const bracket: SummaryBracket = {
    id: generateId('sum'),
    parentId,
    startIndex: s,
    endIndex: e,
    label: label.trim() || 'Summary',
  };
  return {
    doc: {
      ...doc,
      updatedAt: Date.now(),
      summaryBrackets: [...(doc.summaryBrackets || []), bracket],
    },
    bracketId: bracket.id,
  };
}

export function updateSummaryBracket(
  doc: MindMapDocument,
  bracketId: string,
  patch: Partial<Omit<SummaryBracket, 'id' | 'parentId'>>
): MindMapDocument {
  const list = doc.summaryBrackets || [];
  if (!list.some((sb) => sb.id === bracketId)) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    summaryBrackets: list.map((sb) =>
      sb.id === bracketId ? { ...sb, ...patch } : sb
    ),
  };
}

export function deleteSummaryBracket(
  doc: MindMapDocument,
  bracketId: string
): MindMapDocument {
  const list = doc.summaryBrackets || [];
  const next = list.filter((sb) => sb.id !== bracketId);
  if (next.length === list.length) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    summaryBrackets: next.length > 0 ? next : undefined,
  };
}

export function computeAutoRollupProgress(
  nodes: Record<string, MindNode>,
  nodeId: string
): ProgressState | undefined {
  const rollup = computeSubtreeProgress(nodes, nodeId);
  if (!rollup) return undefined;
  const pct = rollup.percent;
  if (pct >= 100) return 'done';
  if (pct >= 65) return '75';
  if (pct >= 40) return '50';
  if (pct >= 15) return '25';
  return 'todo';
}

export function getEffectiveNodeProgress(
  doc: MindMapDocument,
  nodeId: string
): ProgressState | undefined {
  const node = doc.nodes[nodeId];
  if (!node) return undefined;
  if (doc.autoRollupProgress && node.childrenIds.length > 0) {
    const computed = computeAutoRollupProgress(doc.nodes, nodeId);
    if (computed) return computed;
  }
  return node.progress;
}

export interface DueStatusInfo {
  label: string;
  tone: 'overdue' | 'today' | 'soon' | 'normal' | 'done';
  daysDiff: number;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDueStatus(
  dueDate: string,
  progress?: ProgressState,
  referenceDateIso = getTodayIsoDate()
): DueStatusInfo {
  const parseUtc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
  };
  const diffDays = Math.round(
    (parseUtc(dueDate) - parseUtc(referenceDateIso)) / (24 * 60 * 60 * 1000)
  );
  const shortMonth = new Date(parseUtc(dueDate)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  if (progress === 'done') {
    return { label: shortMonth, tone: 'done', daysDiff: diffDays };
  }
  if (diffDays < 0) {
    return {
      label: `${Math.abs(diffDays)}d overdue`,
      tone: 'overdue',
      daysDiff: diffDays,
    };
  }
  if (diffDays === 0) {
    return { label: 'Today', tone: 'today', daysDiff: 0 };
  }
  if (diffDays <= 3) {
    return {
      label: diffDays === 1 ? 'Tomorrow' : `In ${diffDays}d`,
      tone: 'soon',
      daysDiff: diffDays,
    };
  }
  return { label: shortMonth, tone: 'normal', daysDiff: diffDays };
}

export interface TimelineTaskItem {
  node: MindNode;
  branchColor: string;
  pathLabels: string[];
  dueStatus: DueStatusInfo | null;
  bucket: 'overdue' | 'today' | 'upcoming' | 'done' | 'undated';
}

export function collectTimelineTasks(
  doc: MindMapDocument,
  referenceDateIso = getTodayIsoDate()
): TimelineTaskItem[] {
  const out: TimelineTaskItem[] = [];
  const visited = new Set<string>();

  const walk = (nodeId: string, path: string[]) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const n = doc.nodes[nodeId];
    if (!n) return;

    const cleanTitle = n.text.replace(/\r?\n/g, ' ').trim();
    const isTrackable = Boolean(
      n.dueDate || n.startDate || n.progress || n.priority
    );
    if (isTrackable) {
      const dueStatus = n.dueDate
        ? formatDueStatus(n.dueDate, n.progress, referenceDateIso)
        : null;
      let bucket: TimelineTaskItem['bucket'] = 'undated';
      if (n.progress === 'done') {
        bucket = 'done';
      } else if (dueStatus) {
        if (dueStatus.tone === 'overdue') bucket = 'overdue';
        else if (dueStatus.tone === 'today') bucket = 'today';
        else bucket = 'upcoming';
      }
      out.push({
        node: n,
        branchColor: resolveBranchColor(doc, nodeId),
        pathLabels: path,
        dueStatus,
        bucket,
      });
    }

    const nextPath = nodeId === doc.rootId ? path : [...path, cleanTitle];
    for (const cid of n.childrenIds) {
      walk(cid, nextPath);
    }
  };

  walk(doc.rootId, []);

  return out.sort((a, b) => {
    const rank = { overdue: 0, today: 1, upcoming: 2, undated: 3, done: 4 };
    const rDiff = rank[a.bucket] - rank[b.bucket];
    if (rDiff !== 0) return rDiff;
    if (a.node.dueDate && b.node.dueDate) {
      return a.node.dueDate.localeCompare(b.node.dueDate);
    }
    if (a.node.dueDate) return -1;
    if (b.node.dueDate) return 1;
    return (a.node.priority || 9) - (b.node.priority || 9);
  });
}

export function computeNodeChecklistStats(text: string): {
  total: number;
  done: number;
} {
  const lines = (text || '').split('\n');
  let total = 0;
  let done = 0;
  for (const line of lines) {
    const match = line.match(/^\s*(?:-\s*)?\[([ xX])\]\s+/);
    if (match) {
      total++;
      if (match[1].toLowerCase() === 'x') done++;
    }
  }
  return { total, done };
}

export function toggleNodeTextCheckbox(
  doc: MindMapDocument,
  nodeId: string,
  lineIndex: number
): MindMapDocument {
  const node = doc.nodes[nodeId];
  if (!node) return doc;
  const nextText = toggleMarkdownCheckboxAtLine(node.text || '', lineIndex);
  if (nextText === node.text) return doc;

  const stats = computeNodeChecklistStats(nextText);
  let nextProgress = node.progress;
  if (stats.total > 0) {
    const ratio = stats.done / stats.total;
    if (ratio >= 1) nextProgress = 'done';
    else if (ratio >= 0.7) nextProgress = '75';
    else if (ratio >= 0.4) nextProgress = '50';
    else if (ratio > 0) nextProgress = '25';
    else if (node.progress) nextProgress = 'todo';
  }
  return updateNode(doc, nodeId, { text: nextText, progress: nextProgress });
}

export function countPinnedNodes(doc: MindMapDocument): number {
  let count = 0;
  for (const n of Object.values(doc.nodes)) {
    if ((n.dx && Math.abs(n.dx) >= 1) || (n.dy && Math.abs(n.dy) >= 1)) {
      count++;
    }
  }
  return count;
}

export function resetAllNodeOffsets(doc: MindMapDocument): MindMapDocument {
  const nextNodes: Record<string, MindNode> = {};
  let changed = false;
  for (const [id, n] of Object.entries(doc.nodes)) {
    if (n.dx !== undefined || n.dy !== undefined) {
      const rest = { ...n };
      delete rest.dx;
      delete rest.dy;
      nextNodes[id] = rest;
      changed = true;
    } else {
      nextNodes[id] = n;
    }
  }
  if (!changed) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    nodes: nextNodes,
  };
}

export interface SnapshotDiffEntry {
  nodeId: string;
  title: string;
  kind: 'added' | 'removed' | 'modified';
  changes: string[];
}

export interface SnapshotDiffResult {
  added: SnapshotDiffEntry[];
  removed: SnapshotDiffEntry[];
  modified: SnapshotDiffEntry[];
}

export function computeSnapshotDiff(
  snapshotDoc: MindMapDocument,
  currentDoc: MindMapDocument
): SnapshotDiffResult {
  const added: SnapshotDiffEntry[] = [];
  const removed: SnapshotDiffEntry[] = [];
  const modified: SnapshotDiffEntry[] = [];

  for (const [id, cur] of Object.entries(currentDoc.nodes)) {
    const prev = snapshotDoc.nodes[id];
    const cleanTitle = cur.text.replace(/\r?\n/g, ' ').trim() || 'Untitled';
    if (!prev) {
      added.push({
        nodeId: id,
        title: cleanTitle,
        kind: 'added',
        changes: ['Added topic'],
      });
      continue;
    }

    const changes: string[] = [];
    if (prev.text !== cur.text) changes.push('Text edited');
    if ((prev.notes || '') !== (cur.notes || '')) changes.push('Notes updated');
    if (prev.progress !== cur.progress) {
      changes.push(`Status: ${prev.progress || 'none'} → ${cur.progress || 'none'}`);
    }
    if (prev.priority !== cur.priority) {
      changes.push(
        `Priority: ${prev.priority ? `P${prev.priority}` : 'none'} → ${
          cur.priority ? `P${cur.priority}` : 'none'
        }`
      );
    }
    if ((prev.dueDate || '') !== (cur.dueDate || '')) {
      changes.push('Due date changed');
    }
    if (prev.parentId !== cur.parentId) changes.push('Moved parent');
    if (
      JSON.stringify(prev.tags || []) !== JSON.stringify(cur.tags || [])
    ) {
      changes.push('Tags updated');
    }
    if (prev.color !== cur.color || prev.shape !== cur.shape) {
      changes.push('Style updated');
    }
    if (changes.length > 0) {
      modified.push({
        nodeId: id,
        title: cleanTitle,
        kind: 'modified',
        changes,
      });
    }
  }

  for (const [id, prev] of Object.entries(snapshotDoc.nodes)) {
    if (!currentDoc.nodes[id]) {
      removed.push({
        nodeId: id,
        title: prev.text.replace(/\r?\n/g, ' ').trim() || 'Untitled',
        kind: 'removed',
        changes: ['Removed topic'],
      });
    }
  }

  return { added, removed, modified };
}

export function formatAudioDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes deterministic outline/hierarchy numbers ("1", "1.1", "1.1.2", ...).
 * Root receives '' so branch topics start cleanly at 1, 2, 3...
 */
export function computeHierarchyNumbers(doc: MindMapDocument): Record<string, string> {
  const result: Record<string, string> = {};
  const root = doc.nodes[doc.rootId];
  if (!root) return result;
  result[root.id] = '';

  const walk = (nodeId: string, prefix: string, depth: number) => {
    const node = doc.nodes[nodeId];
    if (!node) return;
    node.childrenIds.forEach((cid, idx) => {
      if (!doc.nodes[cid]) return;
      const num = depth === 0 ? `${idx + 1}` : `${prefix}.${idx + 1}`;
      result[cid] = num;
      walk(cid, num, depth + 1);
    });
  };

  walk(doc.rootId, '', 0);
  return result;
}

export function addSketchStroke(
  doc: MindMapDocument,
  stroke: Omit<SketchStroke, 'id'> & { id?: string }
): MindMapDocument {
  if (!stroke.points || stroke.points.length === 0) return doc;
  const cleanStroke: SketchStroke = {
    id: stroke.id || generateId('ink'),
    tool: stroke.tool,
    color: stroke.color,
    width: Math.max(1, Math.min(48, stroke.width)),
    opacity: stroke.opacity,
    points: stroke.points.map((pt) => ({
      x: Number(pt.x.toFixed(1)),
      y: Number(pt.y.toFixed(1)),
    })),
  };
  return {
    ...doc,
    updatedAt: Date.now(),
    sketches: [...(doc.sketches || []), cleanStroke],
  };
}

export function undoLastSketchStroke(doc: MindMapDocument): MindMapDocument {
  const existing = doc.sketches || [];
  if (existing.length === 0) return doc;
  const next = existing.slice(0, -1);
  return {
    ...doc,
    updatedAt: Date.now(),
    sketches: next.length > 0 ? next : undefined,
  };
}

export function clearSketchStrokes(doc: MindMapDocument): MindMapDocument {
  if (!doc.sketches || doc.sketches.length === 0) return doc;
  return {
    ...doc,
    updatedAt: Date.now(),
    sketches: undefined,
  };
}

export interface FlashcardItem {
  id: string;
  nodeId: string;
  prompt: string;
  breadcrumbs: string[];
  answers: string[];
  notes?: string;
}

/**
 * Converts a whole map or branch subtree into Active Recall flashcards.
 * Each parent topic with children (or notes) becomes a flashcard where its children act as the recall answer list.
 */
export function buildFlashcardDeck(
  doc: MindMapDocument,
  scopeRootId?: string
): FlashcardItem[] {
  const startId =
    scopeRootId && doc.nodes[scopeRootId] ? scopeRootId : doc.rootId;
  const cards: FlashcardItem[] = [];

  const getBreadcrumbs = (nodeId: string): string[] => {
    const chain: string[] = [];
    let cur = doc.nodes[nodeId]?.parentId || null;
    while (cur && doc.nodes[cur]) {
      chain.unshift(doc.nodes[cur].text.replace(/\r?\n/g, ' ').trim());
      cur = doc.nodes[cur].parentId;
    }
    return chain;
  };

  const visited = new Set<string>();
  const walk = (nodeId: string) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const node = doc.nodes[nodeId];
    if (!node) return;

    const childTexts = node.childrenIds
      .map((cid) => doc.nodes[cid])
      .filter(Boolean)
      .map((c) => c.text.replace(/\r?\n/g, ' ').trim())
      .filter(Boolean);

    if (childTexts.length > 0 || (node.notes && node.notes.trim().length > 0)) {
      cards.push({
        id: `fc_${node.id}`,
        nodeId: node.id,
        prompt: node.text.replace(/\r?\n/g, ' ').trim() || 'Untitled Topic',
        breadcrumbs: getBreadcrumbs(node.id),
        answers:
          childTexts.length > 0
            ? childTexts
            : [node.notes?.trim() || ''],
        notes: node.notes?.trim() || undefined,
      });
    }

    for (const cid of node.childrenIds) {
      walk(cid);
    }
  };

  walk(startId);
  return cards;
}

/**
 * Exports mindmap hierarchy to valid Mermaid `mindmap` diagram syntax.
 */
export function exportToMermaid(doc: MindMapDocument): string {
  const root = doc.nodes[doc.rootId];
  if (!root) return 'mindmap\n  root((Empty))';

  const sanitize = (txt: string) =>
    txt
      .replace(/\r?\n/g, ' ')
      .replace(/[()[\]{}"]/g, "'")
      .replace(/\s+/g, ' ')
      .trim() || 'Untitled';

  const lines: string[] = ['mindmap'];
  lines.push(`  root((${sanitize(root.text)}))`);

  const walk = (nodeId: string, depth: number) => {
    const node = doc.nodes[nodeId];
    if (!node) return;
    const indent = '  '.repeat(depth + 1);
    for (const cid of node.childrenIds) {
      const child = doc.nodes[cid];
      if (!child) continue;
      lines.push(`${indent}${sanitize(child.text)}`);
      walk(cid, depth + 1);
    }
  };

  walk(doc.rootId, 1);
  return `${lines.join('\n')}\n`;
}





