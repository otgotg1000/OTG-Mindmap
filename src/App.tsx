import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CanvasPattern,
  CustomTemplate,
  InteractionMode,
  LayoutDensity,
  LayoutMode,
  LineStyle,
  MapFilterState,
  MapSnapshot,
  MindMapDocument,
  NodeSize,
  PriorityLevel,
  ThemeMode,
  ViewportState,
} from './types/mindmap';
import { BRANCH_PALETTE, getThemePreset, THEME_PRESETS } from './engine/colors';
import { computeMindMapLayout } from './engine/layout';
import { compressImageFileToDataUrl } from './engine/imageUtils';
import {
  exportMapAsDeckHtml,
  exportMapAsHtml,
  exportMapAsMermaid,
  exportMapAsOpml,
  exportTasksAsCsvFile,
} from './engine/export';
import { createSampleWelcomeMap } from './engine/sampleMap';
import {
  deleteCustomTemplate,
  deleteMapFromStorage,
  deleteMapSnapshot,
  getAllMaps,
  getCustomTemplates,
  getMapSnapshots,
  loadPreferences,
  saveCustomTemplate,
  saveMap,
  saveMapSnapshot,
  savePreferences,
} from './engine/storage';
import {
  addChildNode,
  addCrossLink,
  addInboxItem,
  addSiblingNode,
  addSketchStroke,
  addStickyNote,
  addSummaryBracket,
  applyStyleToBranch,
  applyStyleToSiblings,
  autoBalanceSides,
  batchUpdateNodes,
  buildHoistedDocument,
  buildPresentationSequence,
  clearSketchStrokes,
  cloneSubtreeSnapshot,
  collapseToDepth,
  collectAllTags,
  computeFilterMatchIds,
  computeHierarchyNumbers,
  countPinnedNodes,
  cycleNodeProgress,
  deleteCrossLink,
  deleteInboxItem,
  deleteNodes,
  deleteStickyNote,
  deleteSummaryBracket,
  duplicateSubtree,
  expandAncestors,
  exportSubtreeAsIndentedText,
  findAndReplaceInMap,
  generateId,
  groupNodesIntoParent,
  insertBulletListAsChildren,
  instantiateCustomTemplate,
  KanbanColumnId,
  mergeMapAsSubtree,
  moveKanbanTaskToColumn,
  pasteSubtree,
  promoteInboxItemToNode,
  reorderSibling,
  reparentNode,
  resetAllNodeOffsets,
  sanitizeTemplateDoc,
  SubtreeSnapshot,
  toggleCollapse,
  toggleNodeTextCheckbox,
  undoLastSketchStroke,
  updateCrossLink,
  updateNode,
  updateStickyNote,
} from './engine/treeOps';
import { MINDMAP_TEMPLATES } from './engine/templates';
import { useHistory } from './hooks/useHistory';
import { usePWAInstall } from './hooks/usePWAInstall';
import { CanvasViewport } from './components/CanvasViewport';
import { OutlineSidebar } from './components/OutlineSidebar';
import { InspectorPanel } from './components/InspectorPanel';
import { MiniMap } from './components/MiniMap';
import { CommandPalette } from './components/CommandPalette';
import { MapsDrawer } from './components/MapsDrawer';
import { ExportModal } from './components/ExportModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { ContextMenu, ContextMenuItem } from './components/ContextMenu';
import { PresentationBar } from './components/PresentationBar';
import { HistoryModal } from './components/HistoryModal';
import { FindReplaceModal } from './components/FindReplaceModal';
import { KanbanModal } from './components/KanbanModal';
import { NotesDrawer } from './components/NotesDrawer';
import { FocusTimerWidget } from './components/FocusTimerWidget';
import { InboxDrawer } from './components/InboxDrawer';
import { InsightsModal } from './components/InsightsModal';
import { TimelineModal } from './components/TimelineModal';
import { FlashcardsModal } from './components/FlashcardsModal';
import {
  IconBalance,
  IconBoundary,
  IconCalendar,
  IconChart,
  IconChild,
  IconClock,
  IconClose,
  IconCrosshair,
  IconCursor,
  IconDownload,
  IconFilter,
  IconFishbone,
  IconFit,
  IconFlashcards,
  IconFocus,
  IconFocusBranch,
  IconFolders,
  IconGroup,
  IconHand,
  IconHelp,
  IconHistory,
  IconInbox,
  IconInstall,
  IconKanban,
  IconLinkArrow,
  IconLock,
  IconLogicLayout,
  IconLogo,
  IconMapLayout,
  IconMinus,
  IconMovePin,
  IconNote,
  IconOrgLayout,
  IconOutline,
  IconPalette,
  IconPen,
  IconPlay,
  IconPlus,
  IconRedo,
  IconReplace,
  IconSearch,
  IconSibling,
  IconSliders,
  IconStickyNote,
  IconUndo,
  IconUnlock,
} from './components/Icons';

export default function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);
  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [density, setDensity] = useState<LayoutDensity>(initialPrefs.density);
  const [canvasPattern, setCanvasPattern] = useState<CanvasPattern>(
    initialPrefs.canvasPattern
  );
  const [maps, setMaps] = useState<MindMapDocument[]>(() => [
    createSampleWelcomeMap(),
  ]);
  const [activeMapId, setActiveMapId] = useState<string>(
    initialPrefs.activeMapId
  );
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  const {
    state: doc,
    canUndo,
    canRedo,
    set: setDoc,
    reset: resetDoc,
    undo,
    redo,
  } = useHistory<MindMapDocument>(maps[0]);

  const [measuredSizes, setMeasuredSizes] = useState<Record<string, NodeSize>>(
    {}
  );
  const [viewport, setViewport] = useState<ViewportState>(() => ({
    x: typeof window !== 'undefined' ? window.innerWidth / 2 : 600,
    y: typeof window !== 'undefined' ? window.innerHeight / 2 : 400,
    zoom: 1,
  }));
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>(
    () => ({
      width: typeof window !== 'undefined' ? window.innerWidth : 1440,
      height: typeof window !== 'undefined' ? window.innerHeight : 900,
    })
  );

  // Selection & Modes
  const [selectedIds, setSelectedIds] = useState<string[]>([doc.rootId]);
  const [selectedCrossLinkId, setSelectedCrossLinkId] = useState<string | null>(
    null
  );
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [interactionMode, setInteractionMode] =
    useState<InteractionMode>('select');
  const [focusMode, setFocusMode] = useState(false);
  const [linkingFromId, setLinkingFromId] = useState<string | null>(null);
  const [filter, setFilter] = useState<MapFilterState>({});

  // Drawers, Popovers & Modals
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'style' | 'notes'>('style');
  const [minimapCollapsed, setMinimapCollapsed] = useState(
    initialPrefs.minimapCollapsed
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [mapsDrawerOpen, setMapsDrawerOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [iosInstallOpen, setIosInstallOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [kanbanOpen, setKanbanOpen] = useState(false);
  const [notesDrawerOpen, setNotesDrawerOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [hoistNodeId, setHoistNodeId] = useState<string | null>(null);
  const [printOutlineActive, setPrintOutlineActive] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);

  // Local Version History Snapshots
  const [snapshots, setSnapshots] = useState<MapSnapshot[]>([]);
  const lastAutoSnapRef = useRef<{ mapId: string; updatedAt: number }>({
    mapId: initialPrefs.activeMapId,
    updatedAt: 0,
  });

  // Context Menu, Subtree Clipboard, & Presentation Walkthrough
  const [contextMenu, setContextMenu] = useState<
    | { kind: 'node'; nodeId: string; x: number; y: number }
    | { kind: 'canvas'; x: number; y: number }
    | null
  >(null);
  const [clipboardSubtree, setClipboardSubtree] =
    useState<SubtreeSnapshot | null>(null);
  const [presentationIdx, setPresentationIdx] = useState<number | null>(null);
  const isPresenting = presentationIdx !== null;
  const pendingPresentationFocusRef = useRef<string | null>(null);

  // Editable Title
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(doc.title);

  // Toast Feedback
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const isLocked = Boolean(doc.locked);
  const notifyLocked = useCallback(() => {
    notify('Map is locked (Read-Only)');
  }, [notify]);

  const { isInstallable, isInstalled, isIOS, isOnline, install } =
    usePWAInstall();

  // Sync theme on <html> & <meta name="theme-color">
  useEffect(() => {
    const preset = getThemePreset(theme);
    const html = document.documentElement;
    html.dataset.theme = theme;
    if (preset.isDark) html.classList.add('dark');
    else html.classList.remove('dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', preset.bg);
    }
    savePreferences({ theme });
  }, [theme]);

  // Persist layout density & canvas pattern preferences
  useEffect(() => {
    savePreferences({ density });
  }, [density]);

  useEffect(() => {
    savePreferences({ canvasPattern });
  }, [canvasPattern]);

  // Close Top-Right popovers when clicking outside
  const topRightHudRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!appearanceOpen && !filterOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        topRightHudRef.current &&
        !topRightHudRef.current.contains(e.target as Node)
      ) {
        setAppearanceOpen(false);
        setFilterOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [appearanceOpen, filterOpen]);

  // Track window dimensions for mini-map & fit-to-screen
  useEffect(() => {
    const onResize = () => {
      setCanvasSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Load persisted maps from IndexedDB on mount
  const hydratedRef = useRef(false);
  useEffect(() => {
    let mounted = true;
    getAllMaps().then((loaded) => {
      if (!mounted || loaded.length === 0) return;
      setMaps(loaded);
      const target =
        loaded.find((m) => m.id === initialPrefs.activeMapId) || loaded[0];
      setActiveMapId(target.id);
      resetDoc(target);
      setTitleDraft(target.title);
      setSelectedIds([target.rootId]);
      hydratedRef.current = true;
    });
    getCustomTemplates().then((loaded) => {
      if (mounted) setCustomTemplates(loaded);
    });
    return () => {
      mounted = false;
    };
  }, [initialPrefs.activeMapId, resetDoc]);

  // Load snapshots for active map & run periodic auto-snapshot every 5 minutes when edited
  useEffect(() => {
    let active = true;
    getMapSnapshots(activeMapId).then((loaded) => {
      if (active) setSnapshots(loaded);
    });
    return () => {
      active = false;
    };
  }, [activeMapId]);

  const docLatestRef = useRef(doc);
  docLatestRef.current = doc;

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = docLatestRef.current;
      if (!hydratedRef.current) return;
      if (
        lastAutoSnapRef.current.mapId === current.id &&
        lastAutoSnapRef.current.updatedAt === current.updatedAt
      ) {
        return;
      }
      const snap: MapSnapshot = {
        id: generateId('snap'),
        mapId: current.id,
        createdAt: Date.now(),
        label: 'Auto-Snapshot',
        nodeCount: Object.keys(current.nodes).length,
        doc: JSON.parse(JSON.stringify(current)),
      };
      lastAutoSnapRef.current = {
        mapId: current.id,
        updatedAt: current.updatedAt,
      };
      saveMapSnapshot(snap).then((list) => setSnapshots(list));
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-save active map to IndexedDB (debounced 250ms)
  useEffect(() => {
    if (!hydratedRef.current) return;
    setSaveState('saving');
    setMaps((prev) => {
      const idx = prev.findIndex((m) => m.id === doc.id);
      if (idx === -1) return [doc, ...prev];
      const next = [...prev];
      next[idx] = doc;
      return next;
    });
    const timer = window.setTimeout(() => {
      saveMap(doc).then(() => setSaveState('saved'));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [doc]);

  // Clear invalid hoist branch if deleted or undone
  useEffect(() => {
    if (hoistNodeId && (!doc.nodes[hoistNodeId] || hoistNodeId === doc.rootId)) {
      setHoistNodeId(null);
    }
  }, [doc.nodes, doc.rootId, hoistNodeId]);

  const hoisted = useMemo(
    () => buildHoistedDocument(doc, hoistNodeId),
    [doc, hoistNodeId]
  );
  const effectiveDoc = hoisted.doc;

  // Compute collision-free layout
  const layout = useMemo(
    () => computeMindMapLayout(effectiveDoc, measuredSizes, density),
    [effectiveDoc, measuredSizes, density]
  );

  // Filter & tags calculation
  const allMapTags = useMemo(() => collectAllTags(doc), [doc]);
  const filterResult = useMemo(
    () => computeFilterMatchIds(effectiveDoc, filter),
    [effectiveDoc, filter]
  );
  const activeFilterCount =
    (filter.priority !== undefined ? 1 : 0) +
    (filter.progress !== undefined ? 1 : 0) +
    (filter.tag ? 1 : 0);
  const pinnedCount = useMemo(() => countPinnedNodes(doc), [doc]);
  const hierarchyNumbers = useMemo(
    () => (effectiveDoc.autoNumbering ? computeHierarchyNumbers(effectiveDoc) : {}),
    [effectiveDoc]
  );
  const outlineNumbers = useMemo(
    () => (doc.autoNumbering ? computeHierarchyNumbers(doc) : {}),
    [doc]
  );

  // Merge DOM node measurements only when dimensions actually differ by >= 2px
  const handleMeasuredSizes = useCallback(
    (incoming: Record<string, NodeSize>) => {
      setMeasuredSizes((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const [id, sz] of Object.entries(incoming)) {
          const cur = prev[id];
          if (
            !cur ||
            Math.abs(cur.width - sz.width) >= 2 ||
            Math.abs(cur.height - sz.height) >= 2
          ) {
            next[id] = sz;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    []
  );

  // Smooth animated viewport transition
  const vpAnimRef = useRef<number | null>(null);
  const vpCurrentRef = useRef(viewport);
  vpCurrentRef.current = viewport;

  const animateViewportTo = useCallback((target: ViewportState) => {
    if (vpAnimRef.current) cancelAnimationFrame(vpAnimRef.current);
    const start = { ...vpCurrentRef.current };
    const startTime = performance.now();
    const duration = 220;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setViewport({
        x: start.x + (target.x - start.x) * ease,
        y: start.y + (target.y - start.y) * ease,
        zoom: start.zoom + (target.zoom - start.zoom) * ease,
      });
      if (t < 1) {
        vpAnimRef.current = requestAnimationFrame(step);
      } else {
        vpAnimRef.current = null;
      }
    };
    vpAnimRef.current = requestAnimationFrame(step);
  }, []);

  const fitToScreen = useCallback(() => {
    const padX = 110;
    const padY = 110;
    const availW = Math.max(200, canvasSize.width - padX * 2);
    const availH = Math.max(200, canvasSize.height - padY * 2);
    const b = layout.bounds;
    const zoom = Math.min(
      1.35,
      Math.max(0.2, Math.min(availW / b.width, availH / b.height))
    );
    const cx = b.minX + b.width / 2;
    const cy = b.minY + b.height / 2;
    animateViewportTo({
      zoom,
      x: canvasSize.width / 2 - cx * zoom,
      y: canvasSize.height / 2 - cy * zoom,
    });
  }, [animateViewportTo, canvasSize.height, canvasSize.width, layout.bounds]);

  const centerOnNode = useCallback(
    (nodeId: string, zoomOverride?: number) => {
      const p = layout.positionedNodes[nodeId];
      if (!p) return;
      const z = zoomOverride ?? vpCurrentRef.current.zoom;
      animateViewportTo({
        zoom: z,
        x: canvasSize.width / 2 - p.cx * z,
        y: canvasSize.height / 2 - p.cy * z,
      });
    },
    [animateViewportTo, canvasSize.height, canvasSize.width, layout.positionedNodes]
  );

  const pendingHoistFitRef = useRef(false);
  useEffect(() => {
    if (!pendingHoistFitRef.current) return;
    pendingHoistFitRef.current = false;
    fitToScreen();
  }, [fitToScreen, hoistNodeId]);

  const handleHoistNode = useCallback(
    (targetId: string | null) => {
      if (!targetId || targetId === doc.rootId || !doc.nodes[targetId]) {
        if (hoistNodeId !== null) {
          pendingHoistFitRef.current = true;
          setHoistNodeId(null);
          setSelectedIds([doc.rootId]);
          setMeasuredSizes({});
          notify('Exited Branch Focus');
        }
        return;
      }
      pendingHoistFitRef.current = true;
      setHoistNodeId(targetId);
      setSelectedIds([targetId]);
      setSelectedCrossLinkId(null);
      setMeasuredSizes({});
      notify(`Focused on "${doc.nodes[targetId].text.split('\n')[0]}"`);
    },
    [doc.nodes, doc.rootId, hoistNodeId, notify]
  );

  const panToWorldPoint = useCallback(
    (wx: number, wy: number) => {
      const z = vpCurrentRef.current.zoom;
      setViewport({
        zoom: z,
        x: canvasSize.width / 2 - wx * z,
        y: canvasSize.height / 2 - wy * z,
      });
    },
    [canvasSize.height, canvasSize.width]
  );

  // Fit map cleanly on initial mount or map switch
  const initialFittedMapRef = useRef<string | null>(null);
  useEffect(() => {
    if (initialFittedMapRef.current !== doc.id && layout.orderedNodeIds.length > 0) {
      initialFittedMapRef.current = doc.id;
      const padX = 120;
      const padY = 120;
      const availW = Math.max(200, canvasSize.width - padX * 2);
      const availH = Math.max(200, canvasSize.height - padY * 2);
      const b = layout.bounds;
      const zoom = Math.min(
        1,
        Math.max(0.25, Math.min(availW / b.width, availH / b.height))
      );
      const cx = b.minX + b.width / 2;
      const cy = b.minY + b.height / 2;
      setViewport({
        zoom,
        x: canvasSize.width / 2 - cx * zoom,
        y: canvasSize.height / 2 - cy * zoom,
      });
    }
  }, [doc.id, layout.bounds, layout.orderedNodeIds.length, canvasSize.width, canvasSize.height]);

  // Tree Action Handlers
  const primarySelectedId = selectedIds[0] || doc.rootId;
  const selectedNode = doc.nodes[primarySelectedId] || null;
  const selectedCrossLink =
    doc.crossLinks.find((cl) => cl.id === selectedCrossLinkId) || null;

  const handleAddChild = useCallback(
    (parentId = primarySelectedId) => {
      if (isLocked) {
        notifyLocked();
        return;
      }
      const { doc: next, newNodeId } = addChildNode(doc, parentId, 'New Idea');
      setDoc(next);
      setSelectedIds([newNodeId]);
      setSelectedCrossLinkId(null);
      setEditingNodeId(newNodeId);
    },
    [doc, isLocked, notifyLocked, primarySelectedId, setDoc]
  );

  const handleAddSibling = useCallback(
    (nodeId = primarySelectedId) => {
      if (isLocked) {
        notifyLocked();
        return;
      }
      const { doc: next, newNodeId } = addSiblingNode(doc, nodeId, 'New Topic');
      setDoc(next);
      setSelectedIds([newNodeId]);
      setSelectedCrossLinkId(null);
      setEditingNodeId(newNodeId);
    },
    [doc, isLocked, notifyLocked, primarySelectedId, setDoc]
  );

  const handleDeleteSelection = useCallback(() => {
    if (isLocked) {
      notifyLocked();
      return;
    }
    if (selectedCrossLinkId) {
      setDoc(deleteCrossLink(doc, selectedCrossLinkId));
      setSelectedCrossLinkId(null);
      notify('Deleted relationship');
      return;
    }
    const deletable = selectedIds.filter((id) => id !== doc.rootId);
    if (deletable.length === 0) return;
    const { doc: next, nextSelectedId } = deleteNodes(doc, deletable);
    setDoc(next);
    setSelectedIds([nextSelectedId]);
  }, [doc, isLocked, notify, notifyLocked, selectedCrossLinkId, selectedIds, setDoc]);

  const handleCommitEdit = useCallback(
    (nodeId: string, rawText: string) => {
      setEditingNodeId(null);
      if (isLocked) return;
      const trimmed = rawText.trim();
      const existing = doc.nodes[nodeId];
      if (!existing) return;
      const finalText = trimmed || existing.text;
      if (finalText !== existing.text) {
        let next = updateNode(doc, nodeId, { text: finalText });
        if (nodeId === doc.rootId && doc.title === existing.text) {
          next = { ...next, title: finalText.split('\n')[0] };
          setTitleDraft(next.title);
        }
        setDoc(next);
      }
    },
    [doc, isLocked, setDoc]
  );

  const handleAddStickyNoteAtCenter = useCallback(() => {
    if (isLocked) {
      notifyLocked();
      return;
    }
    const idx = doc.stickyNotes?.length || 0;
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const centerWorldX = layout.bounds.minX + layout.bounds.width / 2;
    const wx = Math.round(
      centerWorldX - 105 + (col === 0 ? 0 : col === 1 ? -232 : 232)
    );
    const wy = Math.round(layout.bounds.maxY + 32 + row * 144);
    const { doc: next } = addStickyNote(doc, wx, wy, '');
    setDoc(next);
    // Pan gently if the bottom of the new sticky note falls below the visible canvas
    const screenBottom = viewport.y + (wy + 140) * viewport.zoom;
    if (screenBottom > canvasSize.height - 56) {
      setViewport((vp) => ({
        ...vp,
        y: vp.y - (screenBottom - (canvasSize.height - 56)),
      }));
    }
    notify('Added floating sticky note');
  }, [
    canvasSize.height,
    doc,
    isLocked,
    layout.bounds.maxY,
    layout.bounds.minX,
    layout.bounds.width,
    notify,
    notifyLocked,
    setDoc,
    viewport.y,
    viewport.zoom,
  ]);

  const handleToggleLock = useCallback(() => {
    const nextLocked = !isLocked;
    setEditingNodeId(null);
    setLinkingFromId(null);
    setDoc({ ...doc, locked: nextLocked, updatedAt: Date.now() });
    notify(nextLocked ? 'Read-Only Lock enabled' : 'Map unlocked for editing');
  }, [doc, isLocked, notify, setDoc]);

  const handleAutoBalance = useCallback(() => {
    if (isLocked) {
      notifyLocked();
      return;
    }
    setDoc(autoBalanceSides(doc));
    notify('Auto-balanced left & right branches');
  }, [doc, isLocked, notify, notifyLocked, setDoc]);

  const handleJumpToNode = useCallback(
    (nodeId: string) => {
      if (hoistNodeId && !effectiveDoc.nodes[nodeId]) {
        setHoistNodeId(null);
      }
      const expanded = expandAncestors(doc, nodeId);
      if (expanded !== doc) setDoc(expanded, false);
      setSelectedIds([nodeId]);
      setSelectedCrossLinkId(null);
      requestAnimationFrame(() => {
        centerOnNode(nodeId, Math.max(0.85, vpCurrentRef.current.zoom));
      });
    },
    [centerOnNode, doc, effectiveDoc.nodes, hoistNodeId, setDoc]
  );

  // Presentation Walkthrough Sequence & Controls
  const presentationSeq = useMemo(() => buildPresentationSequence(doc), [doc]);

  const goToSlide = useCallback(
    (idx: number) => {
      if (presentationSeq.length === 0) return;
      const clamped = Math.max(0, Math.min(presentationSeq.length - 1, idx));
      const targetId = presentationSeq[clamped];
      if (!targetId) return;
      const expanded = expandAncestors(doc, targetId);
      if (expanded !== doc) {
        setDoc(expanded, false);
      }
      setPresentationIdx(clamped);
      setSelectedIds([targetId]);
      setSelectedCrossLinkId(null);
      pendingPresentationFocusRef.current = targetId;
    },
    [doc, presentationSeq, setDoc]
  );

  const startPresentation = useCallback(() => {
    setContextMenu(null);
    setEditingNodeId(null);
    const startIdx = Math.max(0, presentationSeq.indexOf(primarySelectedId));
    goToSlide(startIdx);
  }, [goToSlide, presentationSeq, primarySelectedId]);

  const exitPresentation = useCallback(() => {
    setPresentationIdx(null);
    pendingPresentationFocusRef.current = null;
    fitToScreen();
  }, [fitToScreen]);

  useEffect(() => {
    if (presentationIdx === null || !pendingPresentationFocusRef.current) return;
    const targetId = pendingPresentationFocusRef.current;
    if (layout.positionedNodes[targetId]) {
      pendingPresentationFocusRef.current = null;
      centerOnNode(targetId, 1.15);
    }
  }, [centerOnNode, layout.positionedNodes, presentationIdx]);

  const handleSaveSnapshot = useCallback(
    async (label: string) => {
      const snap: MapSnapshot = {
        id: generateId('snap'),
        mapId: doc.id,
        createdAt: Date.now(),
        label,
        nodeCount: Object.keys(doc.nodes).length,
        doc: JSON.parse(JSON.stringify(doc)),
      };
      lastAutoSnapRef.current = { mapId: doc.id, updatedAt: doc.updatedAt };
      const nextList = await saveMapSnapshot(snap);
      setSnapshots(nextList);
      notify(`Saved snapshot "${label}"`);
    },
    [doc, notify]
  );

  const handleRestoreSnapshot = useCallback(
    async (snap: MapSnapshot) => {
      // Save safety checkpoint before restoring
      const checkpoint: MapSnapshot = {
        id: generateId('snap'),
        mapId: doc.id,
        createdAt: Date.now(),
        label: 'Before Restore',
        nodeCount: Object.keys(doc.nodes).length,
        doc: JSON.parse(JSON.stringify(doc)),
      };
      await saveMapSnapshot(checkpoint);

      const restoredDoc: MindMapDocument = {
        ...JSON.parse(JSON.stringify(snap.doc)),
        updatedAt: Date.now(),
      };
      setDoc(restoredDoc);
      setTitleDraft(restoredDoc.title);
      setSelectedIds([restoredDoc.rootId]);
      setSelectedCrossLinkId(null);
      setEditingNodeId(null);
      setHoistNodeId(null);
      setMeasuredSizes({});
      const updated = await getMapSnapshots(doc.id);
      setSnapshots(updated);
      setHistoryOpen(false);
      notify(`Restored "${snap.label}"`);
    },
    [doc, notify, setDoc]
  );

  const handleDeleteSnapshot = useCallback(
    async (snapshotId: string) => {
      const nextList = await deleteMapSnapshot(snapshotId, doc.id);
      setSnapshots(nextList);
      notify('Deleted snapshot');
    },
    [doc.id, notify]
  );

  const handleSwitchMap = useCallback(
    (id: string) => {
      const target = maps.find((m) => m.id === id);
      if (!target) return;
      saveMap(doc);
      setActiveMapId(target.id);
      savePreferences({ activeMapId: target.id });
      resetDoc(target);
      setTitleDraft(target.title);
      setSelectedIds([target.rootId]);
      setSelectedCrossLinkId(null);
      setEditingNodeId(null);
      setPresentationIdx(null);
      setHoistNodeId(null);
      setFilter({});
      setMeasuredSizes({});
    },
    [doc, maps, resetDoc]
  );

  const handleCreateMap = useCallback(
    (title: string, templateId = 'blank') => {
      saveMap(doc);
      const tpl =
        MINDMAP_TEMPLATES.find((t) => t.id === templateId) ||
        MINDMAP_TEMPLATES[0];
      const fresh = tpl.create(title);
      setMaps((prev) => [fresh, ...prev]);
      setActiveMapId(fresh.id);
      savePreferences({ activeMapId: fresh.id });
      saveMap(fresh);
      resetDoc(fresh);
      setTitleDraft(fresh.title);
      setSelectedIds([fresh.rootId]);
      setSelectedCrossLinkId(null);
      setPresentationIdx(null);
      setHoistNodeId(null);
      setFilter({});
      setMeasuredSizes({});
      notify(`Created "${fresh.title}"`);
    },
    [doc, notify, resetDoc]
  );

  const handleSaveCurrentAsTemplate = useCallback(
    async (rawName: string) => {
      const tpl = sanitizeTemplateDoc(doc, rawName || doc.title);
      const next = await saveCustomTemplate(tpl);
      setCustomTemplates(next);
      notify(`Saved template "${tpl.name}"`);
    },
    [doc, notify]
  );

  const handleCreateFromCustomTemplate = useCallback(
    (tpl: CustomTemplate, customTitle?: string) => {
      saveMap(doc);
      const fresh = instantiateCustomTemplate(tpl, customTitle);
      setMaps((prev) => [fresh, ...prev]);
      setActiveMapId(fresh.id);
      savePreferences({ activeMapId: fresh.id });
      saveMap(fresh);
      resetDoc(fresh);
      setTitleDraft(fresh.title);
      setSelectedIds([fresh.rootId]);
      setSelectedCrossLinkId(null);
      setPresentationIdx(null);
      setHoistNodeId(null);
      setFilter({});
      setMeasuredSizes({});
      notify(`Created "${fresh.title}" from "${tpl.name}"`);
    },
    [doc, notify, resetDoc]
  );

  const handleDeleteCustomTemplate = useCallback(
    async (id: string) => {
      const next = await deleteCustomTemplate(id);
      setCustomTemplates(next);
      notify('Deleted custom template');
    },
    [notify]
  );

  const handlePrintOutline = useCallback(() => {
    setPrintOutlineActive(true);
    const cleanup = () => setPrintOutlineActive(false);
    window.addEventListener('afterprint', cleanup, { once: true });
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 80);
  }, []);

  const handleDuplicateMap = useCallback(
    (id: string) => {
      const src = maps.find((m) => m.id === id);
      if (!src) return;
      const now = Date.now();
      const copy: MindMapDocument = {
        ...JSON.parse(JSON.stringify(src)),
        id: generateId('map'),
        title: `${src.title} (Copy)`,
        createdAt: now,
        updatedAt: now,
      };
      setMaps((prev) => [copy, ...prev]);
      saveMap(copy);
      notify(`Duplicated "${src.title}"`);
    },
    [maps, notify]
  );

  const handleDeleteMap = useCallback(
    (id: string) => {
      if (maps.length <= 1) return;
      const remaining = maps.filter((m) => m.id !== id);
      setMaps(remaining);
      deleteMapFromStorage(id);
      if (id === activeMapId && remaining[0]) {
        handleSwitchMap(remaining[0].id);
      }
      notify('Deleted map');
    },
    [activeMapId, handleSwitchMap, maps, notify]
  );

  const handleImportDocument = useCallback(
    (imported: MindMapDocument) => {
      saveMap(doc);
      const unique: MindMapDocument = maps.some((m) => m.id === imported.id)
        ? { ...imported, id: generateId('map') }
        : imported;
      setMaps((prev) => [unique, ...prev]);
      setActiveMapId(unique.id);
      savePreferences({ activeMapId: unique.id });
      saveMap(unique);
      resetDoc(unique);
      setTitleDraft(unique.title);
      setSelectedIds([unique.rootId]);
      setSelectedCrossLinkId(null);
      setPresentationIdx(null);
      setHoistNodeId(null);
      setFilter({});
      setMeasuredSizes({});
    },
    [doc, maps, resetDoc]
  );

  const handleRestoreWorkspace = useCallback(
    (restored: MindMapDocument[]) => {
      if (restored.length === 0) return;
      saveMap(doc);
      setMaps((prev) => {
        const byId = new Map<string, MindMapDocument>();
        for (const m of prev) byId.set(m.id, m);
        for (const m of restored) byId.set(m.id, m);
        return Array.from(byId.values()).sort(
          (a, b) => b.updatedAt - a.updatedAt
        );
      });
      for (const m of restored) {
        saveMap(m);
      }
      const first = restored[0];
      setActiveMapId(first.id);
      savePreferences({ activeMapId: first.id });
      resetDoc(first);
      setTitleDraft(first.title);
      setSelectedIds([first.rootId]);
      setSelectedCrossLinkId(null);
      setPresentationIdx(null);
      setHoistNodeId(null);
      setMeasuredSizes({});
    },
    [doc, resetDoc]
  );

  // Spatial Arrow Navigation across visible nodes
  const navigateSpatial = useCallback(
    (dir: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight') => {
      const cur = layout.positionedNodes[primarySelectedId];
      if (!cur) {
        setSelectedIds([doc.rootId]);
        return;
      }

      let bestId: string | null = null;
      let bestScore = Infinity;

      for (const id of layout.orderedNodeIds) {
        if (id === primarySelectedId) continue;
        const cand = layout.positionedNodes[id];
        const dx = cand.cx - cur.cx;
        const dy = cand.cy - cur.cy;

        let valid = false;
        let primaryDist = 0;
        let crossDist = 0;

        if (dir === 'ArrowRight' && dx > 12) {
          valid = true;
          primaryDist = dx;
          crossDist = Math.abs(dy);
        } else if (dir === 'ArrowLeft' && dx < -12) {
          valid = true;
          primaryDist = -dx;
          crossDist = Math.abs(dy);
        } else if (dir === 'ArrowDown' && dy > 10) {
          valid = true;
          primaryDist = dy;
          crossDist = Math.abs(dx);
        } else if (dir === 'ArrowUp' && dy < -10) {
          valid = true;
          primaryDist = -dy;
          crossDist = Math.abs(dx);
        }

        if (!valid) continue;
        const score = primaryDist + crossDist * 2.2;
        if (score < bestScore) {
          bestScore = score;
          bestId = id;
        }
      }

      if (bestId) {
        setSelectedIds([bestId]);
        setSelectedCrossLinkId(null);
      }
    },
    [doc.rootId, layout.orderedNodeIds, layout.positionedNodes, primarySelectedId]
  );

  // Global Keyboard-First Workflow
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      const mod = e.metaKey || e.ctrlKey;

      // Global shortcuts even inside modals/inputs
      if (mod && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }

      if (mod && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setFindReplaceOpen((v) => !v);
        return;
      }

      if (e.key === 'F11' || (mod && e.key === '\\')) {
        e.preventDefault();
        setFocusMode((v) => !v);
        return;
      }

      if (e.key === 'F5') {
        e.preventDefault();
        if (isPresenting) exitPresentation();
        else startPresentation();
        return;
      }

      if (isPresenting) {
        if (e.key === 'Escape') {
          e.preventDefault();
          exitPresentation();
          return;
        }
        if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          goToSlide((presentationIdx ?? 0) + 1);
          return;
        }
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          goToSlide((presentationIdx ?? 0) - 1);
          return;
        }
        return;
      }

      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        if (appearanceOpen) {
          setAppearanceOpen(false);
          return;
        }
        if (filterOpen) {
          setFilterOpen(false);
          return;
        }
        if (linkingFromId) {
          setLinkingFromId(null);
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        if (findReplaceOpen) {
          setFindReplaceOpen(false);
          return;
        }
        if (kanbanOpen) {
          setKanbanOpen(false);
          return;
        }
        if (notesDrawerOpen) {
          setNotesDrawerOpen(false);
          return;
        }
        if (historyOpen) {
          setHistoryOpen(false);
          return;
        }
        if (exportModalOpen) {
          setExportModalOpen(false);
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (insightsOpen) {
          setInsightsOpen(false);
          return;
        }
        if (timelineOpen) {
          setTimelineOpen(false);
          return;
        }
        if (flashcardsOpen) {
          setFlashcardsOpen(false);
          return;
        }
        if (inboxOpen) {
          setInboxOpen(false);
          return;
        }
        if (mapsDrawerOpen) {
          setMapsDrawerOpen(false);
          return;
        }
        if (focusMode) {
          setFocusMode(false);
          return;
        }
      }

      if (editingNodeId || isInputFocused) return;
      if (
        searchOpen ||
        exportModalOpen ||
        shortcutsOpen ||
        mapsDrawerOpen ||
        historyOpen ||
        findReplaceOpen ||
        kanbanOpen ||
        notesDrawerOpen ||
        insightsOpen ||
        timelineOpen ||
        flashcardsOpen
      ) {
        return;
      }

      // Undo / Redo
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      // Duplicate Subtree
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (isLocked) {
          notifyLocked();
          return;
        }
        if (primarySelectedId !== doc.rootId) {
          const { doc: next, newNodeId } = duplicateSubtree(doc, primarySelectedId);
          setDoc(next);
          setSelectedIds([newNodeId]);
        }
        return;
      }

      // Collapse / Expand Branch
      if (mod && e.key === '/') {
        e.preventDefault();
        setDoc(toggleCollapse(doc, primarySelectedId));
        return;
      }

      // Sibling Reordering
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        if (isLocked) {
          notifyLocked();
          return;
        }
        setDoc(
          reorderSibling(
            doc,
            primarySelectedId,
            e.key === 'ArrowUp' ? 'up' : 'down'
          )
        );
        return;
      }

      // Spatial Navigation
      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        navigateSpatial(e.key);
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        handleAddChild(primarySelectedId);
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddSibling(primarySelectedId);
        return;
      }

      if (e.key === 'F2') {
        e.preventDefault();
        if (isLocked) {
          notifyLocked();
          return;
        }
        setEditingNodeId(primarySelectedId);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelection();
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !isPresenting &&
        !editingNodeId &&
        !searchOpen &&
        !exportModalOpen &&
        !shortcutsOpen &&
        !mapsDrawerOpen &&
        !historyOpen &&
        !findReplaceOpen &&
        !kanbanOpen &&
        !notesDrawerOpen &&
        !insightsOpen
      ) {
        const target = e.target as HTMLElement | null;
        const isInputFocused =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'BUTTON' ||
            target.isContentEditable);
        if (!isInputFocused && selectedIds.length > 0) {
          e.preventDefault();
          if (isLocked) {
            notifyLocked();
            return;
          }
          setEditingNodeId(primarySelectedId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    appearanceOpen,
    contextMenu,
    doc,
    editingNodeId,
    exitPresentation,
    exportModalOpen,
    filterOpen,
    findReplaceOpen,
    focusMode,
    goToSlide,
    handleAddChild,
    handleAddSibling,
    handleDeleteSelection,
    historyOpen,
    inboxOpen,
        insightsOpen,
    isLocked,
    isPresenting,
    kanbanOpen,
    linkingFromId,
    mapsDrawerOpen,
    navigateSpatial,
    notesDrawerOpen,
    notifyLocked,
    presentationIdx,
    primarySelectedId,
    redo,
    searchOpen,
    selectedIds.length,
    setDoc,
    shortcutsOpen,
    startPresentation,
    timelineOpen,
    undo,
  ]);

  // Smart Clipboard Paste (Image files attach to selected node; bullet lists insert child hierarchy)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (
        isLocked ||
        isPresenting ||
        editingNodeId ||
        searchOpen ||
        exportModalOpen ||
        shortcutsOpen ||
        mapsDrawerOpen ||
        historyOpen ||
        findReplaceOpen ||
        kanbanOpen ||
        insightsOpen ||
        timelineOpen
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      // Check clipboard for an image file first
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type.startsWith('image/'));
      const imgBlob = imgItem?.getAsFile() ||
        Array.from(e.clipboardData?.files || []).find((f) =>
          f.type.startsWith('image/')
        );

      if (imgBlob) {
        e.preventDefault();
        compressImageFileToDataUrl(imgBlob)
          .then((dataUrl) => {
            setDoc(updateNode(doc, primarySelectedId, { image: dataUrl }));
            notify('Pasted compressed image onto node');
          })
          .catch(() => {
            notify('Could not process clipboard image');
          });
        return;
      }

      if (notesDrawerOpen) return;

      const text = e.clipboardData?.getData('text/plain');
      if (!text || !text.trim()) return;
      const { doc: next, insertedIds } = insertBulletListAsChildren(
        doc,
        primarySelectedId,
        text
      );
      if (insertedIds.length > 0) {
        e.preventDefault();
        setDoc(next);
        setSelectedIds(insertedIds);
        notify(`Pasted ${insertedIds.length} child topic${insertedIds.length === 1 ? '' : 's'}`);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [
    doc,
    editingNodeId,
    exportModalOpen,
    findReplaceOpen,
    historyOpen,
    insightsOpen,
    isLocked,
    isPresenting,
    kanbanOpen,
    mapsDrawerOpen,
    notesDrawerOpen,
    notify,
    primarySelectedId,
    searchOpen,
    setDoc,
    shortcutsOpen,
  ]);

  const commandActions = useMemo(
    () => [
      {
        id: 'auto-balance',
        label: 'Auto-Balance Left & Right Branches',
        run: handleAutoBalance,
      },
      {
        id: 'toggle-lock',
        label: isLocked ? 'Unlock Map for Editing' : 'Lock Map (Read-Only Mode)',
        run: handleToggleLock,
      },
      {
        id: 'inbox',
        label: inboxOpen ? 'Hide Brainstorm Inbox' : 'Open Brainstorm Inbox',
        run: () => setInboxOpen((v) => !v),
      },
      {
        id: 'insights',
        label: 'Open Map Insights & Analytics',
        run: () => setInsightsOpen(true),
      },
      {
        id: 'add-sticky',
        label: 'Add Floating Sticky Note on Canvas',
        run: handleAddStickyNoteAtCenter,
      },
      {
        id: 'kanban',
        label: 'Open Kanban Task Board',
        run: () => setKanbanOpen(true),
      },
      {
        id: 'timeline',
        label: 'Open Timeline & Schedule',
        run: () => setTimelineOpen(true),
      },
      {
        id: 'layout-fishbone',
        label: 'Layout: Fishbone (Ishikawa)',
        run: () => setDoc({ ...doc, layoutMode: 'fishbone', updatedAt: Date.now() }),
      },
      {
        id: 'hoist-branch',
        label: hoistNodeId ? 'Exit Branch Focus' : 'Focus into Selected Branch (Drill-Down)',
        run: () =>
          handleHoistNode(
            hoistNodeId === primarySelectedId ? null : primarySelectedId
          ),
      },
      ...(selectedIds.length >= 2 && !isLocked
        ? [
            {
              id: 'batch-group',
              label: `Group ${selectedIds.length} Selected Nodes into Parent`,
              run: () => {
                const { doc: next, newParentId } = groupNodesIntoParent(
                  doc,
                  selectedIds,
                  'Group'
                );
                if (newParentId) {
                  setDoc(next);
                  setSelectedIds([newParentId]);
                  setEditingNodeId(newParentId);
                }
              },
            },
          ]
        : []),
      {
        id: 'toggle-auto-rollup',
        label: doc.autoRollupProgress
          ? 'Disable Auto-Rollup Parent Progress'
          : 'Enable Auto-Rollup Parent Progress',
        run: () => {
          const nextVal = !doc.autoRollupProgress;
          setDoc({ ...doc, autoRollupProgress: nextVal, updatedAt: Date.now() });
          notify(
            nextVal
              ? 'Auto-rollup parent progress enabled'
              : 'Auto-rollup parent progress disabled'
          );
        },
      },
      {
        id: 'toggle-auto-numbering',
        label: doc.autoNumbering
          ? 'Disable Automatic Hierarchy Numbering (1.1.2)'
          : 'Enable Automatic Hierarchy Numbering (1.1.2)',
        run: () => {
          const nextVal = !doc.autoNumbering;
          setDoc({ ...doc, autoNumbering: nextVal, updatedAt: Date.now() });
          notify(
            nextVal
              ? 'Automatic hierarchy numbering enabled'
              : 'Automatic hierarchy numbering disabled'
          );
        },
      },
      {
        id: 'mode-draw',
        label:
          interactionMode === 'draw'
            ? 'Exit Freehand Draw Mode'
            : 'Switch to Freehand Draw & Highlighter Mode',
        run: () =>
          setInteractionMode((m) => (m === 'draw' ? 'select' : 'draw')),
      },
      {
        id: 'open-flashcards',
        label: 'Open Active Recall Flashcards Study',
        run: () => setFlashcardsOpen(true),
      },
      {
        id: 'pattern-dots',
        label: 'Canvas Pattern: Dots',
        run: () => setCanvasPattern('dots'),
      },
      {
        id: 'pattern-grid',
        label: 'Canvas Pattern: Grid',
        run: () => setCanvasPattern('grid'),
      },
      {
        id: 'pattern-blank',
        label: 'Canvas Pattern: Blank Solid',
        run: () => setCanvasPattern('blank'),
      },
      {
        id: 'notes-drawer',
        label: 'Open Rich Markdown Notes Editor',
        run: () => setNotesDrawerOpen(true),
      },
      {
        id: 'focus-timer',
        label: timerOpen ? 'Hide Focus Timer' : 'Open Focus Timer',
        run: () => setTimerOpen((v) => !v),
      },
      {
        id: 'find-replace',
        label: 'Find & Replace Text Across Map',
        shortcut: 'Ctrl+H',
        run: () => setFindReplaceOpen(true),
      },
      {
        id: 'history',
        label: 'Open Version History Snapshots',
        run: () => setHistoryOpen(true),
      },
      {
        id: 'save-template',
        label: 'Save Current Map as Custom Template',
        run: () => handleSaveCurrentAsTemplate(doc.title),
      },
      {
        id: 'export-html',
        label: 'Export Standalone HTML Report (.html)',
        run: () => {
          exportMapAsHtml(doc, theme);
          notify('Exported standalone HTML report (.html)');
        },
      },
      {
        id: 'export-deck',
        label: 'Export Interactive HTML Slide Deck (.html)',
        run: () => {
          exportMapAsDeckHtml(doc, theme);
          notify('Exported interactive Slide Deck (.html)');
        },
      },
      {
        id: 'export-mermaid',
        label: 'Export Mermaid Mindmap (.mmd)',
        run: () => {
          exportMapAsMermaid(doc);
          notify('Exported Mermaid (.mmd)');
        },
      },
      {
        id: 'export-opml',
        label: 'Export OPML Outline (.opml)',
        run: () => {
          exportMapAsOpml(doc);
          notify('Exported OPML (.opml)');
        },
      },
      {
        id: 'export-csv',
        label: 'Export Tasks Spreadsheet (.csv)',
        run: () => {
          exportTasksAsCsvFile(doc);
          notify('Exported Tasks CSV (.csv)');
        },
      },
      {
        id: 'present',
        label: 'Start Presentation Walkthrough',
        shortcut: 'F5',
        run: startPresentation,
      },
      {
        id: 'depth-1',
        label: 'Collapse Map to Level 1',
        run: () => setDoc(collapseToDepth(doc, 1)),
      },
      {
        id: 'depth-2',
        label: 'Collapse Map to Level 2',
        run: () => setDoc(collapseToDepth(doc, 2)),
      },
      {
        id: 'expand-all',
        label: 'Expand All Map Branches',
        run: () => setDoc(collapseToDepth(doc, Infinity)),
      },
      {
        id: 'fit',
        label: 'Zoom to Fit Entire Map',
        run: fitToScreen,
      },
      {
        id: 'center',
        label: 'Center on Root Node',
        run: () => centerOnNode(doc.rootId, 1),
      },
      ...(pinnedCount > 0
        ? [
            {
              id: 'reset-pins',
              label: `Reset All Pinned Node Positions (${pinnedCount})`,
              run: () => {
                if (isLocked) {
                  notifyLocked();
                  return;
                }
                setDoc(resetAllNodeOffsets(doc));
                notify('Reset all manually pinned node positions');
              },
            },
          ]
        : []),
      {
        id: 'outline',
        label: outlineOpen ? 'Hide Outline View' : 'Open Outline View',
        run: () => setOutlineOpen((v) => !v),
      },
      {
        id: 'inspector',
        label: inspectorOpen ? 'Hide Inspector Panel' : 'Open Inspector Panel',
        run: () => setInspectorOpen((v) => !v),
      },
      ...THEME_PRESETS.map((preset) => ({
        id: `theme-${preset.id}`,
        label: `Theme: ${preset.label}`,
        run: () => setTheme(preset.id),
      })),
      {
        id: 'density-compact',
        label: 'Spacing Density: Compact',
        run: () => setDensity('compact'),
      },
      {
        id: 'density-normal',
        label: 'Spacing Density: Normal',
        run: () => setDensity('normal'),
      },
      {
        id: 'density-spacious',
        label: 'Spacing Density: Spacious',
        run: () => setDensity('spacious'),
      },
      {
        id: 'focus',
        label: focusMode ? 'Exit Focus / Zen Mode' : 'Enter Focus / Zen Mode',
        shortcut: 'F11',
        run: () => setFocusMode((v) => !v),
      },
      {
        id: 'export',
        label: 'Export / Import Mind Map',
        run: () => setExportModalOpen(true),
      },
      {
        id: 'maps',
        label: 'Open My Maps Library',
        run: () => setMapsDrawerOpen(true),
      },
    ],
    [
      centerOnNode,
      doc,
      fitToScreen,
      focusMode,
      handleAddStickyNoteAtCenter,
      handleAutoBalance,
      handleHoistNode,
      handleSaveCurrentAsTemplate,
      handleToggleLock,
      hoistNodeId,
      inboxOpen,
      inspectorOpen,
      isLocked,
      notify,
      outlineOpen,
      pinnedCount,
      primarySelectedId,
      selectedIds,
      setDoc,
      startPresentation,
      theme,
      timerOpen,
    ]
  );

  const contextMenuItems = useMemo<ContextMenuItem[]>(() => {
    if (!contextMenu) return [];
    if (contextMenu.kind === 'canvas') {
      return [
        {
          id: 'fit',
          label: 'Zoom to Fit Map',
          onSelect: fitToScreen,
        },
        {
          id: 'center-root',
          label: 'Center on Root',
          onSelect: () => centerOnNode(doc.rootId, 1),
        },
        {
          id: 'auto-balance',
          label: 'Auto-Balance Left & Right Sides',
          disabled: isLocked || doc.layoutMode !== 'mindmap',
          onSelect: handleAutoBalance,
        },
        {
          id: 'present',
          label: 'Start Presentation',
          shortcut: 'F5',
          dividerBefore: true,
          onSelect: startPresentation,
        },
        {
          id: 'add-sticky',
          label: 'Add Floating Sticky Note',
          disabled: isLocked,
          onSelect: handleAddStickyNoteAtCenter,
        },
        {
          id: 'add-root-child',
          label: 'Add Idea to Root',
          disabled: isLocked,
          onSelect: () => handleAddChild(doc.rootId),
        },
        {
          id: 'paste-root',
          label: 'Paste Subtree to Root',
          disabled: isLocked || !clipboardSubtree,
          onSelect: () => {
            if (!clipboardSubtree) return;
            const { doc: next, newNodeId } = pasteSubtree(
              doc,
              doc.rootId,
              clipboardSubtree
            );
            setDoc(next);
            setSelectedIds([newNodeId]);
            notify('Pasted subtree');
          },
        },
        {
          id: 'toggle-outline',
          label: outlineOpen ? 'Hide Outline View' : 'Open Outline View',
          dividerBefore: true,
          onSelect: () => setOutlineOpen((v) => !v),
        },
        {
          id: 'open-export',
          label: 'Export / Backup...',
          onSelect: () => setExportModalOpen(true),
        },
      ];
    }

    const node = doc.nodes[contextMenu.nodeId];
    if (!node) return [];
    const isRoot = node.id === doc.rootId;

    return [
      ...(selectedIds.length >= 2 && !isLocked
        ? [
            {
              id: 'group-selected',
              label: `Group ${selectedIds.length} Selected into Parent`,
              onSelect: () => {
                const { doc: next, newParentId } = groupNodesIntoParent(
                  doc,
                  selectedIds,
                  'Group'
                );
                if (newParentId) {
                  setDoc(next);
                  setSelectedIds([newParentId]);
                  setEditingNodeId(newParentId);
                  notify('Grouped selected nodes');
                }
              },
            } as ContextMenuItem,
          ]
        : []),
      {
        id: 'edit',
        label: 'Edit Node Text',
        shortcut: 'F2',
        disabled: isLocked,
        onSelect: () => setEditingNodeId(node.id),
      },
      {
        id: 'add-child',
        label: 'Add Child Node',
        shortcut: 'Tab',
        disabled: isLocked,
        onSelect: () => handleAddChild(node.id),
      },
      {
        id: 'add-sibling',
        label: 'Add Sibling Node',
        shortcut: 'Enter',
        disabled: isLocked || isRoot,
        onSelect: () => handleAddSibling(node.id),
      },
      {
        id: 'hoist-branch',
        label:
          hoistNodeId === node.id
            ? 'Exit Branch Focus'
            : 'Focus Branch (Drill-Down)',
        disabled: isRoot,
        onSelect: () =>
          handleHoistNode(hoistNodeId === node.id ? null : node.id),
      },
      {
        id: 'duplicate',
        label: 'Duplicate Subtree',
        shortcut: 'Ctrl+D',
        disabled: isLocked || isRoot,
        dividerBefore: true,
        onSelect: () => {
          const { doc: next, newNodeId } = duplicateSubtree(doc, node.id);
          setDoc(next);
          setSelectedIds([newNodeId]);
        },
      },
      {
        id: 'copy-subtree',
        label: 'Copy Subtree',
        onSelect: () => {
          const snap = cloneSubtreeSnapshot(doc.nodes, node.id);
          if (snap) {
            setClipboardSubtree(snap);
            notify('Copied subtree');
          }
        },
      },
      {
        id: 'copy-list',
        label: 'Copy Branch as Bullet List',
        onSelect: async () => {
          const text = exportSubtreeAsIndentedText(doc, node.id);
          try {
            await navigator.clipboard?.writeText(text);
            notify('Copied bullet list to clipboard');
          } catch {
            notify('Clipboard write unavailable');
          }
        },
      },
      {
        id: 'paste-subtree',
        label: 'Paste Subtree Here',
        disabled: isLocked || !clipboardSubtree,
        onSelect: () => {
          if (!clipboardSubtree) return;
          const { doc: next, newNodeId } = pasteSubtree(
            doc,
            node.id,
            clipboardSubtree
          );
          setDoc(next);
          setSelectedIds([newNodeId]);
          notify('Pasted subtree');
        },
      },
      {
        id: 'paste-list',
        label: 'Paste Bullet List as Children',
        shortcut: 'Ctrl+V',
        disabled: isLocked,
        onSelect: async () => {
          try {
            const text = await navigator.clipboard?.readText();
            if (!text || !text.trim()) {
              notify('Clipboard has no text list');
              return;
            }
            const { doc: next, insertedIds } = insertBulletListAsChildren(
              doc,
              node.id,
              text
            );
            if (insertedIds.length > 0) {
              setDoc(next);
              setSelectedIds(insertedIds);
              notify(`Inserted ${insertedIds.length} child node${insertedIds.length === 1 ? '' : 's'}`);
            }
          } catch {
            notify('Use Ctrl/Cmd+V on canvas to paste bullet lists');
          }
        },
      },
      {
        id: 'boundary',
        label: node.boundary?.enabled
          ? 'Remove Subtree Boundary'
          : 'Add Subtree Boundary',
        disabled: isLocked,
        dividerBefore: true,
        onSelect: () =>
          setDoc(
            updateNode(doc, node.id, {
              boundary: {
                enabled: !node.boundary?.enabled,
                label: node.boundary?.label || '',
              },
            })
          ),
      },
      {
        id: 'collapse',
        label: node.collapsed ? 'Expand Branch' : 'Collapse Branch',
        shortcut: 'Ctrl+/',
        disabled: isRoot || node.childrenIds.length === 0,
        onSelect: () => setDoc(toggleCollapse(doc, node.id)),
      },
      {
        id: 'cross-link',
        label: 'Create Cross-Link From Here',
        disabled: isLocked,
        onSelect: () => {
          setLinkingFromId(node.id);
          notify('Click a target node to connect relationship');
        },
      },
      {
        id: 'apply-style-siblings',
        label: 'Copy Style to Siblings',
        disabled: isLocked || isRoot,
        onSelect: () => {
          setDoc(applyStyleToSiblings(doc, node.id));
          notify('Applied node style to siblings');
        },
      },
      {
        id: 'notes-drawer',
        label: 'Open Rich Markdown Notes',
        onSelect: () => {
          setSelectedIds([node.id]);
          setSelectedCrossLinkId(null);
          setNotesDrawerOpen(true);
        },
      },
      {
        id: 'notes',
        label: 'Style & Inspector Panel',
        onSelect: () => {
          setSelectedIds([node.id]);
          setSelectedCrossLinkId(null);
          setInspectorTab('notes');
          setInspectorOpen(true);
        },
      },
      {
        id: 'delete',
        label: 'Delete Node',
        shortcut: 'Del',
        danger: true,
        disabled: isLocked || isRoot,
        dividerBefore: true,
        onSelect: () => {
          const { doc: next, nextSelectedId } = deleteNodes(doc, [node.id]);
          setDoc(next);
          setSelectedIds([nextSelectedId]);
        },
      },
    ];
  }, [
    centerOnNode,
    clipboardSubtree,
    contextMenu,
    doc,
    fitToScreen,
    handleAddChild,
    handleAddSibling,
    handleAddStickyNoteAtCenter,
    handleAutoBalance,
    handleHoistNode,
    hoistNodeId,
    isLocked,
    notify,
    outlineOpen,
    selectedIds,
    setDoc,
    startPresentation,
  ]);

  const zoomPercent = Math.round(viewport.zoom * 100);

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${
        printOutlineActive ? 'print-outline-active' : ''
      }`}
    >
      {/* Main Infinite Canvas */}
      <CanvasViewport
        doc={effectiveDoc}
        layout={layout}
        theme={theme}
        canvasPattern={canvasPattern}
        viewport={viewport}
        onViewportChange={setViewport}
        selectedIds={selectedIds}
        selectedCrossLinkId={selectedCrossLinkId}
        editingNodeId={editingNodeId}
        interactionMode={interactionMode}
        focusMode={focusMode || isPresenting}
        readOnly={isLocked}
        filterActiveIds={filterResult?.activeIds ?? null}
        hierarchyNumbers={hierarchyNumbers}
        linkingFromId={linkingFromId}
        onSelectNodes={(ids, crossLinkId = null) => {
          setSelectedIds(ids);
          setSelectedCrossLinkId(crossLinkId ?? null);
          if (crossLinkId) {
            setInspectorOpen(true);
          }
        }}
        onStartEdit={(id) => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          setEditingNodeId(id);
        }}
        onCommitEdit={handleCommitEdit}
        onCancelEdit={() => setEditingNodeId(null)}
        onToggleCollapse={(id) => setDoc(toggleCollapse(doc, id))}
        onToggleChecklistLine={(id, lineIdx) => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          setDoc(toggleNodeTextCheckbox(doc, id, lineIdx));
        }}
        onMoveNodeOffset={(id, dx, dy) => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          const cleanDx = Math.abs(dx) < 2 ? undefined : Math.round(dx);
          const cleanDy = Math.abs(dy) < 2 ? undefined : Math.round(dy);
          setDoc(updateNode(doc, id, { dx: cleanDx, dy: cleanDy }));
        }}
        onQuickAddChild={(parentId) => handleAddChild(parentId)}
        onQuickUpdateNode={(id, patch) => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          setDoc(updateNode(doc, id, patch));
        }}
        onQuickDeleteNode={(id) => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          if (id === doc.rootId) return;
          const { doc: next, nextSelectedId } = deleteNodes(doc, [id]);
          setDoc(next);
          setSelectedIds([nextSelectedId]);
        }}
        onAddSketchStroke={(stroke) => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          setDoc(addSketchStroke(doc, stroke));
        }}
        onUndoSketchStroke={() => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          setDoc(undoLastSketchStroke(doc));
        }}
        onClearSketches={() => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          setDoc(clearSketchStrokes(doc));
          notify('Cleared freehand ink');
        }}
        onCycleProgress={(id) => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          const next = cycleNodeProgress(doc, id);
          setDoc(next);
          const st = next.nodes[id]?.progress;
          notify(
            st === 'done'
              ? 'Marked Done'
              : st === 'todo'
              ? 'Reset to To Do'
              : `Progress ${st}%`
          );
        }}
        onOpenLinkedMap={(mapId) => {
          const target = maps.find((m) => m.id === mapId);
          if (!target) {
            notify('Linked map no longer exists');
            return;
          }
          handleSwitchMap(mapId);
          notify(`Opened "${target.title}"`);
        }}
        onUpdateStickyNote={(stickyId, patch) => {
          if (isLocked) return;
          setDoc(updateStickyNote(doc, stickyId, patch));
        }}
        onDeleteStickyNote={(stickyId) => {
          if (isLocked) return;
          setDoc(deleteStickyNote(doc, stickyId));
          notify('Removed sticky note');
        }}
        onClickTag={(tag) => {
          setFilter((prev) => ({
            ...prev,
            tag: prev.tag === tag ? undefined : tag,
          }));
        }}
        onReparentNode={(nodeId, newParentId, insertIndex, sideHint) => {
          if (isLocked) {
            notifyLocked();
            return;
          }
          setDoc(reparentNode(doc, nodeId, newParentId, insertIndex, sideHint));
          notify(insertIndex !== undefined ? 'Reordered node' : 'Moved node');
        }}
        onCompleteCrossLink={(fromId, toId) => {
          if (isLocked) {
            setLinkingFromId(null);
            notifyLocked();
            return;
          }
          const { doc: next, linkId } = addCrossLink(doc, fromId, toId);
          setDoc(next);
          setLinkingFromId(null);
          if (linkId) {
            setSelectedIds([]);
            setSelectedCrossLinkId(linkId);
            setInspectorOpen(true);
            notify('Relationship created');
          }
        }}
        onOpenNoteInspector={(nodeId) => {
          setSelectedIds([nodeId]);
          setSelectedCrossLinkId(null);
          setNotesDrawerOpen(true);
        }}
        onOpenVoiceInspector={(nodeId) => {
          setSelectedIds([nodeId]);
          setSelectedCrossLinkId(null);
          setInspectorTab('notes');
          setInspectorOpen(true);
        }}
        onContextMenuNode={(nodeId, x, y) => {
          setSelectedIds([nodeId]);
          setSelectedCrossLinkId(null);
          setContextMenu({ kind: 'node', nodeId, x, y });
        }}
        onContextMenuCanvas={(x, y) => {
          setContextMenu({ kind: 'canvas', x, y });
        }}
        onMeasuredSizes={handleMeasuredSizes}
      />

      {/* TOP HUD BAR: 3 non-overlapping zones */}
      {!focusMode && !isPresenting && (
        <header className="no-print fixed top-3 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
          {/* TOP-LEFT: Brand / Maps Switcher / Editable Title / Offline Status */}
          <div className="pointer-events-auto flex items-center gap-1.5 hud-panel rounded-xl px-2 py-1.5 min-w-0 shrink">
            <button
              type="button"
              onClick={() => setMapsDrawerOpen(true)}
              aria-label="Open My Maps Library"
              title="My Maps Library"
              className="flex items-center gap-1.5 px-1.5 py-1 rounded-lg hover:bg-[var(--bg-panel-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <IconLogo size={16} className="text-[var(--accent-primary)]" />
              <span className="text-xs font-bold tracking-tight text-[var(--text-primary)] hidden sm:inline">
                OTG Mindmap
              </span>
              <IconFolders size={13} className="text-[var(--text-secondary)]" />
            </button>

            <span className="h-4 w-px bg-[var(--border-panel)] shrink-0" aria-hidden="true" />

            {editingTitle && !isLocked ? (
              <input
                type="text"
                autoFocus
                aria-label="Edit map title"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const clean = titleDraft.trim() || 'Untitled Mindmap';
                    setDoc({ ...doc, title: clean, updatedAt: Date.now() });
                    setEditingTitle(false);
                  } else if (e.key === 'Escape') {
                    setTitleDraft(doc.title);
                    setEditingTitle(false);
                  }
                }}
                onBlur={() => {
                  const clean = titleDraft.trim() || 'Untitled Mindmap';
                  setDoc({ ...doc, title: clean, updatedAt: Date.now() });
                  setEditingTitle(false);
                }}
                className="w-36 px-2 py-0.5 text-xs font-medium rounded bg-[var(--bg-input)] border border-sky-400 outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (isLocked) {
                    notifyLocked();
                    return;
                  }
                  setTitleDraft(doc.title);
                  setEditingTitle(true);
                }}
                title={isLocked ? `${doc.title} (Locked)` : `${doc.title} (Click to rename)`}
                className="px-1.5 py-1 rounded text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] truncate max-w-[115px] xl:max-w-[165px]"
              >
                {doc.title}
              </button>
            )}

            <span
              className="hidden 2xl:inline text-[11px] text-[var(--text-muted)] whitespace-nowrap pr-1"
              aria-live="polite"
            >
              · {saveState === 'saving' ? 'Saving...' : isOnline ? 'Saved offline' : 'Offline'}
            </span>
          </div>

          {/* TOP-CENTER: Contextual Quick Bar */}
          <div className="pointer-events-auto hidden md:flex items-center gap-0.5 hud-panel rounded-xl px-1.5 py-1.5 shrink-0">
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--bg-input)]">
              <button
                type="button"
                title="Select & Marquee Mode"
                aria-label="Select Mode"
                onClick={() => setInteractionMode('select')}
                className={`p-1.5 rounded-md transition-colors ${
                  interactionMode === 'select'
                    ? 'bg-[var(--bg-panel-solid)] text-sky-400 shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <IconCursor size={13} />
              </button>
              <button
                type="button"
                title="Freeform Move & Pin Mode (or Alt+Drag)"
                aria-label="Freeform Move Mode"
                onClick={() => setInteractionMode('move')}
                className={`p-1.5 rounded-md transition-colors ${
                  interactionMode === 'move'
                    ? 'bg-[var(--bg-panel-solid)] text-amber-400 shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <IconMovePin size={13} />
              </button>
              <button
                type="button"
                title="Freehand Sketch & Highlighter Ink"
                aria-label="Freehand Draw Mode"
                onClick={() => setInteractionMode('draw')}
                className={`p-1.5 rounded-md transition-colors ${
                  interactionMode === 'draw'
                    ? 'bg-[var(--bg-panel-solid)] text-rose-400 shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <IconPen size={13} />
              </button>
              <button
                type="button"
                title="Pan Canvas Mode"
                aria-label="Pan Mode"
                onClick={() => setInteractionMode('pan')}
                className={`p-1.5 rounded-md transition-colors ${
                  interactionMode === 'pan'
                    ? 'bg-[var(--bg-panel-solid)] text-sky-400 shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <IconHand size={13} />
              </button>
            </div>

            <span className="h-4 w-px bg-[var(--border-panel)] mx-1" aria-hidden="true" />

            <div className="flex items-center gap-0.5" role="group" aria-label="Layout Mode">
              {(
                [
                  { id: 'mindmap', label: 'Mind Map', short: 'Mind', Icon: IconMapLayout },
                  { id: 'logic-right', label: 'Logic Right', short: 'Right', Icon: IconLogicLayout },
                  { id: 'logic-left', label: 'Logic Left', short: 'Left', Icon: IconLogicLayout },
                  { id: 'org', label: 'Org Chart', short: 'Org', Icon: IconOrgLayout },
                  { id: 'fishbone', label: 'Fishbone', short: 'Bone', Icon: IconFishbone },
                ] as { id: LayoutMode; label: string; short: string; Icon: React.FC<{ size?: number; className?: string }> }[]
              ).map(({ id, label, short, Icon }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={`Layout ${label}`}
                  onClick={() =>
                    setDoc({ ...doc, layoutMode: id, updatedAt: Date.now() })
                  }
                  className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    doc.layoutMode === id
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
                  }`}
                >
                  <Icon
                    size={13}
                    className={id === 'logic-left' ? 'scale-x-[-1]' : ''}
                  />
                  <span className="hidden 2xl:inline">{short}</span>
                </button>
              ))}
            </div>

            {doc.layoutMode === 'mindmap' && (
              <button
                type="button"
                title="Auto-Balance Left & Right Sides"
                aria-label="Auto-Balance Sides"
                disabled={isLocked}
                onClick={handleAutoBalance}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-40"
              >
                <IconBalance size={13} />
              </button>
            )}

            <span className="h-4 w-px bg-[var(--border-panel)] mx-1" aria-hidden="true" />

            <button
              type="button"
              disabled={isLocked}
              title="Add Child Node (Tab)"
              aria-label="Add Child Node"
              onClick={() => handleAddChild(primarySelectedId)}
              className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <IconChild size={13} />
              <span className="hidden xl:inline">Child</span>
            </button>

            <button
              type="button"
              disabled={isLocked}
              title="Add Sibling Node (Enter)"
              aria-label="Add Sibling Node"
              onClick={() => handleAddSibling(primarySelectedId)}
              className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <IconSibling size={13} />
              <span className="hidden xl:inline">Sibling</span>
            </button>

            <button
              type="button"
              disabled={isLocked}
              title="Draw Cross-Link Relationship"
              aria-label="Create Cross-Link"
              onClick={() => {
                if (isLocked) return;
                if (linkingFromId) {
                  setLinkingFromId(null);
                } else {
                  setLinkingFromId(primarySelectedId);
                  notify('Click a target node to connect relationship');
                }
              }}
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-medium transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 ${
                linkingFromId
                  ? 'bg-sky-500 text-white'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconLinkArrow size={13} />
              <span className="hidden 2xl:inline">{linkingFromId ? 'Target' : 'Link'}</span>
            </button>

            <button
              type="button"
              disabled={isLocked}
              title="Toggle Subtree Boundary"
              aria-label="Toggle Subtree Boundary"
              onClick={() => {
                if (!selectedNode || isLocked) return;
                setDoc(
                  updateNode(doc, selectedNode.id, {
                    boundary: {
                      enabled: !selectedNode.boundary?.enabled,
                      label: selectedNode.boundary?.label || '',
                    },
                  })
                );
              }}
              className={`p-1.5 rounded-lg transition-colors disabled:opacity-40 ${
                selectedNode?.boundary?.enabled
                  ? 'bg-[var(--accent-soft)] text-sky-400'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconBoundary size={13} />
            </button>

            <span className="h-4 w-px bg-[var(--border-panel)] mx-1" aria-hidden="true" />

            <button
              type="button"
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              onClick={undo}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-35"
            >
              <IconUndo size={13} />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              onClick={redo}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-35"
            >
              <IconRedo size={13} />
            </button>
          </div>

          {/* TOP-RIGHT: Outline / Search / Filter / Appearance / Find-Replace / History / Inspector / Present / Export / Shortcuts */}
          <div
            ref={topRightHudRef}
            className="pointer-events-auto relative flex items-center gap-0.5 hud-panel rounded-xl px-1.5 py-1.5 shrink-0 max-md:max-w-[calc(100vw-165px)]"
          >
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-sky-500 hover:bg-sky-400 text-white transition-colors whitespace-nowrap shrink-0"
              >
                <IconInstall size={13} />
                <span>Install</span>
              </button>
            )}
            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setIosInstallOpen(true)}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-sky-400 hover:bg-[var(--bg-panel-hover)] whitespace-nowrap shrink-0"
              >
                <IconInstall size={13} />
                <span>Install</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Open Brainstorm Inbox"
              aria-expanded={inboxOpen}
              title="Brainstorm Inbox (Quick Capture)"
              onClick={() => setInboxOpen((v) => !v)}
              className={`hidden md:inline-flex relative p-1.5 rounded-lg transition-colors ${
                inboxOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconInbox size={14} />
              {(doc.inboxItems?.length || 0) > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-sky-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {doc.inboxItems!.length}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Add Floating Sticky Note"
              title="Add Floating Sticky Note"
              disabled={isLocked}
              onClick={handleAddStickyNoteAtCenter}
              className="hidden md:inline-flex p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-40"
            >
              <IconStickyNote size={14} />
            </button>

            <button
              type="button"
              aria-label="Open Map Insights"
              aria-expanded={insightsOpen}
              title="Map Insights & Analytics"
              onClick={() => setInsightsOpen(true)}
              className={`hidden md:inline-flex p-1.5 rounded-lg transition-colors ${
                insightsOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconChart size={14} />
            </button>

            <button
              type="button"
              title="Toggle Outline View"
              aria-label="Toggle Outline View"
              aria-expanded={outlineOpen}
              onClick={() => setOutlineOpen((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors ${
                outlineOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconOutline size={14} />
            </button>

            <button
              type="button"
              aria-label="Open Task Board"
              aria-expanded={kanbanOpen}
              title="Kanban Task Board"
              onClick={() => setKanbanOpen(true)}
              className={`hidden md:inline-flex p-1.5 rounded-lg transition-colors ${
                kanbanOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconKanban size={14} />
            </button>

            <button
              type="button"
              aria-label="Open Timeline Schedule"
              aria-expanded={timelineOpen}
              title="Timeline & Due Dates Schedule"
              onClick={() => setTimelineOpen(true)}
              className={`hidden md:inline-flex p-1.5 rounded-lg transition-colors ${
                timelineOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconCalendar size={14} />
            </button>

            <button
              type="button"
              aria-label="Open Notes Editor"
              aria-expanded={notesDrawerOpen}
              title="Rich Markdown Notes Editor"
              onClick={() => setNotesDrawerOpen(true)}
              className={`hidden md:inline-flex p-1.5 rounded-lg transition-colors ${
                notesDrawerOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconNote size={14} />
            </button>

            <button
              type="button"
              aria-label="Toggle Focus Timer"
              aria-expanded={timerOpen}
              title="Focus / Pomodoro Timer"
              onClick={() => setTimerOpen((v) => !v)}
              className={`hidden md:inline-flex p-1.5 rounded-lg transition-colors ${
                timerOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconClock size={14} />
            </button>

            <button
              type="button"
              aria-label="Search Nodes"
              title="Search Nodes (Ctrl+K)"
              onClick={() => setSearchOpen(true)}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              <IconSearch size={14} />
            </button>

            <button
              type="button"
              aria-label="Find and Replace"
              title="Find & Replace (Ctrl+H)"
              disabled={isLocked}
              onClick={() => setFindReplaceOpen(true)}
              className="hidden md:inline-flex p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-40"
            >
              <IconReplace size={14} />
            </button>

            <button
              type="button"
              aria-label={isLocked ? 'Unlock Map Editing' : 'Lock Map Read-Only'}
              aria-pressed={isLocked}
              title={isLocked ? 'Locked (Read-Only) — Click to Unlock' : 'Lock Map (Read-Only)'}
              onClick={handleToggleLock}
              className={`hidden sm:inline-flex p-1.5 rounded-lg transition-colors ${
                isLocked
                  ? 'bg-amber-500/20 text-amber-400'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              {isLocked ? <IconLock size={14} /> : <IconUnlock size={14} />}
            </button>

            <button
              type="button"
              aria-label="Filter and Depth"
              aria-expanded={filterOpen}
              title="Filter & Branch Depth"
              onClick={() => {
                setFilterOpen((v) => !v);
                setAppearanceOpen(false);
              }}
              className={`hidden md:inline-flex relative p-1.5 rounded-lg transition-colors ${
                filterOpen || activeFilterCount > 0
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconFilter size={14} />
              {activeFilterCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-sky-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Theme and Spacing"
              aria-expanded={appearanceOpen}
              title="Theme & Spacing Density"
              onClick={() => {
                setAppearanceOpen((v) => !v);
                setFilterOpen(false);
              }}
              className={`p-1.5 rounded-lg transition-colors ${
                appearanceOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconPalette size={14} />
            </button>

            <button
              type="button"
              aria-label="Version History"
              title="Version History Snapshots"
              onClick={() => setHistoryOpen(true)}
              className="hidden sm:inline-flex p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              <IconHistory size={14} />
            </button>

            <button
              type="button"
              title="Toggle Inspector Panel"
              aria-label="Toggle Inspector Panel"
              aria-expanded={inspectorOpen}
              onClick={() => setInspectorOpen((v) => !v)}
              className={`p-1.5 rounded-lg transition-colors ${
                inspectorOpen
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
              }`}
            >
              <IconSliders size={14} />
            </button>

            <button
              type="button"
              title="Active Recall Flashcards Study"
              aria-label="Open Flashcards Study"
              onClick={() => setFlashcardsOpen(true)}
              className="hidden md:inline-flex p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-sky-400 hover:bg-[var(--bg-panel-hover)]"
            >
              <IconFlashcards size={14} />
            </button>

            <button
              type="button"
              title="Start Presentation Walkthrough (F5)"
              aria-label="Start Presentation"
              onClick={startPresentation}
              className="hidden md:inline-flex p-1.5 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              <IconPlay size={13} className="text-[var(--accent-primary)]" />
            </button>

            <button
              type="button"
              aria-label="Export or Import"
              title="Export / Import"
              onClick={() => setExportModalOpen(true)}
              className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] whitespace-nowrap shrink-0"
            >
              <IconDownload size={14} />
              <span className="hidden 2xl:inline">Export</span>
            </button>

            <button
              type="button"
              title="Keyboard Shortcuts (?)"
              aria-label="Keyboard Shortcuts"
              onClick={() => setShortcutsOpen(true)}
              className="hidden md:inline-flex p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
            >
              <IconHelp size={14} />
            </button>

            {/* Appearance Popover: 6 Themes (incl. Cotton Candy & Cyberpunk Volt) + 3 Spacing Densities */}
            {appearanceOpen && (
              <div
                role="dialog"
                aria-label="Theme and Spacing Settings"
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute right-0 top-12 w-[336px] hud-panel rounded-2xl p-3.5 shadow-2xl space-y-3.5 z-40"
              >
                <div>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-2">
                    Color Theme
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {THEME_PRESETS.map((preset) => {
                      const active = theme === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setTheme(preset.id)}
                          className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-left border transition-colors ${
                            active
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                              : 'border-[var(--border-panel)] bg-[var(--bg-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="flex items-center -space-x-1 shrink-0">
                            {preset.swatches.map((hex, i) => (
                              <span
                                key={i}
                                className="w-2.5 h-2.5 rounded-full border border-black/15"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </span>
                          <span className="text-[11px] font-medium whitespace-nowrap">
                            {preset.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-panel)]">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                    Spacing Density
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'compact', label: 'Compact' },
                        { id: 'normal', label: 'Normal' },
                        { id: 'spacious', label: 'Spacious' },
                      ] as { id: LayoutDensity; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDensity(opt.id)}
                        className={`py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                          density === opt.id
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                            : 'border-[var(--border-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-panel)]">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                    Canvas Background
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'dots', label: 'Dots' },
                        { id: 'grid', label: 'Grid' },
                        { id: 'blank', label: 'Blank' },
                      ] as { id: CanvasPattern; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCanvasPattern(opt.id)}
                        className={`py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                          canvasPattern === opt.id
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                            : 'border-[var(--border-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-panel)] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Auto-Rollup Progress
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      Compute parent % from child tasks
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(doc.autoRollupProgress)}
                    aria-label="Toggle Auto-Rollup Parent Progress"
                    onClick={() => {
                      if (isLocked) {
                        notifyLocked();
                        return;
                      }
                      const nextVal = !doc.autoRollupProgress;
                      setDoc({
                        ...doc,
                        autoRollupProgress: nextVal,
                        updatedAt: Date.now(),
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      doc.autoRollupProgress
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-500'
                        : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {doc.autoRollupProgress ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-panel)] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Auto-Numbering (1.1.2)
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      Show hierarchy numbers on nodes & outline
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(doc.autoNumbering)}
                    aria-label="Toggle Auto-Numbering"
                    onClick={() => {
                      if (isLocked) {
                        notifyLocked();
                        return;
                      }
                      const nextVal = !doc.autoNumbering;
                      setDoc({
                        ...doc,
                        autoNumbering: nextVal,
                        updatedAt: Date.now(),
                      });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      doc.autoNumbering
                        ? 'bg-sky-500/20 border-sky-500 text-sky-400'
                        : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {doc.autoNumbering ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            )}

            {/* Filter & Depth Popover */}
            {filterOpen && (
              <div
                role="dialog"
                aria-label="Filter and Branch Depth"
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute right-0 top-12 w-72 hud-panel rounded-2xl p-3.5 shadow-2xl space-y-3 z-40"
              >
                <div>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                    Branch Depth
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDoc(collapseToDepth(doc, 1))}
                      className="py-1.5 rounded-lg text-[11px] font-medium border border-[var(--border-panel)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
                    >
                      Level 1
                    </button>
                    <button
                      type="button"
                      onClick={() => setDoc(collapseToDepth(doc, 2))}
                      className="py-1.5 rounded-lg text-[11px] font-medium border border-[var(--border-panel)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
                    >
                      Level 2
                    </button>
                    <button
                      type="button"
                      onClick={() => setDoc(collapseToDepth(doc, Infinity))}
                      className="py-1.5 rounded-lg text-[11px] font-medium border border-[var(--border-panel)] text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
                    >
                      Expand All
                    </button>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[var(--border-panel)]">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                    Priority Filter
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFilter((f) => ({ ...f, priority: undefined }))
                      }
                      className={`py-1 rounded-lg text-[11px] font-medium border ${
                        filter.priority === undefined
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                          : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                      }`}
                    >
                      All
                    </button>
                    {([1, 2, 3] as PriorityLevel[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          setFilter((f) => ({
                            ...f,
                            priority: f.priority === p ? undefined : p,
                          }))
                        }
                        className={`py-1 rounded-lg text-[11px] font-bold border tabular-nums ${
                          filter.priority === p
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                            : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                        }`}
                      >
                        P{p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                    Progress Filter
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: undefined, label: 'All' },
                        { id: 'todo-only', label: 'To Do (0%)' },
                        { id: 'in-progress', label: 'In Progress' },
                        { id: 'done-only', label: 'Done' },
                      ] as {
                        id: MapFilterState['progress'];
                        label: string;
                      }[]
                    ).map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() =>
                          setFilter((f) => ({ ...f, progress: opt.id }))
                        }
                        className={`py-1 rounded-lg text-[11px] font-medium border ${
                          filter.progress === opt.id
                            ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                            : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {allMapTags.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                      Tag Filter
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {allMapTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setFilter((f) => ({
                              ...f,
                              tag: f.tag === tag ? undefined : tag,
                            }))
                          }
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                            filter.tag === tag
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                              : 'border-[var(--border-panel)] text-[var(--text-secondary)]'
                          }`}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {filterResult && (
                  <div className="pt-2 border-t border-[var(--border-panel)] flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {filterResult.matchCount} match
                      {filterResult.matchCount === 1 ? '' : 'es'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setFilter({})}
                      className="font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      Clear Filter
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>
      )}

      {/* Branch Drill-Down Breadcrumb Bar */}
      {!focusMode && !isPresenting && hoisted.breadcrumbs.length > 1 && (
        <nav
          aria-label="Branch Focus Breadcrumbs"
          className="no-print fixed top-16 left-3 z-20 hud-panel rounded-xl px-2.5 py-1.5 flex items-center gap-1 text-xs shadow-lg max-w-[calc(100vw-24px)] overflow-x-auto"
        >
          <IconFocusBranch
            size={13}
            className="text-[var(--accent-primary)] shrink-0 mr-0.5"
          />
          {hoisted.breadcrumbs.map((crumb, idx) => {
            const isLast = idx === hoisted.breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.id}>
                {idx > 0 && (
                  <span className="text-[var(--text-muted)] px-0.5">/</span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    idx === 0 ? handleHoistNode(null) : handleHoistNode(crumb.id)
                  }
                  className={`px-1.5 py-0.5 rounded-md truncate max-w-[140px] transition-colors ${
                    isLast
                      ? 'font-semibold text-[var(--text-primary)] bg-[var(--accent-soft)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
                  }`}
                >
                  {crumb.label}
                </button>
              </React.Fragment>
            );
          })}
          <span className="h-3.5 w-px bg-[var(--border-panel)] mx-1 shrink-0" />
          <button
            type="button"
            aria-label="Exit Branch Focus"
            onClick={() => handleHoistNode(null)}
            className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-sky-400 hover:bg-[var(--bg-panel-hover)] whitespace-nowrap shrink-0"
          >
            Exit Focus
          </button>
        </nav>
      )}

      {/* Pinned Offsets Reset Chip */}
      {!focusMode && !isPresenting && pinnedCount > 0 && (
        <div
          className={`no-print fixed top-16 z-20 hud-panel rounded-xl px-2.5 py-1 flex items-center gap-2 text-[11px] shadow-lg transition-all ${
            inspectorOpen ? 'right-4 md:right-[348px]' : 'right-4'
          }`}
        >
          <IconMovePin size={12} className="text-amber-400 shrink-0" />
          <span className="text-[var(--text-secondary)] tabular-nums">
            {pinnedCount} pinned
          </span>
          {!isLocked && (
            <button
              type="button"
              onClick={() => {
                setDoc(resetAllNodeOffsets(doc));
                notify('Reset all pinned positions to auto-layout');
              }}
              className="font-semibold text-[var(--accent-primary)] hover:underline whitespace-nowrap"
            >
              Reset Layout
            </button>
          )}
        </div>
      )}

      {/* Active Spotlight Filter Chip */}
      {!focusMode && !isPresenting && filterResult && (
        <div className="no-print fixed top-16 left-1/2 -translate-x-1/2 z-20 hud-panel rounded-xl px-3 py-1.5 flex items-center gap-2.5 text-xs">
          <span className="text-[var(--text-secondary)] tabular-nums">
            Spotlight: <strong className="text-[var(--text-primary)]">{filterResult.matchCount}</strong> matching node{filterResult.matchCount === 1 ? '' : 's'}
            {filter.tag ? ` · #${filter.tag}` : ''}
            {filter.priority ? ` · P${filter.priority}` : ''}
          </span>
          <button
            type="button"
            onClick={() => setFilter({})}
            className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
          >
            Clear
          </button>
        </div>
      )}

      {/* Mobile Touch Ergonomics Quick-Action Dock (< 768px) */}
      {!focusMode && !isPresenting && (
        <div
          aria-label="Mobile Quick Actions"
          className="no-print md:hidden fixed bottom-16 right-3 z-20 hud-panel rounded-xl px-1.5 py-1 flex items-center gap-1 shadow-xl"
        >
          <button
            type="button"
            disabled={isLocked}
            title="Add Child Node"
            aria-label="Mobile Add Child Node"
            onClick={() => handleAddChild(primarySelectedId)}
            className="p-2 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-40"
          >
            <IconChild size={14} />
          </button>
          <button
            type="button"
            disabled={isLocked || primarySelectedId === doc.rootId}
            title="Add Sibling Node"
            aria-label="Mobile Add Sibling Node"
            onClick={() => handleAddSibling(primarySelectedId)}
            className="p-2 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] disabled:opacity-40"
          >
            <IconSibling size={14} />
          </button>
          <button
            type="button"
            title={
              interactionMode === 'move'
                ? 'Switch to Select Mode'
                : 'Switch to Freeform Move Mode'
            }
            aria-label="Mobile Toggle Move Mode"
            onClick={() =>
              setInteractionMode((m) => (m === 'move' ? 'select' : 'move'))
            }
            className={`p-2 rounded-lg transition-colors ${
              interactionMode === 'move'
                ? 'bg-[var(--accent-soft)] text-amber-400'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <IconMovePin size={14} />
          </button>
          <button
            type="button"
            disabled={!canUndo}
            title="Undo"
            aria-label="Mobile Undo"
            onClick={undo}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35"
          >
            <IconUndo size={14} />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            title="Redo"
            aria-label="Mobile Redo"
            onClick={redo}
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35"
          >
            <IconRedo size={14} />
          </button>
        </div>
      )}

      {/* BOTTOM-LEFT HUD: Zoom, Fit, Center Root, Focus/Zen Mode */}
      {!isPresenting && (
      <div className="no-print fixed bottom-4 left-4 z-20 flex items-center gap-1 hud-panel rounded-xl px-2 py-1.5">
        <button
          type="button"
          title="Zoom Out"
          aria-label="Zoom Out"
          onClick={() => {
            const nextZ = Math.max(0.15, viewport.zoom / 1.18);
            const cx = canvasSize.width / 2;
            const cy = canvasSize.height / 2;
            const wx = (cx - viewport.x) / viewport.zoom;
            const wy = (cy - viewport.y) / viewport.zoom;
            animateViewportTo({
              zoom: nextZ,
              x: cx - wx * nextZ,
              y: cy - wy * nextZ,
            });
          }}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <IconMinus size={14} />
        </button>

        <button
          type="button"
          title="Reset Zoom to 100%"
          aria-label="Reset Zoom"
          onClick={() => centerOnNode(primarySelectedId, 1)}
          className="px-2 py-1 rounded-lg text-xs font-mono font-medium tabular-nums text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)] min-w-[46px] text-center"
        >
          {zoomPercent}%
        </button>

        <button
          type="button"
          title="Zoom In"
          aria-label="Zoom In"
          onClick={() => {
            const nextZ = Math.min(3.0, viewport.zoom * 1.18);
            const cx = canvasSize.width / 2;
            const cy = canvasSize.height / 2;
            const wx = (cx - viewport.x) / viewport.zoom;
            const wy = (cy - viewport.y) / viewport.zoom;
            animateViewportTo({
              zoom: nextZ,
              x: cx - wx * nextZ,
              y: cy - wy * nextZ,
            });
          }}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <IconPlus size={14} />
        </button>

        <span className="h-4 w-px bg-[var(--border-panel)] mx-0.5" aria-hidden="true" />

        <button
          type="button"
          title="Fit Map to Screen"
          aria-label="Fit to Screen"
          onClick={fitToScreen}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <IconFit size={14} />
        </button>

        <button
          type="button"
          title="Center Root Node"
          aria-label="Center Root Node"
          onClick={() => centerOnNode(effectiveDoc.rootId, 1)}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
        >
          <IconCrosshair size={14} />
        </button>

        <button
          type="button"
          title={
            hoistNodeId
              ? 'Exit Branch Focus'
              : 'Focus Into Selected Branch (Drill-Down)'
          }
          aria-label="Toggle Branch Focus"
          disabled={!hoistNodeId && primarySelectedId === doc.rootId}
          onClick={() =>
            handleHoistNode(hoistNodeId ? null : primarySelectedId)
          }
          className={`p-1.5 rounded-lg transition-colors disabled:opacity-35 ${
            hoistNodeId
              ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
          }`}
        >
          <IconFocusBranch size={14} />
        </button>

        <button
          type="button"
          title="Toggle Focus / Zen Mode (F11)"
          aria-label="Toggle Focus Mode"
          aria-pressed={focusMode}
          onClick={() => setFocusMode((v) => !v)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            focusMode
              ? 'bg-sky-500 text-white'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
          }`}
        >
          <IconFocus size={14} />
          <span className="hidden sm:inline">{focusMode ? 'Exit Zen' : 'Focus'}</span>
        </button>
      </div>
      )}

      {/* Floating Multi-Select Batch Actions Bar */}
      {!isLocked && !isPresenting && !editingNodeId && selectedIds.length >= 2 && (
        <div
          role="region"
          aria-label="Batch Actions"
          className="no-print fixed bottom-16 md:bottom-4 left-1/2 -translate-x-1/2 z-30 hud-panel rounded-2xl px-3 py-1.5 flex items-center gap-2 shadow-2xl max-w-[calc(100vw-24px)] overflow-x-auto"
        >
          <span className="text-[11px] font-semibold text-[var(--text-primary)] whitespace-nowrap tabular-nums">
            {selectedIds.length} selected
          </span>
          <span className="h-4 w-px bg-[var(--border-panel)] shrink-0" />
          <div className="flex items-center gap-1 shrink-0" aria-label="Batch Color">
            {BRANCH_PALETTE.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                title={`Color ${c}`}
                aria-label={`Apply color ${c} to selected`}
                onClick={() => {
                  setDoc(batchUpdateNodes(doc, selectedIds, { color: c }));
                  notify(`Updated color for ${selectedIds.length} nodes`);
                }}
                className="w-4 h-4 rounded-full border border-black/20 hover:scale-110 transition-transform"
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <span className="h-4 w-px bg-[var(--border-panel)] shrink-0" />
          <div className="flex items-center gap-1 shrink-0">
            {([1, 2, 3] as PriorityLevel[]).map((p) => (
              <button
                key={p}
                type="button"
                aria-label={`Set Priority P${p} for selected`}
                onClick={() => {
                  setDoc(batchUpdateNodes(doc, selectedIds, { priority: p }));
                  notify(`Set P${p} for ${selectedIds.length} nodes`);
                }}
                className="px-1.5 py-0.5 rounded-md text-[10px] font-bold border border-[var(--border-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]"
              >
                P{p}
              </button>
            ))}
          </div>
          <span className="h-4 w-px bg-[var(--border-panel)] shrink-0" />
          <button
            type="button"
            aria-label="Mark Selected Done"
            onClick={() => {
              setDoc(batchUpdateNodes(doc, selectedIds, { progress: 'done' }));
              notify(`Marked ${selectedIds.length} nodes done`);
            }}
            className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 whitespace-nowrap shrink-0"
          >
            Done
          </button>
          <button
            type="button"
            aria-label="Group Selected into Parent"
            onClick={() => {
              const { doc: next, newParentId } = groupNodesIntoParent(
                doc,
                selectedIds,
                'Group'
              );
              if (newParentId) {
                setDoc(next);
                setSelectedIds([newParentId]);
                setEditingNodeId(newParentId);
                notify('Grouped selected nodes into parent');
              } else {
                notify('Select non-root nodes to group');
              }
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-sky-500 text-white hover:bg-sky-400 whitespace-nowrap shrink-0"
          >
            <IconGroup size={12} />
            <span>Group</span>
          </button>
          <button
            type="button"
            aria-label="Clear Multi-Selection"
            onClick={() => setSelectedIds([primarySelectedId])}
            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconClose size={12} />
          </button>
        </div>
      )}

      {/* BOTTOM-RIGHT HUD: Mini-Map */}
      {!focusMode && !isPresenting && (
        <MiniMap
          layout={layout}
          viewport={viewport}
          canvasSize={canvasSize}
          collapsed={minimapCollapsed}
          onToggleCollapse={() => {
            const next = !minimapCollapsed;
            setMinimapCollapsed(next);
            savePreferences({ minimapCollapsed: next });
          }}
          onPanToWorld={panToWorldPoint}
        />
      )}

      {/* Presentation Walkthrough Overlay */}
      {isPresenting && presentationIdx !== null && (
        <PresentationBar
          currentNode={doc.nodes[presentationSeq[presentationIdx]] || null}
          currentIndex={presentationIdx}
          totalSlides={presentationSeq.length}
          onPrev={() => goToSlide(presentationIdx - 1)}
          onNext={() => goToSlide(presentationIdx + 1)}
          onExit={exitPresentation}
        />
      )}

      {/* SIDEBARS & MODALS */}
      {!focusMode && !isPresenting && inboxOpen && (
        <InboxDrawer
          doc={doc}
          defaultTargetId={primarySelectedId}
          readOnly={isLocked}
          onAddItem={(text) => {
            if (isLocked) return;
            const { doc: next } = addInboxItem(doc, text);
            setDoc(next);
          }}
          onPromoteItem={(itemId, targetParentId) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            const { doc: next, newNodeId } = promoteInboxItemToNode(
              doc,
              itemId,
              targetParentId
            );
            setDoc(next);
            if (newNodeId) {
              setSelectedIds([newNodeId]);
              notify('Moved idea onto mind map');
            }
          }}
          onDeleteItem={(itemId) => {
            if (isLocked) return;
            setDoc(deleteInboxItem(doc, itemId));
          }}
          onClose={() => setInboxOpen(false)}
        />
      )}

      {!focusMode && !isPresenting && outlineOpen && (
        <OutlineSidebar
          doc={doc}
          selectedIds={selectedIds}
          hierarchyNumbers={outlineNumbers}
          onClose={() => setOutlineOpen(false)}
          onSelectAndCenter={(id) => {
            setSelectedIds([id]);
            setSelectedCrossLinkId(null);
            centerOnNode(id);
          }}
          onUpdateText={(nodeId, text) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(updateNode(doc, nodeId, { text }));
          }}
          onAddChild={(parentId) => handleAddChild(parentId)}
          onReorder={(nodeId, dir) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(reorderSibling(doc, nodeId, dir));
          }}
          onMoveNode={(nodeId, newParentId, insertIndex) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(reparentNode(doc, nodeId, newParentId, insertIndex));
            notify('Updated hierarchy');
          }}
          onToggleCollapse={(nodeId) => setDoc(toggleCollapse(doc, nodeId))}
          onDelete={(nodeId) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            const { doc: next, nextSelectedId } = deleteNodes(doc, [nodeId]);
            setDoc(next);
            setSelectedIds([nextSelectedId]);
          }}
        />
      )}

      {!focusMode && !isPresenting && inspectorOpen && (
        <InspectorPanel
          doc={doc}
          allMaps={maps}
          readOnly={isLocked}
          selectedNode={selectedNode}
          selectedCrossLink={selectedCrossLink}
          initialTab={inspectorTab}
          onClose={() => setInspectorOpen(false)}
          onUpdateNode={(nodeId, patch) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(updateNode(doc, nodeId, patch));
          }}
          onMergeMapBranch={(targetParentId, sourceMap) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            const { doc: next, newNodeId } = mergeMapAsSubtree(
              doc,
              targetParentId,
              sourceMap
            );
            setDoc(next);
            setSelectedIds([newNodeId]);
            notify(`Merged "${sourceMap.title}" as subtree`);
          }}
          onAddSummaryBracket={(parentId, startIdx, endIdx, label) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            const { doc: next } = addSummaryBracket(
              doc,
              parentId,
              startIdx,
              endIdx,
              label
            );
            setDoc(next);
            notify('Added summary bracket');
          }}
          onDeleteSummaryBracket={(bracketId) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(deleteSummaryBracket(doc, bracketId));
            notify('Removed summary bracket');
          }}
          onApplyStyleSiblings={(nodeId) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(applyStyleToSiblings(doc, nodeId));
            notify('Applied style to sibling nodes');
          }}
          onApplyStyleBranch={(nodeId) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(applyStyleToBranch(doc, nodeId));
            notify('Applied style across child branch');
          }}
          onOpenNotesDrawer={() => setNotesDrawerOpen(true)}
          onNotify={notify}
          onUpdateLineStyle={(lineStyle: LineStyle) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc({ ...doc, lineStyle, updatedAt: Date.now() });
          }}
          onUpdateCrossLink={(linkId, label) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(updateCrossLink(doc, linkId, { label }));
          }}
          onDeleteCrossLink={(linkId) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(deleteCrossLink(doc, linkId));
            setSelectedCrossLinkId(null);
          }}
        />
      )}

      {!focusMode && !isPresenting && timerOpen && (
        <FocusTimerWidget
          linkedNodeText={selectedNode?.text || doc.title}
          onNotify={notify}
          onClose={() => setTimerOpen(false)}
        />
      )}

      {insightsOpen && (
        <InsightsModal
          doc={doc}
          onJumpToNode={(id) => {
            setInsightsOpen(false);
            handleJumpToNode(id);
          }}
          onClose={() => setInsightsOpen(false)}
        />
      )}

      {kanbanOpen && (
        <KanbanModal
          doc={doc}
          onMoveTask={(nodeId: string, column: KanbanColumnId) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(moveKanbanTaskToColumn(doc, nodeId, column));
          }}
          onAddTask={(parentId: string, text: string, priority?: PriorityLevel) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            const res = addChildNode(doc, parentId, text);
            const updated = updateNode(res.doc, res.newNodeId, {
              progress: 'todo',
              priority,
            });
            setDoc(updated);
            notify(`Added task "${text}"`);
          }}
          onJumpToNode={(id) => {
            setKanbanOpen(false);
            handleJumpToNode(id);
          }}
          onClose={() => setKanbanOpen(false)}
        />
      )}

      {timelineOpen && (
        <TimelineModal
          doc={doc}
          readOnly={isLocked}
          onUpdateNode={(nodeId, patch) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(updateNode(doc, nodeId, patch));
          }}
          onCycleProgress={(nodeId) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(cycleNodeProgress(doc, nodeId));
          }}
          onJumpToNode={(id) => {
            setTimelineOpen(false);
            handleJumpToNode(id);
          }}
          onClose={() => setTimelineOpen(false)}
        />
      )}

      {flashcardsOpen && (
        <FlashcardsModal
          doc={doc}
          selectedNodeId={primarySelectedId}
          onFocusNode={handleJumpToNode}
          onClose={() => setFlashcardsOpen(false)}
        />
      )}

      {notesDrawerOpen && selectedNode && (
        <NotesDrawer
          node={selectedNode}
          onUpdateNode={(nodeId, patch) => {
            if (isLocked) {
              notifyLocked();
              return;
            }
            setDoc(updateNode(doc, nodeId, patch));
          }}
          onNotify={notify}
          onClose={() => setNotesDrawerOpen(false)}
        />
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextMenuItems}
          onClose={() => setContextMenu(null)}
        />
      )}

      {searchOpen && (
        <CommandPalette
          doc={doc}
          actions={commandActions}
          onClose={() => setSearchOpen(false)}
          onJumpToNode={handleJumpToNode}
        />
      )}

      {mapsDrawerOpen && (
        <MapsDrawer
          maps={maps}
          activeMapId={activeMapId}
          customTemplates={customTemplates}
          onClose={() => setMapsDrawerOpen(false)}
          onSelectMap={handleSwitchMap}
          onCreateMap={handleCreateMap}
          onCreateFromCustomTemplate={handleCreateFromCustomTemplate}
          onSaveCurrentAsTemplate={handleSaveCurrentAsTemplate}
          onDeleteCustomTemplate={handleDeleteCustomTemplate}
          onDuplicateMap={handleDuplicateMap}
          onRenameMap={(id, title) => {
            if (id === doc.id) {
              setDoc({ ...doc, title, updatedAt: Date.now() });
              setTitleDraft(title);
            } else {
              const target = maps.find((m) => m.id === id);
              if (target) {
                const updated = { ...target, title, updatedAt: Date.now() };
                setMaps((prev) => prev.map((m) => (m.id === id ? updated : m)));
                saveMap(updated);
              }
            }
          }}
          onDeleteMap={handleDeleteMap}
          onRestoreWorkspace={handleRestoreWorkspace}
          onNotify={notify}
        />
      )}

      {exportModalOpen && (
        <ExportModal
          doc={doc}
          allMaps={maps}
          layout={layout}
          theme={theme}
          onClose={() => setExportModalOpen(false)}
          onPrintOutline={handlePrintOutline}
          onImportDocument={handleImportDocument}
          onRestoreWorkspace={handleRestoreWorkspace}
          onNotify={notify}
        />
      )}

      {shortcutsOpen && (
        <ShortcutsModal onClose={() => setShortcutsOpen(false)} />
      )}

      {historyOpen && (
        <HistoryModal
          mapTitle={doc.title}
          currentDoc={doc}
          snapshots={snapshots}
          onSaveSnapshot={handleSaveSnapshot}
          onRestoreSnapshot={handleRestoreSnapshot}
          onDeleteSnapshot={handleDeleteSnapshot}
          onJumpToNode={(id) => {
            setHistoryOpen(false);
            handleJumpToNode(id);
          }}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {findReplaceOpen && (
        <FindReplaceModal
          doc={doc}
          onReplaceAll={(query, replacement, options) => {
            const { doc: next, replacedCount, affectedNodeCount } =
              findAndReplaceInMap(doc, query, replacement, options);
            if (replacedCount > 0) {
              setDoc(next);
              if (next.title !== doc.title) setTitleDraft(next.title);
              notify(
                `Replaced ${replacedCount} match${replacedCount === 1 ? '' : 'es'} across ${affectedNodeCount} node${affectedNodeCount === 1 ? '' : 's'}`
              );
            }
          }}
          onJumpToNode={(id) => {
            setFindReplaceOpen(false);
            handleJumpToNode(id);
          }}
          onClose={() => setFindReplaceOpen(false)}
        />
      )}

      {/* Printable Outline View (hidden on screen, rendered cleanly during Print Outline Document) */}
      {printOutlineActive && (
        <article className="print-only-outline hidden text-slate-900 bg-white space-y-4">
          <header className="border-b border-slate-300 pb-3">
            <h1 className="text-2xl font-bold">{doc.title}</h1>
            <p className="text-xs text-slate-600">
              {Object.keys(doc.nodes).length} topics · Exported{' '}
              {new Date().toLocaleDateString()}
            </p>
          </header>
          <div className="space-y-3">
            {buildPresentationSequence(doc).map((id) => {
              const n = doc.nodes[id];
              if (!n) return null;
              let depth = 0;
              let curr = n;
              while (curr.parentId && doc.nodes[curr.parentId]) {
                depth++;
                curr = doc.nodes[curr.parentId];
              }
              return (
                <div
                  key={`print-${id}`}
                  style={{ marginLeft: `${Math.min(depth, 5) * 18}px` }}
                  className="space-y-1"
                >
                  <div className="font-semibold text-sm">
                    {n.emoji ? `${n.emoji} ` : ''}
                    {n.text}
                    {n.priority ? ` [P${n.priority}]` : ''}
                    {n.progress ? ` (${n.progress})` : ''}
                  </div>
                  {n.image && (
                    <img
                      src={n.image}
                      alt=""
                      className="max-w-[240px] max-h-[160px] rounded border border-slate-300"
                    />
                  )}
                  {n.notes?.trim() && (
                    <p className="text-xs text-slate-700 whitespace-pre-wrap pl-3 border-l-2 border-slate-300">
                      {n.notes}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </article>
      )}

      {iosInstallOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIosInstallOpen(false);
          }}
        >
          <div className="w-full max-w-sm hud-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Install OTG Mindmap on iOS
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setIosInstallOpen(false)}
              className="w-full py-2 rounded-lg text-xs font-medium bg-sky-500 text-white"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-xl hud-panel text-xs font-medium text-[var(--text-primary)] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
