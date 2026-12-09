import { MindMapDocument } from '../types/mindmap';
import { createEmptyDocument, generateId } from './treeOps';

export interface MindMapTemplate {
  id: string;
  name: string;
  description: string;
  create: (customTitle?: string) => MindMapDocument;
}

export const MINDMAP_TEMPLATES: MindMapTemplate[] = [
  {
    id: 'blank',
    name: 'Blank Mindmap',
    description: 'Clean single root node',
    create: (customTitle) =>
      createEmptyDocument(customTitle?.trim() || 'Untitled Mindmap'),
  },
  {
    id: 'roadmap',
    name: 'Project Roadmap',
    description: 'Quarterly milestones with priority & progress tracking',
    create: (customTitle) => {
      const now = Date.now();
      const title = customTitle?.trim() || 'Product Roadmap';
      const rootId = generateId('root');
      const q1 = generateId('n');
      const q1a = generateId('n');
      const q1b = generateId('n');
      const q2 = generateId('n');
      const q2a = generateId('n');
      const q2b = generateId('n');
      const launch = generateId('n');
      const la = generateId('n');
      const lb = generateId('n');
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
            childrenIds: [q1, q2, launch],
            text: title,
            shape: 'pill',
          },
          [q1]: {
            id: q1,
            parentId: rootId,
            childrenIds: [q1a, q1b],
            text: 'Q1 · Foundation',
            side: 'right',
            priority: 1,
            boundary: { enabled: true, label: 'Core Sprint' },
          },
          [q1a]: {
            id: q1a,
            parentId: q1,
            childrenIds: [],
            text: 'Architecture & Data Model',
            progress: 'done',
          },
          [q1b]: {
            id: q1b,
            parentId: q1,
            childrenIds: [],
            text: 'Offline Storage Engine',
            progress: '75',
          },
          [q2]: {
            id: q2,
            parentId: rootId,
            childrenIds: [q2a, q2b],
            text: 'Q2 · Experience',
            side: 'right',
            priority: 2,
          },
          [q2a]: {
            id: q2a,
            parentId: q2,
            childrenIds: [],
            text: 'Interactive Canvas Polish',
            progress: '50',
          },
          [q2b]: {
            id: q2b,
            parentId: q2,
            childrenIds: [],
            text: 'Export & Print Pipeline',
            progress: 'todo',
          },
          [launch]: {
            id: launch,
            parentId: rootId,
            childrenIds: [la, lb],
            text: 'Launch Readiness',
            side: 'left',
            marker: 'flag',
          },
          [la]: {
            id: la,
            parentId: launch,
            childrenIds: [],
            text: 'Beta Feedback & QA',
            progress: '25',
          },
          [lb]: {
            id: lb,
            parentId: launch,
            childrenIds: [],
            text: 'Release Announcement',
            progress: 'todo',
          },
        },
        crossLinks: [
          {
            id: generateId('link'),
            fromId: q1b,
            toId: la,
            label: 'Ready for QA',
          },
        ],
      };
    },
  },
  {
    id: 'swot',
    name: 'SWOT Analysis',
    description: 'Strengths, Weaknesses, Opportunities, Threats',
    create: (customTitle) => {
      const now = Date.now();
      const title = customTitle?.trim() || 'SWOT Analysis';
      const rootId = generateId('root');
      const s = generateId('n');
      const s1 = generateId('n');
      const s2 = generateId('n');
      const w = generateId('n');
      const w1 = generateId('n');
      const o = generateId('n');
      const o1 = generateId('n');
      const t = generateId('n');
      const t1 = generateId('n');
      return {
        id: generateId('map'),
        title,
        createdAt: now,
        updatedAt: now,
        layoutMode: 'mindmap',
        lineStyle: 'bezier',
        rootId,
        nodes: {
          [rootId]: {
            id: rootId,
            parentId: null,
            childrenIds: [s, o, w, t],
            text: title,
            shape: 'pill',
          },
          [s]: {
            id: s,
            parentId: rootId,
            childrenIds: [s1, s2],
            text: 'Strengths',
            side: 'right',
            color: '#34D399',
            marker: 'star',
            boundary: { enabled: true, label: 'Internal +' },
          },
          [s1]: { id: s1, parentId: s, childrenIds: [], text: 'Zero-latency offline speed' },
          [s2]: { id: s2, parentId: s, childrenIds: [], text: 'Strong domain expertise' },
          [o]: {
            id: o,
            parentId: rootId,
            childrenIds: [o1],
            text: 'Opportunities',
            side: 'right',
            color: '#38BDF8',
            marker: 'idea',
          },
          [o1]: { id: o1, parentId: o, childrenIds: [], text: 'Expand team workflows' },
          [w]: {
            id: w,
            parentId: rootId,
            childrenIds: [w1],
            text: 'Weaknesses',
            side: 'left',
            color: '#FBBF24',
          },
          [w1]: { id: w1, parentId: w, childrenIds: [], text: 'Limited onboarding templates' },
          [t]: {
            id: t,
            parentId: rootId,
            childrenIds: [t1],
            text: 'Threats',
            side: 'left',
            color: '#FB7185',
            marker: 'warning',
          },
          [t1]: { id: t1, parentId: t, childrenIds: [], text: 'Crowded SaaS alternatives' },
        },
        crossLinks: [],
      };
    },
  },
  {
    id: 'meeting',
    name: 'Meeting Notes',
    description: 'Agenda, key decisions, and assigned action items',
    create: (customTitle) => {
      const now = Date.now();
      const title = customTitle?.trim() || 'Weekly Sync Notes';
      const rootId = generateId('root');
      const agenda = generateId('n');
      const a1 = generateId('n');
      const decisions = generateId('n');
      const d1 = generateId('n');
      const actions = generateId('n');
      const act1 = generateId('n');
      const act2 = generateId('n');
      return {
        id: generateId('map'),
        title,
        createdAt: now,
        updatedAt: now,
        layoutMode: 'logic-right',
        lineStyle: 'tapered',
        rootId,
        nodes: {
          [rootId]: {
            id: rootId,
            parentId: null,
            childrenIds: [agenda, decisions, actions],
            text: title,
            shape: 'pill',
          },
          [agenda]: {
            id: agenda,
            parentId: rootId,
            childrenIds: [a1],
            text: 'Agenda Topics',
          },
          [a1]: { id: a1, parentId: agenda, childrenIds: [], text: 'Review Q2 scope & risks' },
          [decisions]: {
            id: decisions,
            parentId: rootId,
            childrenIds: [d1],
            text: 'Key Decisions',
            marker: 'star',
          },
          [d1]: { id: d1, parentId: decisions, childrenIds: [], text: 'Ship offline backup first' },
          [actions]: {
            id: actions,
            parentId: rootId,
            childrenIds: [act1, act2],
            text: 'Action Items',
            priority: 1,
          },
          [act1]: {
            id: act1,
            parentId: actions,
            childrenIds: [],
            text: 'Finalize UI specs',
            progress: '50',
          },
          [act2]: {
            id: act2,
            parentId: actions,
            childrenIds: [],
            text: 'Run browser QA suite',
            progress: 'todo',
          },
        },
        crossLinks: [],
      };
    },
  },
  {
    id: 'architecture',
    name: 'System Architecture',
    description: 'Top-down Org Chart of services & data flows',
    create: (customTitle) => {
      const now = Date.now();
      const title = customTitle?.trim() || 'System Architecture';
      const rootId = generateId('root');
      const client = generateId('n');
      const c1 = generateId('n');
      const api = generateId('n');
      const a1 = generateId('n');
      const data = generateId('n');
      const d1 = generateId('n');
      return {
        id: generateId('map'),
        title,
        createdAt: now,
        updatedAt: now,
        layoutMode: 'org',
        lineStyle: 'orthogonal',
        rootId,
        nodes: {
          [rootId]: {
            id: rootId,
            parentId: null,
            childrenIds: [client, api, data],
            text: title,
            shape: 'rect',
          },
          [client]: { id: client, parentId: rootId, childrenIds: [c1], text: 'Web Client (PWA)' },
          [c1]: { id: c1, parentId: client, childrenIds: [], text: 'Offline Cache + State' },
          [api]: { id: api, parentId: rootId, childrenIds: [a1], text: 'Edge Gateway' },
          [a1]: { id: a1, parentId: api, childrenIds: [], text: 'Auth & Rate Limiting' },
          [data]: { id: data, parentId: rootId, childrenIds: [d1], text: 'Persistence Layer' },
          [d1]: { id: d1, parentId: data, childrenIds: [], text: 'IndexedDB / Snapshots' },
        },
        crossLinks: [
          {
            id: generateId('link'),
            fromId: c1,
            toId: d1,
            label: 'Local Sync',
          },
        ],
      };
    },
  },
];
