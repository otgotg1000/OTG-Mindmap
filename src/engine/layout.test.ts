import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMindMapLayout } from './layout';
import { createSampleWelcomeMap } from './sampleMap';
import { addChildNode } from './treeOps';
import { LayoutMode, PositionedNode } from '../types/mindmap';

function rectsOverlap(a: PositionedNode, b: PositionedNode): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

for (const mode of ['mindmap', 'logic-right', 'logic-left', 'org', 'fishbone'] as LayoutMode[]) {
  test(`layout mode ${mode} produces zero overlapping nodes even with multi-line children`, () => {
    let doc = { ...createSampleWelcomeMap(), layoutMode: mode };
    // Expand folded node and add dense multi-line nodes
    doc.nodes = {
      ...doc.nodes,
      n_vis_fold: { ...doc.nodes['n_vis_fold'], collapsed: false },
    };
    const r1 = addChildNode(doc, 'n_kb_tab', 'Multi-line wrapped child\nLine two\nLine three');
    doc = r1.doc;
    const r2 = addChildNode(doc, 'n_kb_tab', 'Another deep child\nSecond line');
    doc = r2.doc;

    const layout = computeMindMapLayout(doc);
    const list = Object.values(layout.positionedNodes);
    assert.ok(list.length > 10);

    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        assert.equal(
          rectsOverlap(list[i], list[j]),
          false,
          `Overlap detected in ${mode} between "${list[i].node.text}" and "${list[j].node.text}"`
        );
      }
    }
  });
}

test('layout computes boundary boxes enclosing visible subtree and hides collapsed children', () => {
  const doc = createSampleWelcomeMap();
  const layout = computeMindMapLayout(doc);

  // Collapsed children should not appear in positionedNodes
  assert.equal(layout.positionedNodes['n_vis_fold_a'], undefined);
  assert.equal(layout.positionedNodes['n_vis_fold']?.hiddenDescendantCount, 2);

  // Boundary for n_kb should enclose n_kb and its visible children
  const kbBoundary = layout.boundaries.find((b) => b.nodeId === 'n_kb');
  assert.ok(kbBoundary);
  const kbPos = layout.positionedNodes['n_kb'];
  const tabPos = layout.positionedNodes['n_kb_tab'];
  assert.ok(kbBoundary.x < kbPos.x);
  assert.ok(kbBoundary.x + kbBoundary.width > tabPos.x + tabPos.width);
});

test('layout density scales horizontal and vertical canvas bounds consistently', () => {
  const doc = createSampleWelcomeMap();
  const compact = computeMindMapLayout(doc, undefined, 'compact');
  const normal = computeMindMapLayout(doc, undefined, 'normal');
  const spacious = computeMindMapLayout(doc, undefined, 'spacious');

  assert.ok(compact.bounds.width < normal.bounds.width);
  assert.ok(normal.bounds.width < spacious.bounds.width);
  assert.ok(compact.bounds.height < normal.bounds.height);
  assert.ok(normal.bounds.height < spacious.bounds.height);
});

test('nodes with embedded image reserve vertical space without overlapping neighbors', () => {
  let doc = createSampleWelcomeMap();
  const secondId = doc.nodes['n_kb'].childrenIds[1];
  assert.ok(secondId);
  doc.nodes = {
    ...doc.nodes,
    n_kb_tab: {
      ...doc.nodes['n_kb_tab'],
      image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    },
  };
  const layout = computeMindMapLayout(doc);
  const imgNode = layout.positionedNodes['n_kb_tab'];
  const plainNode = layout.positionedNodes[secondId];
  assert.ok(imgNode.height > plainNode.height + 80);
  assert.equal(rectsOverlap(imgNode, plainNode), false);
});

test('layout positions summaryBrackets outside wrapped siblings and expands bounds', () => {
  const base = createSampleWelcomeMap();
  const withBracket = {
    ...base,
    summaryBrackets: [
      {
        id: 'sum_1',
        parentId: 'n_kb',
        startIndex: 0,
        endIndex: base.nodes['n_kb'].childrenIds.length - 1,
        label: 'Keyboard Summary',
      },
    ],
  };
  const layout = computeMindMapLayout(withBracket);
  const brackets = layout.summaryBrackets || [];
  assert.equal(brackets.length, 1);
  const b = brackets[0];
  assert.equal(b.label, 'Keyboard Summary');
  assert.ok(b.bottomY > b.topY);
  assert.ok(layout.bounds.minX <= b.anchorX);
  assert.ok(layout.bounds.maxX >= b.anchorX);
});

test('manual dx/dy node offsets shift positionedNodes, recompute branches, and expand bounds', () => {
  for (const mode of ['mindmap', 'org', 'fishbone'] as LayoutMode[]) {
    const baseDoc = { ...createSampleWelcomeMap(), layoutMode: mode };
    const baseLayout = computeMindMapLayout(baseDoc);
    const baseTarget = baseLayout.positionedNodes['n_kb'];
    const baseBranch = baseLayout.branches.find((b) => b.toId === 'n_kb');
    assert.ok(baseTarget && baseBranch);

    const pinnedDoc = {
      ...baseDoc,
      nodes: {
        ...baseDoc.nodes,
        n_kb: {
          ...baseDoc.nodes['n_kb'],
          dx: 120,
          dy: -65,
        },
      },
    };
    const pinnedLayout = computeMindMapLayout(pinnedDoc);
    const pinnedTarget = pinnedLayout.positionedNodes['n_kb'];
    const pinnedBranch = pinnedLayout.branches.find((b) => b.toId === 'n_kb');
    assert.ok(pinnedTarget && pinnedBranch);

    assert.equal(Math.round(pinnedTarget.x - baseTarget.x), 120);
    assert.equal(Math.round(pinnedTarget.y - baseTarget.y), -65);
    assert.notEqual(pinnedBranch.pathD, baseBranch.pathD);
  }
});
