import {
  LayoutBoundary,
  LayoutBranch,
  LayoutDensity,
  LayoutResult,
  LineStyle,
  MindMapDocument,
  MindNode,
  NodeSize,
  PositionedNode,
} from '../types/mindmap';
import { countDescendants, resolveBranchColor } from './treeOps';

const H_GAP = 56;
const V_GAP = 18;
const ORG_H_GAP = 26;
const ORG_V_GAP = 54;
const BOUNDARY_PAD_X = 20;
const BOUNDARY_PAD_Y = 16;

/**
 * Deterministic text/badge-aware fallback size estimator (used both for pure layout tests
 * and before DOM measurements arrive).
 */
export function estimateNodeSize(node: MindNode, depth: number): NodeSize {
  const isRoot = depth === 0;
  const maxWidth = isRoot ? 270 : 240;
  const minWidth = isRoot ? 132 : 84;
  const charWidth = isRoot ? 8.8 : 7.8;
  const padX = isRoot ? 44 : 30;
  const padY = isRoot ? 24 : 16;
  const lineHeight = isRoot ? 22 : 19;

  // Strip lightweight markdown syntax when estimating rendered text width
  const cleanText = (node.text || ' ').replace(/\*\*|\*|`/g, '');
  const rawLines = cleanText.split('\n');
  let longestLinePx = 0;
  let totalWrappedLines = 0;

  const usableMaxWidth = maxWidth - padX;
  for (const rawLine of rawLines) {
    const linePx = Math.max(18, rawLine.length * charWidth);
    longestLinePx = Math.max(longestLinePx, Math.min(usableMaxWidth, linePx));
    const wraps = Math.max(1, Math.ceil(linePx / usableMaxWidth));
    totalWrappedLines += wraps;
  }

  let extraBadgeWidth = 0;
  if (node.emoji) extraBadgeWidth += 22;
  if (node.priority) extraBadgeWidth += 28;
  if (node.progress) extraBadgeWidth += 22;
  else if (node.childrenIds.length > 0) extraBadgeWidth += 34;
  if (node.marker) extraBadgeWidth += 20;
  if (node.notes?.trim()) extraBadgeWidth += 18;
  if (node.hyperlink?.trim()) extraBadgeWidth += 18;

  const width = Math.max(
    minWidth,
    Math.min(maxWidth + 40, Math.ceil(longestLinePx + padX + extraBadgeWidth))
  );
  let height = Math.max(isRoot ? 48 : 36, totalWrappedLines * lineHeight + padY);
  if (node.image) {
    height += 116;
  }
  if (node.tags && node.tags.length > 0) {
    height += 18;
  }
  if (node.shape === 'diamond') {
    height += 16;
  }
  return { width, height };
}

function getNodeSize(
  node: MindNode,
  depth: number,
  measuredSizes?: Record<string, NodeSize>
): NodeSize {
  if (measuredSizes && measuredSizes[node.id]) {
    return measuredSizes[node.id];
  }
  return estimateNodeSize(node, depth);
}

function buildHorizontalBranchPath(
  parent: PositionedNode,
  child: PositionedNode,
  side: 'left' | 'right',
  lineStyle: LineStyle
): { pathD: string; isTapered: boolean } {
  const startX = side === 'right' ? parent.x + parent.width : parent.x;
  const startY =
    parent.node.shape === 'underline' && parent.depth > 0
      ? parent.y + parent.height
      : parent.cy;

  const endX = side === 'right' ? child.x : child.x + child.width;
  const endY =
    child.node.shape === 'underline' ? child.y + child.height : child.cy;

  if (lineStyle === 'orthogonal') {
    const midX = startX + (endX - startX) * 0.5;
    const r = Math.min(10, Math.abs(endY - startY) / 2, Math.abs(midX - startX));
    if (Math.abs(endY - startY) < 2 || r < 2) {
      return {
        pathD: `M ${startX} ${startY} L ${midX} ${startY} L ${midX} ${endY} L ${endX} ${endY}`,
        isTapered: false,
      };
    }
    const dirY = endY > startY ? 1 : -1;
    const dirX = side === 'right' ? 1 : -1;
    return {
      pathD: [
        `M ${startX} ${startY}`,
        `L ${midX - dirX * r} ${startY}`,
        `Q ${midX} ${startY} ${midX} ${startY + dirY * r}`,
        `L ${midX} ${endY - dirY * r}`,
        `Q ${midX} ${endY} ${midX + dirX * r} ${endY}`,
        `L ${endX} ${endY}`,
      ].join(' '),
      isTapered: false,
    };
  }

  const dx = Math.abs(endX - startX);
  const c1x = side === 'right' ? startX + dx * 0.48 : startX - dx * 0.48;
  const c2x = side === 'right' ? endX - dx * 0.48 : endX + dx * 0.48;

  if (lineStyle === 'tapered' && parent.depth <= 1) {
    const startHalf = parent.depth === 0 ? 4.2 : 2.6;
    const endHalf = 1.0;
    const topPath = `M ${startX} ${startY - startHalf} C ${c1x} ${
      startY - startHalf * 0.65
    }, ${c2x} ${endY - endHalf}, ${endX} ${endY - endHalf}`;
    const bottomPath = `L ${endX} ${endY + endHalf} C ${c2x} ${
      endY + endHalf
    }, ${c1x} ${startY + startHalf * 0.65}, ${startX} ${
      startY + startHalf
    } Z`;
    return {
      pathD: `${topPath} ${bottomPath}`,
      isTapered: true,
    };
  }

  return {
    pathD: `M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`,
    isTapered: false,
  };
}

function buildOrgBranchPath(
  parent: PositionedNode,
  child: PositionedNode,
  lineStyle: LineStyle
): { pathD: string; isTapered: boolean } {
  const startX = parent.cx;
  const startY = parent.y + parent.height;
  const endX = child.cx;
  const endY = child.y;

  if (lineStyle === 'orthogonal') {
    const midY = startY + (endY - startY) * 0.5;
    const r = Math.min(8, Math.abs(endX - startX) / 2, Math.abs(midY - startY));
    if (Math.abs(endX - startX) < 2 || r < 2) {
      return {
        pathD: `M ${startX} ${startY} L ${startX} ${midY} L ${endX} ${midY} L ${endX} ${endY}`,
        isTapered: false,
      };
    }
    const dirX = endX > startX ? 1 : -1;
    return {
      pathD: [
        `M ${startX} ${startY}`,
        `L ${startX} ${midY - r}`,
        `Q ${startX} ${midY} ${startX + dirX * r} ${midY}`,
        `L ${endX - dirX * r} ${midY}`,
        `Q ${endX} ${midY} ${endX} ${midY + r}`,
        `L ${endX} ${endY}`,
      ].join(' '),
      isTapered: false,
    };
  }

  const dy = Math.abs(endY - startY);
  const c1y = startY + dy * 0.5;
  const c2y = endY - dy * 0.5;
  return {
    pathD: `M ${startX} ${startY} C ${startX} ${c1y}, ${endX} ${c2y}, ${endX} ${endY}`,
    isTapered: false,
  };
}

export function computeMindMapLayout(
  doc: MindMapDocument,
  measuredSizes?: Record<string, NodeSize>,
  density: LayoutDensity = 'normal'
): LayoutResult {
  const gapScale = density === 'compact' ? 0.72 : density === 'spacious' ? 1.42 : 1;
  const hGap = Math.round(H_GAP * gapScale);
  const vGap = Math.round(V_GAP * gapScale);
  const orgHGap = Math.round(ORG_H_GAP * gapScale);
  const orgVGap = Math.round(ORG_V_GAP * gapScale);

  const root = doc.nodes[doc.rootId];
  if (!root) {
    return {
      positionedNodes: {},
      orderedNodeIds: [],
      branches: [],
      boundaries: [],
      bounds: { minX: -200, minY: -200, maxX: 200, maxY: 200, width: 400, height: 400 },
    };
  }

  const positionedNodes: Record<string, PositionedNode> = {};
  const orderedNodeIds: string[] = [];
  const branches: LayoutBranch[] = [];
  const boundaries: LayoutBoundary[] = [];
  const subtreeHeightCache = new Map<string, number>();
  const subtreeWidthCache = new Map<string, number>();

  const getBoundaryExtraPad = (node: MindNode): number => {
    if (!node.boundary?.enabled) return 0;
    return node.boundary.label?.trim() ? 38 : 22;
  };

  const measureSubtreeHeight = (nodeId: string, depth: number): number => {
    const key = `${nodeId}:${depth}`;
    if (subtreeHeightCache.has(key)) return subtreeHeightCache.get(key)!;
    const node = doc.nodes[nodeId];
    if (!node) return 0;
    const size = getNodeSize(node, depth, measuredSizes);
    const boundaryPad = getBoundaryExtraPad(node);

    if (node.collapsed || node.childrenIds.length === 0) {
      const h = size.height + boundaryPad;
      subtreeHeightCache.set(key, h);
      return h;
    }

    let childrenSum = 0;
    node.childrenIds.forEach((cid, idx) => {
      childrenSum += measureSubtreeHeight(cid, depth + 1);
      if (idx > 0) childrenSum += vGap;
    });

    const total = Math.max(size.height, childrenSum) + boundaryPad;
    subtreeHeightCache.set(key, total);
    return total;
  };

  const measureSubtreeWidth = (nodeId: string, depth: number): number => {
    const key = `${nodeId}:${depth}`;
    if (subtreeWidthCache.has(key)) return subtreeWidthCache.get(key)!;
    const node = doc.nodes[nodeId];
    if (!node) return 0;
    const size = getNodeSize(node, depth, measuredSizes);
    const boundaryPad = node.boundary?.enabled ? BOUNDARY_PAD_X * 1.4 : 0;

    if (node.collapsed || node.childrenIds.length === 0) {
      const w = size.width + boundaryPad;
      subtreeWidthCache.set(key, w);
      return w;
    }

    let childrenSum = 0;
    node.childrenIds.forEach((cid, idx) => {
      childrenSum += measureSubtreeWidth(cid, depth + 1);
      if (idx > 0) childrenSum += orgHGap;
    });

    const total = Math.max(size.width, childrenSum) + boundaryPad;
    subtreeWidthCache.set(key, total);
    return total;
  };

  const rootSize = getNodeSize(root, 0, measuredSizes);
  const rootPos: PositionedNode = {
    node: root,
    x: -rootSize.width / 2,
    y: -rootSize.height / 2,
    cx: 0,
    cy: 0,
    width: rootSize.width,
    height: rootSize.height,
    depth: 0,
    side: 'center',
    branchColor: resolveBranchColor(doc, root.id),
    hiddenDescendantCount: 0,
  };
  positionedNodes[root.id] = rootPos;
  orderedNodeIds.push(root.id);

  const placeHorizontalSubtree = (
    nodeId: string,
    depth: number,
    side: 'left' | 'right',
    edgeX: number,
    centerY: number,
    parentPos: PositionedNode
  ) => {
    const node = doc.nodes[nodeId];
    if (!node) return;
    const size = getNodeSize(node, depth, measuredSizes);
    const x = side === 'right' ? edgeX : edgeX - size.width;
    const y = centerY - size.height / 2;
    const branchColor = resolveBranchColor(doc, node.id);

    const pos: PositionedNode = {
      node,
      x,
      y,
      cx: x + size.width / 2,
      cy: centerY,
      width: size.width,
      height: size.height,
      depth,
      side,
      branchColor,
      hiddenDescendantCount: node.collapsed
        ? countDescendants(doc.nodes, node.id)
        : 0,
    };
    positionedNodes[node.id] = pos;
    orderedNodeIds.push(node.id);

    const { pathD, isTapered } = buildHorizontalBranchPath(
      parentPos,
      pos,
      side,
      doc.lineStyle
    );
    branches.push({
      id: `${parentPos.node.id}->${pos.node.id}`,
      fromId: parentPos.node.id,
      toId: pos.node.id,
      color: branchColor,
      depth,
      pathD,
      isTapered,
    });

    if (!node.collapsed && node.childrenIds.length > 0) {
      const childHeights = node.childrenIds.map((cid) =>
        measureSubtreeHeight(cid, depth + 1)
      );
      const totalChildrenH =
        childHeights.reduce((a, b) => a + b, 0) +
        vGap * Math.max(0, childHeights.length - 1);

      let cursorY = centerY - totalChildrenH / 2;
      const nextEdgeX = side === 'right' ? x + size.width + hGap : x - hGap;

      node.childrenIds.forEach((cid, i) => {
        const ch = childHeights[i];
        placeHorizontalSubtree(
          cid,
          depth + 1,
          side,
          nextEdgeX,
          cursorY + ch / 2,
          pos
        );
        cursorY += ch + vGap;
      });
    }
  };

  const placeOrgSubtree = (
    nodeId: string,
    depth: number,
    centerX: number,
    topY: number,
    parentPos: PositionedNode
  ) => {
    const node = doc.nodes[nodeId];
    if (!node) return;
    const size = getNodeSize(node, depth, measuredSizes);
    const x = centerX - size.width / 2;
    const y = topY;
    const branchColor = resolveBranchColor(doc, node.id);

    const pos: PositionedNode = {
      node,
      x,
      y,
      cx: centerX,
      cy: y + size.height / 2,
      width: size.width,
      height: size.height,
      depth,
      side: 'down',
      branchColor,
      hiddenDescendantCount: node.collapsed
        ? countDescendants(doc.nodes, node.id)
        : 0,
    };
    positionedNodes[node.id] = pos;
    orderedNodeIds.push(node.id);

    const { pathD, isTapered } = buildOrgBranchPath(parentPos, pos, doc.lineStyle);
    branches.push({
      id: `${parentPos.node.id}->${pos.node.id}`,
      fromId: parentPos.node.id,
      toId: pos.node.id,
      color: branchColor,
      depth,
      pathD,
      isTapered,
    });

    if (!node.collapsed && node.childrenIds.length > 0) {
      const childWidths = node.childrenIds.map((cid) =>
        measureSubtreeWidth(cid, depth + 1)
      );
      const totalW =
        childWidths.reduce((a, b) => a + b, 0) +
        orgHGap * Math.max(0, childWidths.length - 1);

      let cursorX = centerX - totalW / 2;
      const nextTopY = y + size.height + orgVGap;

      node.childrenIds.forEach((cid, i) => {
        const cw = childWidths[i];
        placeOrgSubtree(cid, depth + 1, cursorX + cw / 2, nextTopY, pos);
        cursorX += cw + orgHGap;
      });
    }
  };

  if (doc.layoutMode === 'org') {
    const childWidths = root.childrenIds.map((cid) => measureSubtreeWidth(cid, 1));
    const totalW =
      childWidths.reduce((a, b) => a + b, 0) +
      orgHGap * Math.max(0, childWidths.length - 1);
    let cursorX = -totalW / 2;
    const nextTopY = rootPos.y + rootPos.height + orgVGap;
    root.childrenIds.forEach((cid, i) => {
      const cw = childWidths[i];
      placeOrgSubtree(cid, 1, cursorX + cw / 2, nextTopY, rootPos);
      cursorX += cw + orgHGap;
    });
  } else if (doc.layoutMode === 'logic-right' || doc.layoutMode === 'logic-left') {
    const side: 'left' | 'right' =
      doc.layoutMode === 'logic-right' ? 'right' : 'left';
    const childHeights = root.childrenIds.map((cid) =>
      measureSubtreeHeight(cid, 1)
    );
    const totalH =
      childHeights.reduce((a, b) => a + b, 0) +
      vGap * Math.max(0, childHeights.length - 1);
    let cursorY = -totalH / 2;
    const nextEdgeX =
      side === 'right' ? rootPos.x + rootPos.width + hGap : rootPos.x - hGap;

    root.childrenIds.forEach((cid, i) => {
      const ch = childHeights[i];
      placeHorizontalSubtree(
        cid,
        1,
        side,
        nextEdgeX,
        cursorY + ch / 2,
        rootPos
      );
      cursorY += ch + vGap;
    });
  } else {
    // Balanced bidirectional Mind Map
    const rightIds: string[] = [];
    const leftIds: string[] = [];
    let rightWeight = 0;
    let leftWeight = 0;

    root.childrenIds.forEach((cid, idx) => {
      const child = doc.nodes[cid];
      if (!child) return;
      const h = measureSubtreeHeight(cid, 1);
      if (child.side === 'right') {
        rightIds.push(cid);
        rightWeight += h;
      } else if (child.side === 'left') {
        leftIds.push(cid);
        leftWeight += h;
      } else if (rightWeight <= leftWeight || (idx === 0 && rightIds.length === 0)) {
        rightIds.push(cid);
        rightWeight += h;
      } else {
        leftIds.push(cid);
        leftWeight += h;
      }
    });

    const placeSide = (ids: string[], side: 'left' | 'right') => {
      if (ids.length === 0) return;
      const heights = ids.map((id) => measureSubtreeHeight(id, 1));
      const totalH =
        heights.reduce((a, b) => a + b, 0) +
        vGap * Math.max(0, heights.length - 1);
      let cursorY = -totalH / 2;
      const edgeX =
        side === 'right'
          ? rootPos.x + rootPos.width + hGap
          : rootPos.x - hGap;

      ids.forEach((id, i) => {
        const ch = heights[i];
        placeHorizontalSubtree(id, 1, side, edgeX, cursorY + ch / 2, rootPos);
        cursorY += ch + vGap;
      });
    };

    placeSide(rightIds, 'right');
    placeSide(leftIds, 'left');
  }

  // Compute Subtree Boundaries for visible nodes with boundary.enabled
  const collectVisibleSubtree = (nodeId: string, out: PositionedNode[]) => {
    const p = positionedNodes[nodeId];
    if (!p) return;
    out.push(p);
    if (!p.node.collapsed) {
      for (const cid of p.node.childrenIds) {
        collectVisibleSubtree(cid, out);
      }
    }
  };

  for (const id of orderedNodeIds) {
    const p = positionedNodes[id];
    if (!p.node.boundary?.enabled) continue;
    const sub: PositionedNode[] = [];
    collectVisibleSubtree(id, sub);
    if (sub.length === 0) continue;

    let bMinX = Infinity;
    let bMinY = Infinity;
    let bMaxX = -Infinity;
    let bMaxY = -Infinity;
    for (const sp of sub) {
      bMinX = Math.min(bMinX, sp.x);
      bMinY = Math.min(bMinY, sp.y);
      bMaxX = Math.max(bMaxX, sp.x + sp.width);
      bMaxY = Math.max(bMaxY, sp.y + sp.height);
    }

    const trimmedLabel = p.node.boundary.label?.trim() || '';
    const labelTopExtra = trimmedLabel ? 24 : 0;
    const labelMinWidth = trimmedLabel ? trimmedLabel.length * 7 + 32 : 0;
    boundaries.push({
      nodeId: id,
      label: p.node.boundary.label,
      color: p.node.boundary.color || p.branchColor,
      x: bMinX - BOUNDARY_PAD_X,
      y: bMinY - BOUNDARY_PAD_Y - labelTopExtra,
      width: Math.max(bMaxX - bMinX + BOUNDARY_PAD_X * 2, labelMinWidth),
      height: bMaxY - bMinY + BOUNDARY_PAD_Y * 2 + labelTopExtra,
    });
  }

  // Compute global bounds across positioned nodes and boundaries
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const p of Object.values(positionedNodes)) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + p.width);
    maxY = Math.max(maxY, p.y + p.height);
  }
  for (const b of boundaries) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }

  if (!Number.isFinite(minX)) {
    minX = -200;
    minY = -200;
    maxX = 200;
    maxY = 200;
  }

  return {
    positionedNodes,
    orderedNodeIds,
    branches,
    boundaries,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    },
  };
}
