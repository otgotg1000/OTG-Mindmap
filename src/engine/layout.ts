import {
  LayoutBoundary,
  LayoutBranch,
  LayoutDensity,
  LayoutResult,
  LayoutSummaryBracket,
  LineStyle,
  MindMapDocument,
  MindNode,
  NodeSize,
  PositionedNode,
} from '../types/mindmap';
import { countDescendants, resolveBranchColor } from './treeOps';
import { stripMathSyntax } from './mathRender';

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
  const fontScale =
    node.fontSize === 'lg' ? 1.18 : node.fontSize === 'sm' ? 0.9 : 1;
  const maxWidth = (isRoot ? 270 : 240) * (fontScale > 1 ? 1.1 : 1);
  const minWidth = (isRoot ? 132 : 84) * (fontScale < 1 ? 0.92 : 1);
  const charWidth = (isRoot ? 8.8 : 7.8) * fontScale;
  const padX = isRoot ? 44 : 30;
  const padY = isRoot ? 24 : 16;
  const lineHeight = (isRoot ? 22 : 19) * fontScale;

  // Strip lightweight markdown, LaTeX math wrappers & inline checklist syntax when estimating width
  const hasCheckboxes = /^\s*(?:-\s*)?\[[ xX]\]\s+/m.test(node.text || '');
  const cleanText = stripMathSyntax(
    (node.text || ' ').replace(/^\s*(?:-\s*)?\[[ xX]\]\s+/gm, '')
  ).replace(/\*\*|\*|`/g, '');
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

  let extraBadgeWidth = hasCheckboxes ? 22 : 0;
  if (node.emoji) extraBadgeWidth += 22;
  if (node.priority) extraBadgeWidth += 28;
  if (node.progress) extraBadgeWidth += 22;
  else if (node.childrenIds.length > 0) extraBadgeWidth += 34;
  if (node.marker) extraBadgeWidth += 20;
  if (node.notes?.trim()) extraBadgeWidth += 18;
  if (node.audioNote) extraBadgeWidth += 18;
  if (node.hyperlink?.trim()) extraBadgeWidth += 18;
  if (node.linkedMapId) extraBadgeWidth += 18;

  const width = Math.max(
    minWidth,
    Math.min(maxWidth + 44, Math.ceil(longestLinePx + padX + extraBadgeWidth))
  );
  let height = Math.max(isRoot ? 48 : 36, Math.ceil(totalWrappedLines * lineHeight + padY));
  if (node.image) {
    height += 116;
  }
  if ((node.tags && node.tags.length > 0) || node.dueDate) {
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
      summaryBrackets: [],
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
  } else if (doc.layoutMode === 'fishbone') {
    // Ishikawa / Fishbone layout: Root on right head, central spine extending left,
    // alternating diagonal ribs above and below with collision-free horizontal sub-ribs.
    const rootRightX = rootPos.x;
    const spineRootColor = resolveBranchColor(doc, root.id);

    const measureSubtreeMaxWidth = (nodeId: string, depth: number): number => {
      const n = doc.nodes[nodeId];
      if (!n) return 0;
      const sz = getNodeSize(n, depth, measuredSizes);
      if (n.collapsed || n.childrenIds.length === 0) return sz.width;
      let maxChildW = 0;
      for (const cid of n.childrenIds) {
        maxChildW = Math.max(maxChildW, measureSubtreeMaxWidth(cid, depth + 1));
      }
      return sz.width + hGap + maxChildW;
    };

    const topIds: string[] = [];
    const bottomIds: string[] = [];
    root.childrenIds.forEach((cid, idx) => {
      if (idx % 2 === 0) topIds.push(cid);
      else bottomIds.push(cid);
    });

    const pairCount = Math.max(topIds.length, bottomIds.length);
    const spineClearance = Math.round(44 * gapScale);
    const ribSlantRatio = 0.28; // horizontal slant offset per Y unit
    let spineCursorX = rootRightX - Math.round(64 * gapScale);
    let minSpineAttachX = rootRightX;

    const placeFishboneRib = (
      catId: string,
      dir: -1 | 1,
      attachX: number
    ): number => {
      const catNode = doc.nodes[catId];
      if (!catNode) return 0;
      const catSize = getNodeSize(catNode, 1, measuredSizes);
      const branchColor = resolveBranchColor(doc, catId);

      // Measure Level-2+ children stack height and width
      const childHeights = !catNode.collapsed
        ? catNode.childrenIds.map((cid) => measureSubtreeHeight(cid, 2))
        : [];
      const childStackH =
        childHeights.length > 0
          ? childHeights.reduce((a, b) => a + b, 0) +
            vGap * Math.max(0, childHeights.length - 1)
          : 0;
      const maxChildSpanW =
        !catNode.collapsed && catNode.childrenIds.length > 0
          ? Math.max(
              ...catNode.childrenIds.map((cid) => measureSubtreeMaxWidth(cid, 2))
            )
          : 0;

      const innerSpanH = Math.max(Math.round(52 * gapScale), childStackH + 20);
      const totalRibY = spineClearance + innerSpanH + catSize.height / 2;
      const ribRunX = Math.max(44, Math.round(totalRibY * ribSlantRatio));

      const catCx = attachX - ribRunX;
      const catCy = dir * totalRibY;
      const catX = catCx - catSize.width / 2;
      const catY = catCy - catSize.height / 2;

      const catPos: PositionedNode = {
        node: catNode,
        x: catX,
        y: catY,
        cx: catCx,
        cy: catCy,
        width: catSize.width,
        height: catSize.height,
        depth: 1,
        side: 'right',
        branchColor,
        hiddenDescendantCount: catNode.collapsed
          ? countDescendants(doc.nodes, catNode.id)
          : 0,
      };
      positionedNodes[catNode.id] = catPos;
      orderedNodeIds.push(catNode.id);

      const catAnchorY = dir === -1 ? catY + catSize.height : catY;
      const ribPathD = `M ${attachX} 0 L ${catCx} ${catAnchorY}`;
      branches.push({
        id: `${rootPos.node.id}->${catNode.id}`,
        fromId: rootPos.node.id,
        toId: catNode.id,
        color: branchColor,
        depth: 1,
        pathD: ribPathD,
        isTapered: false,
      });

      let leftmostX = catX;
      let rightmostX = catX + catSize.width;

      if (!catNode.collapsed && catNode.childrenIds.length > 0) {
        let cursorY =
          dir === -1
            ? -(spineClearance + childStackH)
            : spineClearance;
        const slopeDxPerDy = (catCx - attachX) / (catAnchorY || dir);

        catNode.childrenIds.forEach((cid, i) => {
          const ch = childHeights[i];
          const childCy = cursorY + ch / 2;
          const ribXAtChildY = attachX + childCy * slopeDxPerDy;
          const edgeX = ribXAtChildY + Math.round(24 * gapScale);

          // Draw horizontal connector tick from diagonal rib to child node
          const childNode = doc.nodes[cid];
          if (childNode) {
            const cSize = getNodeSize(childNode, 2, measuredSizes);
            const dummyParent: PositionedNode = {
              ...catPos,
              x: ribXAtChildY,
              y: childCy - cSize.height / 2,
              cx: ribXAtChildY,
              cy: childCy,
              width: 0,
              height: cSize.height,
            };
            placeHorizontalSubtree(cid, 2, 'right', edgeX, childCy, dummyParent);
            const placedChild = positionedNodes[cid];
            if (placedChild) {
              // Ensure exact straight rib-to-child tick replaces curved dummy path
              const lastBr = branches[branches.length - 1];
              if (lastBr && lastBr.toId === cid) {
                lastBr.fromId = catNode.id;
                lastBr.pathD = `M ${ribXAtChildY} ${childCy} L ${placedChild.x} ${childCy}`;
                lastBr.isTapered = false;
              }
            }
          }
          cursorY += ch + vGap;
        });

        rightmostX = Math.max(
          rightmostX,
          attachX + Math.round(24 * gapScale) + maxChildSpanW
        );
      }

      const spanUsed = Math.max(
        catSize.width + ribRunX,
        rightmostX - leftmostX + 24
      );
      return spanUsed;
    };

    for (let col = 0; col < pairCount; col++) {
      const topId = topIds[col];
      const botId = bottomIds[col];
      const topSpanW = topId
        ? Math.max(
            measureSubtreeMaxWidth(topId, 1),
            getNodeSize(doc.nodes[topId], 1, measuredSizes).width + 64
          )
        : 0;
      const botSpanW = botId
        ? Math.max(
            measureSubtreeMaxWidth(botId, 1),
            getNodeSize(doc.nodes[botId], 1, measuredSizes).width + 64
          )
        : 0;

      // Reserve clear horizontal column band so ribs and sub-branches never collide
      const colSpan = Math.max(topSpanW, botSpanW, Math.round(180 * gapScale));
      const topAttachX = spineCursorX - Math.round(colSpan * 0.35);
      const botAttachX = topId ? topAttachX - Math.round(26 * gapScale) : topAttachX;

      if (topId) {
        placeFishboneRib(topId, -1, topAttachX);
        minSpineAttachX = Math.min(minSpineAttachX, topAttachX);
      }
      if (botId) {
        placeFishboneRib(botId, 1, botAttachX);
        minSpineAttachX = Math.min(minSpineAttachX, botAttachX);
      }

      spineCursorX -= colSpan + Math.round(48 * gapScale);
    }

    if (root.childrenIds.length > 0) {
      const spineStartX = minSpineAttachX - 42;
      branches.unshift({
        id: `fishbone-spine-${root.id}`,
        fromId: root.id,
        toId: root.id,
        color: spineRootColor,
        depth: 1,
        pathD: `M ${spineStartX} 0 L ${rootPos.x} 0`,
        isTapered: false,
      });
    }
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

  // Apply manual pinned offsets (dx/dy) and re-route connected branch curves smoothly
  const movedNodeIds = new Set<string>();
  for (const id of orderedNodeIds) {
    const p = positionedNodes[id];
    if (!p) continue;
    const dx = p.node.dx || 0;
    const dy = p.node.dy || 0;
    if (dx !== 0 || dy !== 0) {
      p.x += dx;
      p.y += dy;
      p.cx += dx;
      p.cy += dy;
      movedNodeIds.add(id);
    }
  }

  if (movedNodeIds.size > 0) {
    for (const br of branches) {
      if (
        !movedNodeIds.has(br.fromId) &&
        !movedNodeIds.has(br.toId)
      ) {
        continue;
      }
      const fromPos = positionedNodes[br.fromId];
      const toPos = positionedNodes[br.toId];
      if (!fromPos || !toPos || br.fromId === br.toId) continue;

      if (doc.layoutMode === 'org') {
        const res = buildOrgBranchPath(fromPos, toPos, doc.lineStyle);
        br.pathD = res.pathD;
        br.isTapered = res.isTapered;
      } else if (doc.layoutMode === 'fishbone') {
        const sx = fromPos.cx;
        const sy = fromPos.cy;
        const ex = toPos.cx > fromPos.cx ? toPos.x : toPos.x + toPos.width;
        const ey = toPos.cy;
        br.pathD = `M ${sx} ${sy} L ${ex} ${ey}`;
        br.isTapered = false;
      } else {
        const branchSide: 'left' | 'right' =
          toPos.cx < fromPos.cx ? 'left' : 'right';
        const res = buildHorizontalBranchPath(
          fromPos,
          toPos,
          branchSide,
          doc.lineStyle
        );
        br.pathD = res.pathD;
        br.isTapered = res.isTapered;
      }
    }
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

  // Compute Summary Brackets ({ grouping) for consecutive siblings
  const summaryBrackets: LayoutSummaryBracket[] = [];
  if (doc.layoutMode !== 'org' && doc.layoutMode !== 'fishbone') {
    for (const sb of doc.summaryBrackets || []) {
      const parentPos = positionedNodes[sb.parentId];
      if (!parentPos || parentPos.node.collapsed) continue;
      const slice = parentPos.node.childrenIds.slice(
        sb.startIndex,
        sb.endIndex + 1
      );
      if (slice.length === 0) continue;

      const sub: PositionedNode[] = [];
      for (const cid of slice) {
        collectVisibleSubtree(cid, sub);
      }
      if (sub.length === 0) continue;

      const firstPlaced = positionedNodes[slice[0]];
      const side: 'left' | 'right' =
        firstPlaced?.side === 'left' ? 'left' : 'right';
      const sameSideSub = sub.filter((sp) =>
        side === 'left' ? sp.side === 'left' : sp.side !== 'left'
      );
      const targetNodes = sameSideSub.length > 0 ? sameSideSub : sub;

      let sMinX = Infinity;
      let sMaxX = -Infinity;
      let sMinY = Infinity;
      let sMaxY = -Infinity;
      for (const sp of targetNodes) {
        sMinX = Math.min(sMinX, sp.x);
        sMaxX = Math.max(sMaxX, sp.x + sp.width);
        sMinY = Math.min(sMinY, sp.y);
        sMaxY = Math.max(sMaxY, sp.y + sp.height);
      }

      const anchorX = side === 'left' ? sMinX - 16 : sMaxX + 16;
      const labelX = side === 'left' ? anchorX - 18 : anchorX + 18;
      const topY = sMinY + 2;
      const bottomY = sMaxY - 2;
      summaryBrackets.push({
        id: sb.id,
        parentId: sb.parentId,
        label: sb.label || 'Summary',
        color: sb.color || firstPlaced?.branchColor || parentPos.branchColor,
        side,
        anchorX,
        topY,
        bottomY,
        labelX,
        labelY: (topY + bottomY) / 2,
      });
    }
  }

  // Compute global bounds across positioned nodes, boundaries, and summary brackets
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
  for (const sb of summaryBrackets) {
    const estW = Math.max(76, sb.label.length * 7.5 + 24);
    if (sb.side === 'left') {
      minX = Math.min(minX, sb.labelX - estW);
      maxX = Math.max(maxX, sb.anchorX + 6);
    } else {
      minX = Math.min(minX, sb.anchorX - 6);
      maxX = Math.max(maxX, sb.labelX + estW);
    }
    minY = Math.min(minY, sb.topY - 12);
    maxY = Math.max(maxY, sb.bottomY + 12);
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
    summaryBrackets,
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
