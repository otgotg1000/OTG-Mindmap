import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CanvasPattern,
  InteractionMode,
  LayoutResult,
  MindMapDocument,
  MindNode,
  NodeSize,
  PositionedNode,
  SketchPoint,
  SketchStroke,
  StickyNote,
  ThemeMode,
  ViewportState,
} from '../types/mindmap';
import { getThemePreset, hexToRgba } from '../engine/colors';
import { buildCurlyBracePath, computeCrossLinkGeometry } from '../engine/export';
import { buildSmoothSketchPath } from '../engine/mathRender';
import {
  collectSubtreeIds,
  computeSubtreeProgress,
  formatDueStatus,
  getEffectiveNodeProgress,
  isDescendant,
} from '../engine/treeOps';
import {
  IconCheck,
  IconClose,
  IconEraser,
  IconExternalLink,
  IconFlag,
  IconHighlighter,
  IconIdea,
  IconMapLink,
  IconMic,
  IconMovePin,
  IconNote,
  IconPen,
  IconPlus,
  IconStar,
  IconTrash,
  IconUndo,
  IconWarning,
} from './Icons';
import { RichNodeText } from './RichNodeText';

interface CanvasViewportProps {
  doc: MindMapDocument;
  layout: LayoutResult;
  theme: ThemeMode;
  canvasPattern?: CanvasPattern;
  viewport: ViewportState;
  onViewportChange: (vp: ViewportState) => void;
  selectedIds: string[];
  selectedCrossLinkId: string | null;
  editingNodeId: string | null;
  interactionMode: InteractionMode;
  focusMode: boolean;
  readOnly?: boolean;
  filterActiveIds?: Set<string> | null;
  hierarchyNumbers?: Record<string, string>;
  linkingFromId: string | null;
  onSelectNodes: (ids: string[], crossLinkId?: string | null) => void;
  onStartEdit: (nodeId: string) => void;
  onCommitEdit: (nodeId: string, text: string) => void;
  onCancelEdit: () => void;
  onToggleCollapse: (nodeId: string) => void;
  onToggleChecklistLine?: (nodeId: string, lineIndex: number) => void;
  onMoveNodeOffset?: (nodeId: string, dx: number, dy: number) => void;
  onCycleProgress?: (nodeId: string) => void;
  onQuickAddChild?: (parentId: string) => void;
  onQuickUpdateNode?: (nodeId: string, patch: Partial<MindNode>) => void;
  onQuickDeleteNode?: (nodeId: string) => void;
  onAddSketchStroke?: (stroke: Omit<SketchStroke, 'id'>) => void;
  onUndoSketchStroke?: () => void;
  onClearSketches?: () => void;
  onOpenLinkedMap?: (mapId: string) => void;
  onUpdateStickyNote?: (
    stickyId: string,
    patch: Partial<Omit<StickyNote, 'id'>>
  ) => void;
  onDeleteStickyNote?: (stickyId: string) => void;
  onClickTag?: (tag: string) => void;
  onReparentNode: (
    nodeId: string,
    newParentId: string,
    insertIndex?: number,
    sideHint?: 'left' | 'right'
  ) => void;
  onCompleteCrossLink: (fromId: string, toId: string) => void;
  onOpenNoteInspector: (nodeId: string) => void;
  onOpenVoiceInspector?: (nodeId: string) => void;
  onContextMenuNode: (nodeId: string, clientX: number, clientY: number) => void;
  onContextMenuCanvas: (clientX: number, clientY: number) => void;
  onMeasuredSizes: (sizes: Record<string, NodeSize>) => void;
}

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 3.0;
const STICKY_COLORS = ['#FEF08A', '#BAE6FD', '#BBF7D0', '#FBCFE8'];
const QUICK_NODE_COLORS = ['#38BDF8', '#10B981', '#F59E0B', '#F43F5E'];
const INK_COLORS = ['#F43F5E', '#38BDF8', '#10B981', '#F59E0B', '#A855F7'];

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  doc,
  layout,
  theme,
  canvasPattern = 'dots',
  viewport,
  onViewportChange,
  selectedIds,
  selectedCrossLinkId,
  editingNodeId,
  interactionMode,
  focusMode,
  readOnly = false,
  filterActiveIds = null,
  hierarchyNumbers,
  linkingFromId,
  onSelectNodes,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onToggleCollapse,
  onToggleChecklistLine,
  onMoveNodeOffset,
  onCycleProgress,
  onQuickAddChild,
  onQuickUpdateNode,
  onQuickDeleteNode,
  onAddSketchStroke,
  onUndoSketchStroke,
  onClearSketches,
  onOpenLinkedMap,
  onUpdateStickyNote,
  onDeleteStickyNote,
  onClickTag,
  onReparentNode,
  onCompleteCrossLink,
  onOpenNoteInspector,
  onOpenVoiceInspector,
  onContextMenuNode,
  onContextMenuCanvas,
  onMeasuredSizes,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const editAreaRef = useRef<HTMLTextAreaElement | null>(null);

  const [editDraft, setEditDraft] = useState('');
  const [spacePressed, setSpacePressed] = useState(false);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(
    null
  );

  // Freehand ink brush states
  const [drawTool, setDrawTool] = useState<'pen' | 'highlighter'>('pen');
  const [drawColor, setDrawColor] = useState<string>('#38BDF8');
  const [drawWidth, setDrawWidth] = useState<'thin' | 'bold'>('thin');
  const [activeStroke, setActiveStroke] = useState<SketchPoint[] | null>(null);

  // Live drag states
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const [nodeDrag, setNodeDrag] = useState<{
    nodeId: string;
    mode: 'reparent' | 'offset';
    origDx: number;
    origDy: number;
    startScreenX: number;
    startScreenY: number;
    currScreenX: number;
    currScreenY: number;
    active: boolean;
    dropTargetId: string | null;
    dropPlacement: 'child' | 'before' | 'after';
    sideHint?: 'left' | 'right';
  } | null>(null);

  const [stickyDrag, setStickyDrag] = useState<{
    stickyId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const vpRef = useRef(viewport);
  vpRef.current = viewport;

  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const prevPinchRef = useRef<{ dist: number; midX: number; midY: number } | null>(
    null
  );

  const rafRef = useRef<number | null>(null);
  const pendingVpRef = useRef<ViewportState | null>(null);

  const scheduleViewportUpdate = useCallback(
    (nextVp: ViewportState) => {
      pendingVpRef.current = nextVp;
      if (worldRef.current) {
        worldRef.current.style.transform = `translate3d(${nextVp.x}px, ${nextVp.y}px, 0) scale(${nextVp.zoom})`;
      }
      if (containerRef.current) {
        const gridSize = 24 * nextVp.zoom;
        containerRef.current.style.backgroundSize = `${gridSize}px ${gridSize}px`;
        containerRef.current.style.backgroundPosition = `${nextVp.x}px ${nextVp.y}px`;
      }
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          if (pendingVpRef.current) {
            onViewportChange(pendingVpRef.current);
            pendingVpRef.current = null;
          }
        });
      }
    },
    [onViewportChange]
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Measure rendered node bounding boxes to keep layout collision-free for wrapped text and images
  const measureAllNodes = useCallback(() => {
    const measured: Record<string, NodeSize> = {};
    let count = 0;
    for (const id of layout.orderedNodeIds) {
      const el = nodeRefs.current[id];
      if (el) {
        const w = Math.ceil(el.offsetWidth);
        const h = Math.ceil(el.offsetHeight);
        if (w > 0 && h > 0) {
          measured[id] = { width: w, height: h };
          count++;
        }
      }
    }
    if (count > 0) {
      onMeasuredSizes(measured);
    }
  }, [layout.orderedNodeIds, onMeasuredSizes]);

  useLayoutEffect(() => {
    measureAllNodes();
  }, [measureAllNodes, doc.nodes, doc.layoutMode, doc.autoNumbering, editingNodeId]);

  // Focus inline edit textarea when editingNodeId changes
  useEffect(() => {
    if (editingNodeId && doc.nodes[editingNodeId]) {
      setEditDraft(doc.nodes[editingNodeId].text);
      requestAnimationFrame(() => {
        if (editAreaRef.current) {
          editAreaRef.current.focus();
          editAreaRef.current.select();
          editAreaRef.current.style.height = 'auto';
          editAreaRef.current.style.height = `${editAreaRef.current.scrollHeight}px`;
        }
      });
    }
  }, [editingNodeId, doc.nodes]);

  useLayoutEffect(() => {
    if (editingNodeId && editAreaRef.current) {
      editAreaRef.current.style.height = 'auto';
      editAreaRef.current.style.height = `${editAreaRef.current.scrollHeight}px`;
    }
  }, [editingNodeId, editDraft]);

  // Track Spacebar for temporary pan mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !editingNodeId &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [editingNodeId]);

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const sx = rect ? clientX - rect.left : clientX;
    const sy = rect ? clientY - rect.top : clientY;
    const vp = vpRef.current;
    return {
      sx,
      sy,
      wx: (sx - vp.x) / vp.zoom,
      wy: (sy - vp.y) / vp.zoom,
    };
  }, []);

  // Wheel: Zoom-to-cursor (scroll wheel / Ctrl+scroll / pinch) or trackpad 2-finger pan
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const vp = vpRef.current;

      const isTrackpadHorizontalPan =
        !e.ctrlKey && !e.metaKey && Math.abs(e.deltaX) > 2;

      if (isTrackpadHorizontalPan || e.shiftKey) {
        const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
        scheduleViewportUpdate({
          ...vp,
          x: vp.x - dx,
          y: vp.y - dy,
        });
        return;
      }

      const sensitivity = e.ctrlKey || e.metaKey ? 0.01 : 0.0018;
      const factor = Math.exp(-e.deltaY * sensitivity);
      const nextZoom = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, vp.zoom * factor)
      );
      const worldX = (sx - vp.x) / vp.zoom;
      const worldY = (sy - vp.y) / vp.zoom;

      scheduleViewportUpdate({
        zoom: nextZoom,
        x: sx - worldX * nextZoom,
        y: sy - worldY * nextZoom,
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [scheduleViewportUpdate]);

  const findDropTarget = useCallback(
    (
      draggedId: string,
      worldX: number,
      worldY: number
    ): {
      targetId: string | null;
      placement: 'child' | 'before' | 'after';
      sideHint?: 'left' | 'right';
    } => {
      let bestId: string | null = null;
      let bestDist = Infinity;

      for (const id of layout.orderedNodeIds) {
        if (id === draggedId) continue;
        if (isDescendant(doc.nodes, draggedId, id)) continue;
        const p = layout.positionedNodes[id];
        if (!p) continue;
        const pad = 26;
        if (
          worldX >= p.x - pad &&
          worldX <= p.x + p.width + pad &&
          worldY >= p.y - pad &&
          worldY <= p.y + p.height + pad
        ) {
          const d = Math.hypot(worldX - p.cx, worldY - p.cy);
          if (d < bestDist) {
            bestDist = d;
            bestId = id;
          }
        }
      }

      if (!bestId) return { targetId: null, placement: 'child' };

      const targetPos = layout.positionedNodes[bestId];
      let placement: 'child' | 'before' | 'after' = 'child';

      if (bestId !== doc.rootId && targetPos) {
        if (doc.layoutMode === 'org') {
          const relX = (worldX - targetPos.x) / Math.max(1, targetPos.width);
          if (relX < 0.25) placement = 'before';
          else if (relX > 0.75) placement = 'after';
        } else {
          const relY = (worldY - targetPos.y) / Math.max(1, targetPos.height);
          if (relY < 0.26) placement = 'before';
          else if (relY > 0.74) placement = 'after';
        }
      }

      let sideHint: 'left' | 'right' | undefined;
      if (bestId === doc.rootId && doc.layoutMode === 'mindmap') {
        sideHint = worldX >= 0 ? 'right' : 'left';
      } else if (
        placement !== 'child' &&
        targetPos &&
        doc.nodes[bestId]?.parentId === doc.rootId &&
        doc.layoutMode === 'mindmap'
      ) {
        sideHint = targetPos.side === 'left' ? 'left' : 'right';
      }

      return { targetId: bestId, placement, sideHint };
    },
    [doc.layoutMode, doc.nodes, doc.rootId, layout.orderedNodeIds, layout.positionedNodes]
  );

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (editingNodeId) return;

    if (e.pointerType === 'touch') {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointersRef.current.size === 2) {
        const pts = Array.from(touchPointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        prevPinchRef.current = {
          dist,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
        };
        setMarquee(null);
        setNodeDrag(null);
        panStateRef.current = null;
        return;
      }
    }

    const isMiddle = e.button === 1;
    const isPanTrigger =
      isMiddle || spacePressed || (e.button === 0 && interactionMode === 'pan');

    if (isPanTrigger) {
      e.preventDefault();
      panStateRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: vpRef.current.x,
        origY: vpRef.current.y,
      };
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    if (e.button === 0 && interactionMode === 'draw' && !readOnly) {
      e.preventDefault();
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      setActiveStroke([
        { x: Number(wx.toFixed(1)), y: Number(wy.toFixed(1)) },
      ]);
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      return;
    }

    if (e.button === 0) {
      const { sx, sy } = screenToWorld(e.clientX, e.clientY);
      setMarquee({ startX: sx, startY: sy, currX: sx, currY: sy });
      if (!e.shiftKey && !e.metaKey && !e.ctrlKey) {
        onSelectNodes([], null);
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointersRef.current.size === 2 && prevPinchRef.current) {
        const pts = Array.from(touchPointersRef.current.values());
        const currDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const currMidX = (pts[0].x + pts[1].x) / 2;
        const currMidY = (pts[0].y + pts[1].y) / 2;

        const rect = containerRef.current?.getBoundingClientRect();
        const sx = rect ? currMidX - rect.left : currMidX;
        const sy = rect ? currMidY - rect.top : currMidY;
        const prev = prevPinchRef.current;
        const vp = vpRef.current;

        const scaleFactor = currDist / Math.max(1, prev.dist);
        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, vp.zoom * scaleFactor));
        const worldX = (sx - vp.x) / vp.zoom;
        const worldY = (sy - vp.y) / vp.zoom;
        const panDx = currMidX - prev.midX;
        const panDy = currMidY - prev.midY;

        scheduleViewportUpdate({
          zoom: nextZoom,
          x: sx - worldX * nextZoom + panDx,
          y: sy - worldY * nextZoom + panDy,
        });

        prevPinchRef.current = { dist: currDist, midX: currMidX, midY: currMidY };
        return;
      }
    }

    if (linkingFromId) {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      setCursorWorld({ x: wx, y: wy });
    }

    if (panStateRef.current?.active) {
      const dx = e.clientX - panStateRef.current.startX;
      const dy = e.clientY - panStateRef.current.startY;
      scheduleViewportUpdate({
        ...vpRef.current,
        x: panStateRef.current.origX + dx,
        y: panStateRef.current.origY + dy,
      });
      return;
    }

    if (stickyDrag) {
      const dx = (e.clientX - stickyDrag.startClientX) / vpRef.current.zoom;
      const dy = (e.clientY - stickyDrag.startClientY) / vpRef.current.zoom;
      onUpdateStickyNote?.(stickyDrag.stickyId, {
        x: Math.round(stickyDrag.origX + dx),
        y: Math.round(stickyDrag.origY + dy),
      });
      return;
    }

    if (nodeDrag) {
      const dist = Math.hypot(
        e.clientX - nodeDrag.startScreenX,
        e.clientY - nodeDrag.startScreenY
      );
      const active = nodeDrag.active || dist > (nodeDrag.mode === 'offset' ? 3 : 6);
      if (nodeDrag.mode === 'offset') {
        setNodeDrag({
          ...nodeDrag,
          currScreenX: e.clientX,
          currScreenY: e.clientY,
          active,
          dropTargetId: null,
          dropPlacement: 'child',
          sideHint: undefined,
        });
        return;
      }
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      const { targetId, placement, sideHint } = active
        ? findDropTarget(nodeDrag.nodeId, wx, wy)
        : { targetId: null, placement: 'child' as const, sideHint: undefined };
      setNodeDrag({
        ...nodeDrag,
        currScreenX: e.clientX,
        currScreenY: e.clientY,
        active,
        dropTargetId: targetId,
        dropPlacement: placement,
        sideHint,
      });
      return;
    }

    if (activeStroke) {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      const last = activeStroke[activeStroke.length - 1];
      if (!last || Math.hypot(wx - last.x, wy - last.y) >= 2.2) {
        setActiveStroke((prev) =>
          prev
            ? [...prev, { x: Number(wx.toFixed(1)), y: Number(wy.toFixed(1)) }]
            : null
        );
      }
      return;
    }

    if (marquee) {
      const { sx, sy } = screenToWorld(e.clientX, e.clientY);
      setMarquee({ ...marquee, currX: sx, currY: sy });
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      touchPointersRef.current.delete(e.pointerId);
      if (touchPointersRef.current.size < 2) {
        prevPinchRef.current = null;
      }
    }

    if (activeStroke) {
      if (activeStroke.length >= 1) {
        const strokeW =
          drawTool === 'highlighter'
            ? drawWidth === 'bold'
              ? 22
              : 14
            : drawWidth === 'bold'
            ? 5
            : 2.6;
        onAddSketchStroke?.({
          tool: drawTool,
          color: drawColor,
          width: strokeW,
          opacity: drawTool === 'highlighter' ? 0.35 : 0.95,
          points: activeStroke,
        });
      }
      setActiveStroke(null);
      if ((e.currentTarget as HTMLDivElement).hasPointerCapture(e.pointerId)) {
        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
      }
      return;
    }

    if (stickyDrag) {
      setStickyDrag(null);
      return;
    }

    if (panStateRef.current?.active) {
      panStateRef.current = null;
      if ((e.currentTarget as HTMLDivElement).hasPointerCapture(e.pointerId)) {
        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
      }
      return;
    }

    if (nodeDrag) {
      if (nodeDrag.active && nodeDrag.mode === 'offset') {
        const dxDelta = (nodeDrag.currScreenX - nodeDrag.startScreenX) / vpRef.current.zoom;
        const dyDelta = (nodeDrag.currScreenY - nodeDrag.startScreenY) / vpRef.current.zoom;
        onMoveNodeOffset?.(
          nodeDrag.nodeId,
          Math.round(nodeDrag.origDx + dxDelta),
          Math.round(nodeDrag.origDy + dyDelta)
        );
      } else if (nodeDrag.active && nodeDrag.dropTargetId) {
        const targetNode = doc.nodes[nodeDrag.dropTargetId];
        if (
          nodeDrag.dropPlacement !== 'child' &&
          targetNode &&
          targetNode.parentId
        ) {
          const parent = doc.nodes[targetNode.parentId];
          if (parent) {
            const filtered = parent.childrenIds.filter(
              (cid) => cid !== nodeDrag.nodeId
            );
            const targetIdx = filtered.indexOf(targetNode.id);
            const insertIdx =
              nodeDrag.dropPlacement === 'before'
                ? Math.max(0, targetIdx)
                : Math.max(0, targetIdx + 1);
            onReparentNode(
              nodeDrag.nodeId,
              parent.id,
              insertIdx,
              nodeDrag.sideHint
            );
          }
        } else {
          onReparentNode(
            nodeDrag.nodeId,
            nodeDrag.dropTargetId,
            undefined,
            nodeDrag.sideHint
          );
        }
      }
      setNodeDrag(null);
      return;
    }

    if (marquee) {
      const vp = vpRef.current;
      const x1 = (Math.min(marquee.startX, marquee.currX) - vp.x) / vp.zoom;
      const y1 = (Math.min(marquee.startY, marquee.currY) - vp.y) / vp.zoom;
      const x2 = (Math.max(marquee.startX, marquee.currX) - vp.x) / vp.zoom;
      const y2 = (Math.max(marquee.startY, marquee.currY) - vp.y) / vp.zoom;

      if (Math.abs(marquee.currX - marquee.startX) > 6 || Math.abs(marquee.currY - marquee.startY) > 6) {
        const hits: string[] = [];
        for (const id of layout.orderedNodeIds) {
          const p = layout.positionedNodes[id];
          if (!p) continue;
          if (
            p.x < x2 &&
            p.x + p.width > x1 &&
            p.y < y2 &&
            p.y + p.height > y1
          ) {
            hits.push(id);
          }
        }
        if (hits.length > 0) {
          onSelectNodes(hits, null);
        }
      }
      setMarquee(null);
    }
  };

  // Compute focus-mode highlighted IDs (selected nodes + their ancestors + their descendants)
  const focusActiveIds = useMemo(() => {
    if (!focusMode || selectedIds.length === 0) return null;
    const set = new Set<string>();
    for (const id of selectedIds) {
      for (const sub of collectSubtreeIds(doc.nodes, id)) {
        set.add(sub);
      }
      let curr = doc.nodes[id];
      const visited = new Set<string>();
      while (curr && curr.parentId) {
        if (visited.has(curr.id)) break;
        visited.add(curr.id);
        set.add(curr.parentId);
        curr = doc.nodes[curr.parentId];
      }
    }
    return set;
  }, [focusMode, selectedIds, doc.nodes]);

  const activeHighlightIds = useMemo(() => {
    if (focusActiveIds && filterActiveIds) {
      const intersection = new Set<string>();
      for (const id of focusActiveIds) {
        if (filterActiveIds.has(id)) intersection.add(id);
      }
      return intersection;
    }
    return focusActiveIds || filterActiveIds || null;
  }, [focusActiveIds, filterActiveIds]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const themePreset = useMemo(() => getThemePreset(theme), [theme]);
  const isDark = themePreset.isDark;

  const renderMarkerIcon = (marker?: string) => {
    switch (marker) {
      case 'flag':
        return <IconFlag size={12} className="text-rose-400 shrink-0" />;
      case 'idea':
        return <IconIdea size={12} className="text-amber-400 shrink-0" />;
      case 'star':
        return <IconStar size={12} className="text-yellow-400 shrink-0" />;
      case 'warning':
        return <IconWarning size={12} className="text-orange-400 shrink-0" />;
      default:
        return null;
    }
  };

  const renderProgress = (progress: string | undefined, nodeId: string) => {
    if (!progress) return null;
    const content =
      progress === 'done' ? (
        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-500 shrink-0">
          <IconCheck size={10} />
        </span>
      ) : (
        (() => {
          const pct =
            progress === 'todo'
              ? 0
              : progress === '25'
              ? 25
              : progress === '50'
              ? 50
              : 75;
          const r = 5.5;
          const c = 2 * Math.PI * r;
          const offset = c - (pct / 100) * c;
          return (
            <svg
              width={15}
              height={15}
              viewBox="0 0 16 16"
              className="shrink-0"
              aria-hidden="true"
            >
              <circle
                cx="8"
                cy="8"
                r={r}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.22"
                strokeWidth="2.2"
              />
              {pct > 0 && (
                <circle
                  cx="8"
                  cy="8"
                  r={r}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2.2"
                  strokeDasharray={c}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                  transform="rotate(-90 8 8)"
                />
              )}
            </svg>
          );
        })()
      );

    return (
      <button
        type="button"
        disabled={readOnly}
        title={
          readOnly
            ? `Progress: ${progress}`
            : `Click to cycle status (current: ${progress})`
        }
        aria-label={`Cycle progress status (${progress})`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (!readOnly) onCycleProgress?.(nodeId);
        }}
        className={`inline-flex items-center justify-center rounded-full shrink-0 transition-transform ${
          readOnly ? 'cursor-default' : 'hover:scale-110 cursor-pointer'
        }`}
      >
        {content}
      </button>
    );
  };

  // Ghost connector during drag-and-drop reparenting
  const ghostConnector = useMemo(() => {
    if (!nodeDrag?.active || !nodeDrag.dropTargetId) return null;
    const target = layout.positionedNodes[nodeDrag.dropTargetId];
    if (!target) return null;

    if (nodeDrag.dropPlacement !== 'child') {
      const isOrg = doc.layoutMode === 'org';
      const offset = 8;
      if (isOrg) {
        const lineX =
          nodeDrag.dropPlacement === 'before'
            ? target.x - offset
            : target.x + target.width + offset;
        return {
          mode: 'insert' as const,
          x1: lineX,
          y1: target.y - 6,
          x2: lineX,
          y2: target.y + target.height + 6,
          color: '#38BDF8',
        };
      }
      const lineY =
        nodeDrag.dropPlacement === 'before'
          ? target.y - offset
          : target.y + target.height + offset;
      return {
        mode: 'insert' as const,
        x1: target.x - 8,
        y1: lineY,
        x2: target.x + target.width + 8,
        y2: lineY,
        color: '#38BDF8',
      };
    }

    const { wx, wy } = screenToWorld(
      nodeDrag.currScreenX,
      nodeDrag.currScreenY
    );
    const c1x = target.cx + (wx - target.cx) * 0.45;
    const c2x = wx - (wx - target.cx) * 0.45;
    return {
      mode: 'reparent' as const,
      pathD: `M ${target.cx} ${target.cy} C ${c1x} ${target.cy}, ${c2x} ${wy}, ${wx} ${wy}`,
      color: target.branchColor,
    };
  }, [doc.layoutMode, nodeDrag, layout.positionedNodes, screenToWorld]);

  const linkingPreview = useMemo(() => {
    if (!linkingFromId || !cursorWorld) return null;
    const from = layout.positionedNodes[linkingFromId];
    if (!from) return null;
    const dx = cursorWorld.x - from.cx;
    const dy = cursorWorld.y - from.cy;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = -dy / dist;
    const ny = dx / dist;
    const off = Math.min(80, Math.max(24, dist * 0.2));
    const cx = (from.cx + cursorWorld.x) / 2 + nx * off;
    const cy = (from.cy + cursorWorld.y) / 2 + ny * off;
    return `M ${from.cx} ${from.cy} Q ${cx} ${cy} ${cursorWorld.x} ${cursorWorld.y}`;
  }, [linkingFromId, cursorWorld, layout.positionedNodes]);

  const cursorClass = spacePressed || interactionMode === 'pan'
    ? panStateRef.current?.active
      ? 'cursor-grabbing'
      : 'cursor-grab'
    : interactionMode === 'draw' && !readOnly
    ? 'cursor-crosshair'
    : interactionMode === 'move'
    ? nodeDrag?.active
      ? 'cursor-grabbing'
      : 'cursor-move'
    : linkingFromId
    ? 'cursor-crosshair'
    : 'cursor-default';

  const bgImage =
    canvasPattern === 'grid'
      ? 'linear-gradient(to right, var(--dot-color) 1px, transparent 1px), linear-gradient(to bottom, var(--dot-color) 1px, transparent 1px)'
      : canvasPattern === 'blank'
      ? 'none'
      : 'radial-gradient(var(--dot-color) 1.25px, transparent 1.25px)';

  return (
    <div
      ref={containerRef}
      data-testid="mindmap-canvas"
      data-canvas-pattern={canvasPattern}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerUp}
      onContextMenu={(e) => {
        if (editingNodeId) return;
        e.preventDefault();
        onContextMenuCanvas(e.clientX, e.clientY);
      }}
      className={`print-canvas-root relative w-full h-full overflow-hidden select-none touch-none ${cursorClass}`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        backgroundImage: bgImage,
        backgroundSize: `${24 * viewport.zoom}px ${24 * viewport.zoom}px`,
        backgroundPosition: `${viewport.x}px ${viewport.y}px`,
      }}
    >
      {/* Hardware-accelerated World Transform Layer */}
      <div
        ref={worldRef}
        className="absolute top-0 left-0 will-change-transform"
        style={{
          transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
          transformOrigin: '0 0',
        }}
      >
        {/* SVG Vector Layer: Boundaries, Branches, Cross-Links, Ghost Drag Connector */}
        <svg
          width="1"
          height="1"
          className="overflow-visible pointer-events-none absolute top-0 left-0"
        >
          <defs>
            <marker
              id="canvas-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path
                d="M 0 1.5 L 9 5 L 0 8.5 z"
                fill={themePreset.linkColor}
              />
            </marker>
            <marker
              id="canvas-arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={themePreset.accent} />
            </marker>
          </defs>

          {/* Subtree Boundaries */}
          {layout.boundaries.map((b) => {
            const dimmed =
              activeHighlightIds && !activeHighlightIds.has(b.nodeId);
            return (
              <g key={`bound-${b.nodeId}`} style={{ opacity: dimmed ? 0.16 : 1 }}>
                <rect
                  x={b.x}
                  y={b.y}
                  width={b.width}
                  height={b.height}
                  rx={16}
                  fill={hexToRgba(b.color, isDark ? 0.08 : 0.07)}
                  stroke={hexToRgba(b.color, 0.55)}
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
                {b.label?.trim() && (
                  <text
                    x={b.x + 14}
                    y={b.y + 18}
                    fontSize={11}
                    fontWeight={600}
                    fill={b.color}
                  >
                    {b.label.trim()}
                  </text>
                )}
              </g>
            );
          })}

          {/* Hierarchical Branches */}
          {layout.branches.map((br) => {
            const dimmed =
              activeHighlightIds &&
              (!activeHighlightIds.has(br.fromId) ||
                !activeHighlightIds.has(br.toId));
            return br.isTapered ? (
              <path
                key={br.id}
                d={br.pathD}
                fill={br.color}
                opacity={dimmed ? 0.14 : 0.92}
              />
            ) : (
              <path
                key={br.id}
                d={br.pathD}
                fill="none"
                stroke={br.color}
                strokeWidth={br.depth === 1 ? 2.6 : 1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={dimmed ? 0.14 : 0.92}
              />
            );
          })}

          {/* Non-Hierarchical Cross-Links (paths behind nodes) */}
          {doc.crossLinks.map((cl) => {
            const from = layout.positionedNodes[cl.fromId];
            const to = layout.positionedNodes[cl.toId];
            if (!from || !to) return null;
            const geom = computeCrossLinkGeometry(from, to);
            const isSel = selectedCrossLinkId === cl.id;
            const stroke = isSel
              ? themePreset.accent
              : cl.color || themePreset.linkColor;
            return (
              <g
                key={cl.id}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectNodes([], cl.id);
                }}
              >
                <path
                  d={geom.pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                />
                <path
                  d={geom.pathD}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isSel ? 2.4 : 1.7}
                  strokeDasharray="5 4"
                  markerEnd={
                    isSel ? 'url(#canvas-arrow-active)' : 'url(#canvas-arrow)'
                  }
                />
              </g>
            );
          })}

          {/* Live Cross-Link Preview */}
          {linkingPreview && (
            <path
              d={linkingPreview}
              fill="none"
              stroke="#38BDF8"
              strokeWidth={2}
              strokeDasharray="5 4"
              markerEnd="url(#canvas-arrow-active)"
            />
          )}

          {/* Drag Reparenting Ghost Connector or Sibling Insertion Line */}
          {ghostConnector && ghostConnector.mode === 'reparent' && (
            <path
              d={ghostConnector.pathD}
              fill="none"
              stroke={ghostConnector.color}
              strokeWidth={2.5}
              strokeDasharray="4 4"
              opacity={0.9}
            />
          )}
          {ghostConnector && ghostConnector.mode === 'insert' && (
            <g>
              <line
                x1={ghostConnector.x1}
                y1={ghostConnector.y1}
                x2={ghostConnector.x2}
                y2={ghostConnector.y2}
                stroke={ghostConnector.color}
                strokeWidth={3.5}
                strokeLinecap="round"
              />
              <circle
                cx={ghostConnector.x1}
                cy={ghostConnector.y1}
                r={4}
                fill={ghostConnector.color}
              />
              <circle
                cx={ghostConnector.x2}
                cy={ghostConnector.y2}
                r={4}
                fill={ghostConnector.color}
              />
            </g>
          )}
          {/* Summary Brackets ({ grouping) */}
          {(layout.summaryBrackets || []).map((sb) => {
            const dimmed =
              activeHighlightIds && !activeHighlightIds.has(sb.parentId);
            const braceD = buildCurlyBracePath(sb);
            const labelText = sb.label.trim() || 'Summary';
            const boxW = Math.max(66, labelText.length * 7 + 18);
            const boxX = sb.side === 'left' ? sb.labelX - boxW : sb.labelX;
            return (
              <g
                key={sb.id}
                data-summary-bracket={sb.id}
                style={{ opacity: dimmed ? 0.16 : 1 }}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectNodes([sb.parentId], null);
                }}
              >
                <path
                  d={braceD}
                  fill="none"
                  stroke={sb.color}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <rect
                  x={boxX}
                  y={sb.labelY - 12}
                  width={boxW}
                  height={24}
                  rx={7}
                  fill={themePreset.nodeBg}
                  stroke={sb.color}
                  strokeWidth={1.25}
                />
                <text
                  x={boxX + boxW / 2}
                  y={sb.labelY + 4}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={600}
                  fill={themePreset.textPrimary}
                >
                  {labelText}
                </text>
              </g>
            );
          })}
          {/* Highlighter ink strokes rendered cleanly behind nodes */}
          {(doc.sketches || []).map((sk) => {
            if (sk.tool !== 'highlighter') return null;
            const d = buildSmoothSketchPath(sk.points);
            if (!d) return null;
            return (
              <path
                key={sk.id}
                data-sketch-id={sk.id}
                d={d}
                fill="none"
                stroke={sk.color}
                strokeWidth={sk.width}
                strokeOpacity={sk.opacity ?? 0.35}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
          {activeStroke && drawTool === 'highlighter' && (
            <path
              d={buildSmoothSketchPath(activeStroke)}
              fill="none"
              stroke={drawColor}
              strokeWidth={drawWidth === 'bold' ? 22 : 14}
              strokeOpacity={0.35}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {/* DOM Layer: Nodes */}
        {layout.orderedNodeIds.map((id) => {
          const p: PositionedNode | undefined = layout.positionedNodes[id];
          if (!p) return null;
          const isRoot = p.depth === 0;
          const isSelected = selectedSet.has(id);
          const isEditing = editingNodeId === id;
          const isDropTarget =
            nodeDrag?.dropTargetId === id && nodeDrag?.dropPlacement === 'child';
          const isLinkSource = linkingFromId === id;
          const effectiveProgress = getEffectiveNodeProgress(doc, id);
          const rollup = !effectiveProgress
            ? computeSubtreeProgress(doc.nodes, id)
            : null;
          const dueStatus = p.node.dueDate
            ? formatDueStatus(p.node.dueDate, effectiveProgress)
            : null;
          const dimmed = activeHighlightIds && !activeHighlightIds.has(id);
          const shape = p.node.shape || (isRoot ? 'pill' : 'rect');
          const hasChildren = p.node.childrenIds.length > 0;
          const isOutline = p.node.variant === 'outline' && !isRoot;
          const fontSizeClass = isRoot
            ? p.node.fontSize === 'lg'
              ? 'text-[18px] font-bold'
              : p.node.fontSize === 'sm'
              ? 'text-[13px] font-bold'
              : 'text-[15px] font-bold'
            : p.node.fontSize === 'lg'
            ? 'text-[15.5px] font-semibold'
            : p.node.fontSize === 'sm'
            ? 'text-[11.5px] font-medium'
            : 'text-[13px] font-medium';

          const shapeClasses =
            shape === 'pill'
              ? isRoot
                ? 'rounded-[24px]'
                : 'rounded-[20px]'
              : shape === 'underline' && !isRoot
              ? 'rounded-none border-x-0 border-t-0 bg-transparent shadow-none'
              : shape === 'diamond'
              ? 'rounded-2xl'
              : 'rounded-[10px]';

          const foldSideClass =
            p.side === 'left'
              ? '-left-3.5'
              : p.side === 'down'
              ? 'left-1/2 -translate-x-1/2 -bottom-3.5'
              : '-right-3.5';

          const foldVertClass = p.side === 'down' ? '' : 'top-1/2 -translate-y-1/2';

          const isLiveOffsetDrag =
            nodeDrag?.active &&
            nodeDrag.mode === 'offset' &&
            nodeDrag.nodeId === id;
          const liveOffsetDx = isLiveOffsetDrag
            ? Math.round((nodeDrag.currScreenX - nodeDrag.startScreenX) / viewport.zoom)
            : 0;
          const liveOffsetDy = isLiveOffsetDrag
            ? Math.round((nodeDrag.currScreenY - nodeDrag.startScreenY) / viewport.zoom)
            : 0;
          const isPinned =
            Math.abs(p.node.dx || 0) > 1 || Math.abs(p.node.dy || 0) > 1;

          return (
            <div
              key={id}
              ref={(el) => {
                nodeRefs.current[id] = el;
              }}
              data-node-id={id}
              data-selected={isSelected ? 'true' : 'false'}
              data-pinned={isPinned ? 'true' : 'false'}
              onPointerDown={(e) => {
                if (isEditing) {
                  e.stopPropagation();
                  return;
                }
                if (
                  spacePressed ||
                  interactionMode === 'pan' ||
                  interactionMode === 'draw' ||
                  e.button === 1
                ) {
                  return; // Let canvas handle panning or freehand drawing
                }
                if (e.pointerType === 'touch') {
                  touchPointersRef.current.set(e.pointerId, {
                    x: e.clientX,
                    y: e.clientY,
                  });
                  if (touchPointersRef.current.size >= 2) {
                    return; // Let 2-finger pinch-zoom handle it cleanly
                  }
                }
                e.stopPropagation();

                if (linkingFromId) {
                  if (linkingFromId !== id) {
                    onCompleteCrossLink(linkingFromId, id);
                  }
                  return;
                }

                if (e.shiftKey || e.metaKey || e.ctrlKey) {
                  const next = isSelected
                    ? selectedIds.filter((s) => s !== id)
                    : [...selectedIds, id];
                  onSelectNodes(next, null);
                  return;
                }

                if (!isSelected) {
                  onSelectNodes([id], null);
                }

                const isOffsetMode = interactionMode === 'move' || e.altKey;
                if ((!isRoot || isOffsetMode) && e.button === 0 && !readOnly) {
                  setNodeDrag({
                    nodeId: id,
                    mode: isOffsetMode ? 'offset' : 'reparent',
                    origDx: p.node.dx || 0,
                    origDy: p.node.dy || 0,
                    startScreenX: e.clientX,
                    startScreenY: e.clientY,
                    currScreenX: e.clientX,
                    currScreenY: e.clientY,
                    active: false,
                    dropTargetId: null,
                    dropPlacement: 'child',
                  });
                }
              }}
              onContextMenu={(e) => {
                if (isEditing) return;
                e.preventDefault();
                e.stopPropagation();
                onSelectNodes([id], null);
                onContextMenuNode(id, e.clientX, e.clientY);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (!linkingFromId && !readOnly) {
                  onStartEdit(id);
                }
              }}
              style={{
                left: `${p.x}px`,
                top: `${p.y}px`,
                transform: isLiveOffsetDrag
                  ? `translate3d(${liveOffsetDx}px, ${liveOffsetDy}px, 0)`
                  : undefined,
                minWidth: isRoot ? '132px' : '84px',
                maxWidth: isRoot ? '310px' : '280px',
                borderColor: isSelected
                  ? themePreset.accent
                  : isDropTarget
                  ? p.branchColor
                  : p.branchColor,
                backgroundColor:
                  shape === 'underline' && !isRoot
                    ? 'transparent'
                    : isRoot
                    ? 'var(--node-root-bg)'
                    : isOutline
                    ? hexToRgba(p.branchColor, isDark ? 0.11 : 0.08)
                    : 'var(--node-bg)',
                color: isRoot ? 'var(--node-root-text)' : 'var(--text-primary)',
                opacity: dimmed
                  ? 0.16
                  : nodeDrag?.active && nodeDrag.nodeId === id && nodeDrag.mode === 'reparent'
                  ? 0.45
                  : isLiveOffsetDrag
                  ? 0.92
                  : 1,
                boxShadow: isDropTarget
                  ? `0 0 0 3px ${hexToRgba(p.branchColor, 0.35)}`
                  : isSelected
                  ? `0 0 0 2.5px ${hexToRgba(themePreset.accent, 0.44)}`
                  : isLinkSource
                  ? `0 0 0 3px ${hexToRgba(themePreset.accent, 0.55)}`
                  : undefined,
              }}
              className={`group absolute w-max flex flex-col items-center justify-center gap-1.5 transition-opacity duration-150 ${
                isRoot
                  ? `px-5 py-2.5 ${fontSizeClass} border-2 shadow-md`
                  : shape === 'diamond'
                  ? `px-4 py-2.5 ${fontSizeClass} border-[1.75px] shadow-sm`
                  : `px-3.5 py-1.5 ${fontSizeClass} border-[1.75px] shadow-sm`
              } ${shapeClasses} ${isEditing ? 'z-30' : isSelected ? 'z-20' : 'z-10'}`}
            >
              {p.node.image && (
                <img
                  src={p.node.image}
                  alt=""
                  onLoad={measureAllNodes}
                  className="w-full max-w-[216px] max-h-24 object-cover rounded-lg border border-black/10 dark:border-white/10 pointer-events-none"
                />
              )}

              <div className="w-full min-w-0 max-w-full flex items-center justify-center gap-1.5">
              {/* Diamond visual accent corners */}
              {shape === 'diamond' && !isRoot && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border-l-[1.75px] border-b-[1.75px]"
                  style={{
                    borderColor: p.branchColor,
                    backgroundColor: 'var(--node-bg)',
                  }}
                />
              )}

              {/* Badges & Markers */}
              {!isEditing && (
                <>
                  {doc.autoNumbering && hierarchyNumbers?.[id] && (
                    <span
                      data-node-number={hierarchyNumbers[id]}
                      className={`px-1 py-0.5 rounded text-[10px] font-bold tabular-nums leading-none shrink-0 ${
                        isRoot
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-500/15 text-[var(--text-secondary)]'
                      }`}
                    >
                      {hierarchyNumbers[id]}
                    </span>
                  )}
                  {p.node.emoji && (
                    <span className="text-sm leading-none shrink-0">
                      {p.node.emoji}
                    </span>
                  )}
                  {p.node.priority && (
                    <span
                      className={`px-1 py-0.5 rounded text-[10px] font-bold leading-none tabular-nums shrink-0 ${
                        p.node.priority === 1
                          ? 'bg-rose-500/20 text-rose-400'
                          : p.node.priority === 2
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-sky-500/20 text-sky-400'
                      }`}
                    >
                      P{p.node.priority}
                    </span>
                  )}
                  {renderProgress(effectiveProgress, id)}
                  {rollup && (
                    <span
                      title={`Subtree progress: ${rollup.completedTasks}/${rollup.totalTasks} tasks done (${rollup.percent}%)`}
                      className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px] font-semibold tabular-nums leading-none shrink-0"
                    >
                      {rollup.completedTasks}/{rollup.totalTasks}
                    </span>
                  )}
                  {renderMarkerIcon(p.node.marker)}
                </>
              )}

              {/* Text or Inline Editor */}
              {isEditing ? (
                <textarea
                  ref={editAreaRef}
                  aria-label="Edit node text"
                  value={editDraft}
                  rows={1}
                  onChange={(e) => setEditDraft(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      onCommitEdit(id, editDraft);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      onCancelEdit();
                    }
                  }}
                  onBlur={() => onCommitEdit(id, editDraft)}
                  className="flex-1 min-w-[110px] max-w-full bg-transparent outline-none resize-none overflow-hidden text-center leading-[1.35] font-inherit break-words [overflow-wrap:anywhere]"
                />
              ) : (
                <div className="min-w-0 max-w-full shrink flex flex-col items-center gap-0.5 text-center break-words [overflow-wrap:anywhere]">
                  <div className="w-full min-w-0 max-w-full break-words [overflow-wrap:anywhere]">
                    <RichNodeText
                      text={p.node.text}
                      isRoot={isRoot}
                      readOnly={readOnly || isEditing}
                      onToggleChecklistLine={(lineIdx) =>
                        onToggleChecklistLine?.(id, lineIdx)
                      }
                    />
                  </div>
                  {((p.node.tags && p.node.tags.length > 0) || dueStatus) && (
                    <div className="no-print flex flex-wrap items-center justify-center gap-1.5 max-w-full pt-0.5">
                      {dueStatus && (
                        <span
                          title={`Due: ${p.node.dueDate}`}
                          className={`text-[10px] font-semibold tabular-nums leading-none ${
                            dueStatus.tone === 'overdue'
                              ? 'text-rose-400'
                              : dueStatus.tone === 'today'
                              ? 'text-amber-400'
                              : dueStatus.tone === 'done'
                              ? 'text-emerald-400 line-through'
                              : dueStatus.tone === 'soon'
                              ? 'text-sky-400'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {dueStatus.label}
                        </span>
                      )}
                      {(p.node.tags || []).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            onClickTag?.(tag);
                          }}
                          title={`Filter by #${tag}`}
                          className="text-[10px] font-semibold tracking-tight opacity-85 hover:opacity-100 hover:underline leading-none"
                          style={{
                            color: isRoot
                              ? themePreset.rootText
                              : themePreset.accent,
                          }}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Voice Memo, Pinned Position, Note & Hyperlink affordances */}
              {!isEditing && p.node.audioNote && (
                <button
                  type="button"
                  title="Listen to voice memo"
                  aria-label={`Open voice memo for ${p.node.text}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onOpenVoiceInspector) {
                      onOpenVoiceInspector(id);
                    } else {
                      onOpenNoteInspector(id);
                    }
                  }}
                  className="no-print p-0.5 rounded text-rose-400 hover:text-rose-300 transition-colors shrink-0"
                >
                  <IconMic size={12} />
                </button>
              )}

              {!isEditing && isPinned && (
                <span
                  title={`Pinned offset (${p.node.dx || 0}, ${p.node.dy || 0})`}
                  className="no-print p-0.5 rounded text-amber-400 shrink-0"
                  aria-label="Manually pinned position"
                >
                  <IconMovePin size={11} />
                </span>
              )}

              {!isEditing && p.node.notes?.trim() && (
                <button
                  type="button"
                  title="View / edit node note"
                  aria-label={`Open note for ${p.node.text}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenNoteInspector(id);
                  }}
                  className="no-print p-0.5 rounded text-slate-400 hover:text-sky-400 transition-colors shrink-0"
                >
                  <IconNote size={12} />
                </button>
              )}

              {!isEditing && p.node.hyperlink?.trim() && (
                <a
                  href={p.node.hyperlink}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={p.node.hyperlink}
                  aria-label={`Open link ${p.node.hyperlink}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  className="no-print p-0.5 rounded text-sky-400 hover:text-sky-300 transition-colors shrink-0"
                >
                  <IconExternalLink size={12} />
                </a>
              )}

              {!isEditing && p.node.linkedMapId && (
                <button
                  type="button"
                  title="Jump to linked Mind Map"
                  aria-label="Open linked mind map"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenLinkedMap?.(p.node.linkedMapId!);
                  }}
                  className="no-print p-0.5 rounded text-emerald-400 hover:text-emerald-300 transition-colors shrink-0"
                >
                  <IconMapLink size={12} />
                </button>
              )}
              </div>

              {/* Collapse / Expand Pill Button */}
              {!isRoot && hasChildren && (
                <button
                  type="button"
                  aria-label={
                    p.node.collapsed
                      ? `Expand ${p.node.text} (${p.hiddenDescendantCount} hidden)`
                      : `Collapse ${p.node.text}`
                  }
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCollapse(id);
                  }}
                  style={{
                    backgroundColor: p.node.collapsed
                      ? p.branchColor
                      : 'var(--bg-panel-solid)',
                    borderColor: p.branchColor,
                    color: p.node.collapsed ? '#0E1015' : 'var(--text-primary)',
                  }}
                  className={`no-print absolute ${foldSideClass} ${foldVertClass} h-5 min-w-5 px-1 rounded-full border text-[10px] font-bold tabular-nums flex items-center justify-center shadow-sm transition-opacity ${
                    p.node.collapsed
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                  }`}
                >
                  {p.node.collapsed ? `+${p.hiddenDescendantCount}` : '−'}
                </button>
              )}
            </div>
          );
        })}

        {/* Elevated SVG Layer for Cross-Link Labels above nodes */}
        <svg
          width="1"
          height="1"
          className="overflow-visible pointer-events-none absolute top-0 left-0 z-20"
        >
          {doc.crossLinks.map((cl) => {
            if (!cl.label?.trim()) return null;
            const from = layout.positionedNodes[cl.fromId];
            const to = layout.positionedNodes[cl.toId];
            if (!from || !to) return null;
            const geom = computeCrossLinkGeometry(from, to);
            const isSel = selectedCrossLinkId === cl.id;
            const stroke = isSel
              ? themePreset.accent
              : cl.color || themePreset.linkColor;
            const boxW = Math.max(74, cl.label.length * 6.8 + 20);
            return (
              <g
                key={`label-${cl.id}`}
                transform={`translate(${geom.midX}, ${geom.midY})`}
                className="pointer-events-auto cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectNodes([], cl.id);
                }}
              >
                <rect
                  x={-boxW / 2}
                  y={-11}
                  width={boxW}
                  height={22}
                  rx={6}
                  fill={themePreset.nodeBg}
                  stroke={stroke}
                  strokeWidth={isSel ? 1.5 : 1}
                />
                <text
                  x={0}
                  y={3.5}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={500}
                  fill={themePreset.textPrimary}
                >
                  {cl.label}
                </text>
              </g>
            );
          })}

          {/* Pen ink strokes rendered crisp above nodes */}
          {(doc.sketches || []).map((sk) => {
            if (sk.tool !== 'pen') return null;
            const d = buildSmoothSketchPath(sk.points);
            if (!d) return null;
            return (
              <path
                key={sk.id}
                data-sketch-id={sk.id}
                d={d}
                fill="none"
                stroke={sk.color}
                strokeWidth={sk.width}
                strokeOpacity={sk.opacity ?? 0.95}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
          {activeStroke && drawTool === 'pen' && (
            <path
              d={buildSmoothSketchPath(activeStroke)}
              fill="none"
              stroke={drawColor}
              strokeWidth={drawWidth === 'bold' ? 5 : 2.6}
              strokeOpacity={0.95}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {/* World-Space Floating Sticky Notes */}
        {(doc.stickyNotes || []).map((sticky) => (
          <div
            key={sticky.id}
            data-sticky-id={sticky.id}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: `${sticky.x}px`,
              top: `${sticky.y}px`,
              width: `${sticky.width || 210}px`,
              backgroundColor: sticky.color || '#FEF08A',
            }}
            className="no-print absolute z-20 rounded-xl border border-black/15 shadow-lg text-slate-900 flex flex-col overflow-hidden"
          >
            <div
              onPointerDown={(e) => {
                e.stopPropagation();
                if (readOnly) return;
                setStickyDrag({
                  stickyId: sticky.id,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  origX: sticky.x,
                  origY: sticky.y,
                });
              }}
              className={`flex items-center justify-between px-2.5 py-1.5 border-b border-black/10 ${
                readOnly ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
              }`}
            >
              <div className="flex items-center gap-1">
                {!readOnly &&
                  STICKY_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Sticky note color ${hex}`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateStickyNote?.(sticky.id, { color: hex });
                      }}
                      style={{ backgroundColor: hex }}
                      className={`w-3 h-3 rounded-full border border-black/25 ${
                        sticky.color === hex ? 'ring-1 ring-slate-900 scale-110' : ''
                      }`}
                    />
                  ))}
              </div>
              {!readOnly && (
                <button
                  type="button"
                  aria-label="Delete sticky note"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteStickyNote?.(sticky.id);
                  }}
                  className="p-0.5 rounded text-slate-700 hover:bg-black/10"
                >
                  <IconClose size={11} />
                </button>
              )}
            </div>
            <textarea
              aria-label="Sticky note text"
              readOnly={readOnly}
              rows={4}
              placeholder="Write freeform sticky note..."
              value={sticky.text}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) =>
                onUpdateStickyNote?.(sticky.id, { text: e.target.value })
              }
              className="w-full p-2.5 bg-transparent text-xs leading-snug text-slate-900 placeholder:text-slate-600/75 outline-none resize-y select-text"
            />
          </div>
        ))}
      </div>

      {/* Marquee Selection Box */}
      {marquee && (
        <div
          className="pointer-events-none absolute border border-sky-400 bg-sky-400/15 rounded-sm z-40"
          style={{
            left: Math.min(marquee.startX, marquee.currX),
            top: Math.min(marquee.startY, marquee.currY),
            width: Math.abs(marquee.currX - marquee.startX),
            height: Math.abs(marquee.currY - marquee.startY),
          }}
        />
      )}

      {/* Floating Dragged Node Ghost (reparent mode only) */}
      {nodeDrag?.active && nodeDrag.mode === 'reparent' && (
        <div
          className="pointer-events-none fixed z-50 px-3 py-1.5 rounded-lg border border-sky-400 bg-[var(--bg-panel-solid)] text-xs font-semibold shadow-xl opacity-90"
          style={{
            left: nodeDrag.currScreenX + 12,
            top: nodeDrag.currScreenY + 12,
          }}
        >
          {doc.nodes[nodeDrag.nodeId]?.text.split('\n')[0] || 'Moving node'}
        </div>
      )}

      {/* Floating Quick-Action Mini-Toolbar Above Single Selected Node */}
      {!readOnly &&
        !editingNodeId &&
        interactionMode === 'select' &&
        !linkingFromId &&
        !nodeDrag?.active &&
        selectedIds.length === 1 &&
        (() => {
          const selId = selectedIds[0];
          const p = layout.positionedNodes[selId];
          if (!p) return null;
          const isRoot = selId === doc.rootId;
          const isDone = p.node.progress === 'done';
          const isPinned =
            Math.abs(p.node.dx || 0) > 1 || Math.abs(p.node.dy || 0) > 1;
          const rawLeft = p.cx * viewport.zoom + viewport.x;
          const topAbove = p.y * viewport.zoom + viewport.y - 44;
          const topBelow = (p.y + p.height) * viewport.zoom + viewport.y + 8;
          const resolvedTop = topAbove >= 62 ? topAbove : topBelow;
          return (
            <div
              role="toolbar"
              aria-label="Node quick actions"
              data-testid="node-quick-bar"
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                left: `${rawLeft}px`,
                top: `${resolvedTop}px`,
                transform: 'translateX(-50%)',
              }}
              className="no-print absolute z-30 flex items-center gap-1 px-1.5 py-1 rounded-xl hud-panel shadow-xl"
            >
              {onQuickAddChild && (
                <button
                  type="button"
                  title="Add child topic (Tab)"
                  aria-label="Quick add child"
                  onClick={() => onQuickAddChild(selId)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] transition-colors whitespace-nowrap"
                >
                  <IconPlus size={12} />
                  <span>Child</span>
                </button>
              )}
              {onQuickUpdateNode && (
                <>
                  <div className="w-px h-3.5 bg-[var(--border-panel)]" />
                  <div className="flex items-center gap-1 px-1">
                    {QUICK_NODE_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Set color ${hex}`}
                        onClick={() => onQuickUpdateNode(selId, { color: hex })}
                        style={{ backgroundColor: hex }}
                        className={`w-3.5 h-3.5 rounded-full transition-transform hover:scale-115 ${
                          p.node.color === hex
                            ? 'ring-2 ring-white/90 scale-110'
                            : ''
                        }`}
                      />
                    ))}
                  </div>
                  <div className="w-px h-3.5 bg-[var(--border-panel)]" />
                  <button
                    type="button"
                    title={isDone ? 'Clear Done' : 'Mark Done'}
                    aria-label="Quick toggle done"
                    onClick={() =>
                      onQuickUpdateNode(selId, {
                        progress: isDone ? undefined : 'done',
                      })
                    }
                    className={`p-1.5 rounded-lg transition-colors ${
                      isDone
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)] hover:text-emerald-400'
                    }`}
                  >
                    <IconCheck size={12} />
                  </button>
                </>
              )}
              {isPinned && onMoveNodeOffset && (
                <button
                  type="button"
                  title="Reset manual pin position"
                  aria-label="Unpin node position"
                  onClick={() => onMoveNodeOffset(selId, 0, 0)}
                  className="p-1.5 rounded-lg text-amber-400 hover:bg-amber-500/15 transition-colors"
                >
                  <IconMovePin size={12} />
                </button>
              )}
              {!isRoot && onQuickDeleteNode && (
                <button
                  type="button"
                  title="Delete topic (Del)"
                  aria-label="Quick delete node"
                  onClick={() => onQuickDeleteNode(selId)}
                  className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                >
                  <IconTrash size={12} />
                </button>
              )}
            </div>
          );
        })()}

      {/* Floating Freehand Draw Brush Toolbar */}
      {!readOnly && interactionMode === 'draw' && (
        <div
          role="toolbar"
          aria-label="Drawing brush options"
          data-testid="draw-brush-bar"
          onPointerDown={(e) => e.stopPropagation()}
          className="no-print fixed top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hud-panel shadow-xl max-w-[calc(100vw-24px)] overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setDrawTool('pen')}
            aria-label="Pen brush"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              drawTool === 'pen'
                ? 'bg-sky-500 text-white'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]'
            }`}
          >
            <IconPen size={13} />
            <span>Pen</span>
          </button>
          <button
            type="button"
            onClick={() => setDrawTool('highlighter')}
            aria-label="Highlighter brush"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              drawTool === 'highlighter'
                ? 'bg-amber-500 text-slate-950'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-panel-hover)]'
            }`}
          >
            <IconHighlighter size={13} />
            <span>Highlight</span>
          </button>

          <div className="w-px h-4 bg-[var(--border-panel)]" />

          <div className="flex items-center gap-1">
            {INK_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Ink color ${hex}`}
                onClick={() => setDrawColor(hex)}
                style={{ backgroundColor: hex }}
                className={`w-4 h-4 rounded-full transition-transform hover:scale-110 shrink-0 ${
                  drawColor === hex
                    ? 'ring-2 ring-white scale-110'
                    : 'opacity-80'
                }`}
              />
            ))}
          </div>

          <div className="w-px h-4 bg-[var(--border-panel)]" />

          <button
            type="button"
            onClick={() =>
              setDrawWidth((w) => (w === 'thin' ? 'bold' : 'thin'))
            }
            aria-label="Toggle stroke thickness"
            className="px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] whitespace-nowrap"
          >
            {drawWidth === 'thin' ? 'Thin' : 'Bold'}
          </button>

          {(doc.sketches?.length || 0) > 0 && (
            <>
              <div className="w-px h-4 bg-[var(--border-panel)]" />
              <button
                type="button"
                aria-label="Undo ink stroke"
                onClick={() => onUndoSketchStroke?.()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] whitespace-nowrap"
              >
                <IconUndo size={12} />
                <span>Undo Ink</span>
              </button>
              <button
                type="button"
                aria-label="Clear all ink"
                onClick={() => onClearSketches?.()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-rose-400 hover:bg-rose-500/15 whitespace-nowrap"
              >
                <IconEraser size={12} />
                <span>Clear</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
