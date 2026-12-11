export type LayoutMode = 'mindmap' | 'logic-right' | 'logic-left' | 'org' | 'fishbone';

export type LineStyle = 'tapered' | 'bezier' | 'orthogonal';

export type NodeShape = 'pill' | 'rect' | 'underline' | 'diamond';

export type NodeSizeScale = 'sm' | 'md' | 'lg';

export type NodeVisualVariant = 'filled' | 'outline';

export type CanvasPattern = 'dots' | 'grid' | 'blank';

export type PriorityLevel = 1 | 2 | 3;

export type ProgressState = 'todo' | '25' | '50' | '75' | 'done';

export type NodeMarker = 'flag' | 'idea' | 'star' | 'warning';

export type ThemeMode =
  | 'dark'
  | 'light'
  | 'warm-paper'
  | 'ocean'
  | 'cotton-candy'
  | 'cyberpunk-volt';

export type LayoutDensity = 'compact' | 'normal' | 'spacious';

export type InteractionMode = 'select' | 'move' | 'draw' | 'pan';

export interface SketchPoint {
  x: number;
  y: number;
}

export interface SketchStroke {
  id: string;
  tool: 'pen' | 'highlighter';
  color: string;
  width: number;
  opacity?: number;
  points: SketchPoint[];
}

export interface MapFilterState {
  priority?: PriorityLevel;
  progress?: 'todo-only' | 'in-progress' | 'done-only';
  tag?: string;
}

export interface MindNode {
  id: string;
  parentId: string | null;
  childrenIds: string[];
  text: string;
  notes?: string;
  hyperlink?: string;
  linkedMapId?: string;
  tags?: string[];
  shape?: NodeShape;
  fontSize?: NodeSizeScale;
  variant?: NodeVisualVariant;
  color?: string; // Explicit override; otherwise inherits from Level 1 branch
  side?: 'left' | 'right'; // Optional explicit side hint for Level 1 in balanced mindmap
  collapsed?: boolean;
  priority?: PriorityLevel;
  progress?: ProgressState;
  startDate?: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  marker?: NodeMarker;
  emoji?: string;
  image?: string;
  audioNote?: {
    id: string;
    durationSec: number;
    mimeType: string;
    createdAt: number;
  };
  dx?: number; // Manual horizontal offset on top of auto-layout
  dy?: number; // Manual vertical offset on top of auto-layout
  boundary?: {
    enabled: boolean;
    label?: string;
    color?: string;
  };
}

export interface SummaryBracket {
  id: string;
  parentId: string;
  startIndex: number;
  endIndex: number;
  label: string;
  color?: string;
}

export interface StickyNote {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  width?: number;
}

export interface InboxItem {
  id: string;
  text: string;
  createdAt: number;
}

export interface CrossLink {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
  color?: string;
}

export interface ViewportState {
  x: number;
  y: number;
  zoom: number;
}

export interface MindMapDocument {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  layoutMode: LayoutMode;
  lineStyle: LineStyle;
  rootId: string;
  nodes: Record<string, MindNode>;
  crossLinks: CrossLink[];
  summaryBrackets?: SummaryBracket[];
  stickyNotes?: StickyNote[];
  inboxItems?: InboxItem[];
  sketches?: SketchStroke[];
  autoRollupProgress?: boolean;
  autoNumbering?: boolean;
  locked?: boolean;
  viewport?: ViewportState;
}

export interface NodeSize {
  width: number;
  height: number;
}

export interface PositionedNode {
  node: MindNode;
  x: number; // Top-left X in world coords
  y: number; // Top-left Y in world coords
  cx: number; // Center X
  cy: number; // Center Y
  width: number;
  height: number;
  depth: number;
  side: 'center' | 'left' | 'right' | 'down';
  branchColor: string;
  hiddenDescendantCount: number;
}

export interface LayoutBranch {
  id: string;
  fromId: string;
  toId: string;
  color: string;
  depth: number;
  pathD: string;
  isTapered: boolean;
}

export interface LayoutBoundary {
  nodeId: string;
  label?: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutSummaryBracket {
  id: string;
  parentId: string;
  label: string;
  color: string;
  side: 'left' | 'right' | 'down';
  anchorX: number;
  topY: number;
  bottomY: number;
  labelX: number;
  labelY: number;
}

export interface LayoutResult {
  positionedNodes: Record<string, PositionedNode>;
  orderedNodeIds: string[];
  branches: LayoutBranch[];
  boundaries: LayoutBoundary[];
  summaryBrackets?: LayoutSummaryBracket[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
}

export interface SearchMatch {
  nodeId: string;
  text: string;
  notes?: string;
  pathLabels: string[];
  score: number;
}

export interface MapSnapshot {
  id: string;
  mapId: string;
  createdAt: number;
  label: string;
  nodeCount: number;
  doc: MindMapDocument;
}

export interface CustomTemplate {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  doc: MindMapDocument;
}

export interface StylePreset {
  id: string;
  name: string;
  shape?: NodeShape;
  fontSize?: NodeSizeScale;
  variant?: NodeVisualVariant;
  color?: string;
  isBuiltIn?: boolean;
  createdAt: number;
}

