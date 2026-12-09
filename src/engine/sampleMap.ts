import { MindMapDocument } from '../types/mindmap';

export function createSampleWelcomeMap(): MindMapDocument {
  const now = Date.now();
  return {
    id: 'map_welcome_guide',
    title: 'Welcome & Shortcuts Guide',
    createdAt: now,
    updatedAt: now,
    layoutMode: 'mindmap',
    lineStyle: 'tapered',
    rootId: 'n_root',
    nodes: {
      n_root: {
        id: 'n_root',
        parentId: null,
        childrenIds: ['n_kb', 'n_visuals', 'n_views', 'n_export'],
        text: 'OTG Mindmap',
        shape: 'pill',
        notes:
          'Welcome to **OTG Mindmap** — an offline-first workspace stored locally in IndexedDB.\n\nTry pressing **Tab** to add a child node, **Enter** to add a sibling, or **?** to view every shortcut.',
      },

      // Right Branch 1: Keyboard-First Workflow
      n_kb: {
        id: 'n_kb',
        parentId: 'n_root',
        childrenIds: ['n_kb_tab', 'n_kb_nav', 'n_kb_search'],
        text: 'Keyboard Workflow',
        shape: 'rect',
        side: 'right',
        marker: 'idea',
        priority: 1,
        boundary: {
          enabled: true,
          label: 'Power Shortcuts',
        },
      },
      n_kb_tab: {
        id: 'n_kb_tab',
        parentId: 'n_kb',
        childrenIds: [],
        text: '`Tab` Child · `Enter` Sibling',
        shape: 'rect',
        progress: 'done',
      },
      n_kb_nav: {
        id: 'n_kb_nav',
        parentId: 'n_kb',
        childrenIds: [],
        text: '`F2` or `Space` to Edit\n`Shift+Enter` for New Line',
        shape: 'rect',
        progress: '75',
      },
      n_kb_search: {
        id: 'n_kb_search',
        parentId: 'n_kb',
        childrenIds: [],
        text: '`Ctrl/Cmd+K` Quick Search',
        shape: 'underline',
        notes: 'Fuzzy search jumps straight to any node title or note.',
      },

      // Right Branch 2: Offline & Export
      n_export: {
        id: 'n_export',
        parentId: 'n_root',
        childrenIds: ['n_exp_idb', 'n_exp_fmt'],
        text: 'Offline & Export',
        shape: 'rect',
        side: 'right',
        marker: 'flag',
        progress: 'done',
      },
      n_exp_idb: {
        id: 'n_exp_idb',
        parentId: 'n_export',
        childrenIds: [],
        text: 'Auto-Saved in **IndexedDB**',
        shape: 'rect',
        notes: 'Every edit persists locally across reloads with zero servers.',
      },
      n_exp_fmt: {
        id: 'n_exp_fmt',
        parentId: 'n_export',
        childrenIds: [],
        text: 'SVG · 3x PNG · Markdown · JSON',
        shape: 'pill',
        hyperlink: 'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API',
      },

      // Left Branch 1: Visual Styling
      n_visuals: {
        id: 'n_visuals',
        parentId: 'n_root',
        childrenIds: ['n_vis_shapes', 'n_vis_links', 'n_vis_fold'],
        text: 'Rich Visual Styling',
        shape: 'rect',
        side: 'left',
        marker: 'star',
      },
      n_vis_shapes: {
        id: 'n_vis_shapes',
        parentId: 'n_visuals',
        childrenIds: [],
        text: 'Shapes: Pill, Rect & Diamond',
        shape: 'diamond',
        priority: 2,
      },
      n_vis_links: {
        id: 'n_vis_links',
        parentId: 'n_visuals',
        childrenIds: [],
        text: 'Cross-Links & *Boundaries*',
        shape: 'rect',
        notes:
          'Connect any two unrelated nodes with dashed relationship arrows using the Link tool in the top bar.',
      },
      n_vis_fold: {
        id: 'n_vis_fold',
        parentId: 'n_visuals',
        childrenIds: ['n_vis_fold_a', 'n_vis_fold_b'],
        text: 'Foldable Subtree',
        shape: 'rect',
        collapsed: true,
      },
      n_vis_fold_a: {
        id: 'n_vis_fold_a',
        parentId: 'n_vis_fold',
        childrenIds: [],
        text: 'Hidden Child A',
        shape: 'rect',
      },
      n_vis_fold_b: {
        id: 'n_vis_fold_b',
        parentId: 'n_vis_fold',
        childrenIds: [],
        text: 'Hidden Child B',
        shape: 'rect',
      },

      // Left Branch 2: Views & Layouts
      n_views: {
        id: 'n_views',
        parentId: 'n_root',
        childrenIds: ['n_view_layout', 'n_view_outline'],
        text: 'Layouts & Dual Sync',
        shape: 'rect',
        side: 'left',
        progress: '50',
      },
      n_view_layout: {
        id: 'n_view_layout',
        parentId: 'n_views',
        childrenIds: [],
        text: 'Mind Map · Logic · Org Chart',
        shape: 'rect',
      },
      n_view_outline: {
        id: 'n_view_outline',
        parentId: 'n_views',
        childrenIds: [],
        text: 'Real-Time **Outline View**',
        shape: 'underline',
        notes: 'Open the Outline sidebar to edit and reorder hierarchically in sync.',
      },
    },
    crossLinks: [
      {
        id: 'link_welcome_1',
        fromId: 'n_kb_search',
        toId: 'n_view_outline',
        label: 'Fast Navigation',
      },
      {
        id: 'link_welcome_2',
        fromId: 'n_vis_links',
        toId: 'n_kb',
        label: 'Grouped Here',
      },
    ],
  };
}
