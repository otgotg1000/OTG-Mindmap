import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addChildNode,
  addCrossLink,
  addInboxItem,
  addNodeTag,
  addSiblingNode,
  addStickyNote,
  applyStyleToBranch,
  applyStyleToSiblings,
  autoBalanceSides,
  buildPresentationSequence,
  cloneSubtreeSnapshot,
  collapseToDepth,
  collectAllTags,
  collectKanbanTasks,
  computeFilterMatchIds,
  computeMapInsights,
  computeNotesStats,
  computeSubtreeProgress,
  countDescendants,
  cycleNodeProgress,
  deleteInboxItem,
  deleteNodes,
  deleteStickyNote,
  duplicateSubtree,
  exportSubtreeAsIndentedText,
  exportTasksToCsv,
  exportToMarkdown,
  exportToOpml,
  findAndReplaceInMap,
  importFromMarkdown,
  importFromOpml,
  insertBulletListAsChildren,
  instantiateCustomTemplate,
  isDescendant,
  mergeMapAsSubtree,
  moveKanbanTaskToColumn,
  pasteSubtree,
  previewFindAndReplace,
  promoteInboxItemToNode,
  removeNodeTag,
  reorderSibling,
  reparentNode,
  sanitizeTemplateDoc,
  searchNodes,
  toggleCollapse,
  toggleMarkdownCheckboxAtLine,
  updateNode,
  updateStickyNote,
  validateAndNormalizeDocument,
  validateWorkspaceBackup,
} from './treeOps';
import { getThemePreset, THEME_PRESETS } from './colors';
import { createSampleWelcomeMap } from './sampleMap';
import { MINDMAP_TEMPLATES } from './templates';

test('addChildNode and addSiblingNode maintain tree invariants', () => {
  const initial = createSampleWelcomeMap();
  const { doc: doc1, newNodeId: childId } = addChildNode(initial, 'n_root', 'Alpha');
  assert.ok(doc1.nodes[childId]);
  assert.equal(doc1.nodes[childId].parentId, 'n_root');
  assert.ok(doc1.nodes['n_root'].childrenIds.includes(childId));

  const { doc: doc2, newNodeId: sibId } = addSiblingNode(doc1, childId, 'Beta');
  assert.ok(doc2.nodes[sibId]);
  assert.equal(doc2.nodes[sibId].parentId, 'n_root');
  const rootChildren = doc2.nodes['n_root'].childrenIds;
  assert.equal(rootChildren.indexOf(sibId), rootChildren.indexOf(childId) + 1);
});

test('reparentNode blocks circular drops onto descendants', () => {
  const initial = createSampleWelcomeMap();
  assert.equal(isDescendant(initial.nodes, 'n_kb', 'n_kb_tab'), true);
  const attempted = reparentNode(initial, 'n_kb', 'n_kb_tab');
  assert.equal(attempted.nodes['n_kb'].parentId, 'n_root');

  const moved = reparentNode(initial, 'n_kb_tab', 'n_export');
  assert.equal(moved.nodes['n_kb_tab'].parentId, 'n_export');
  assert.equal(moved.nodes['n_kb'].childrenIds.includes('n_kb_tab'), false);
  assert.equal(moved.nodes['n_export'].childrenIds.includes('n_kb_tab'), true);
});

test('reorderSibling swaps sibling order cleanly', () => {
  const initial = createSampleWelcomeMap();
  const before = [...initial.nodes['n_kb'].childrenIds];
  const reordered = reorderSibling(initial, before[1], 'up');
  const after = reordered.nodes['n_kb'].childrenIds;
  assert.equal(after[0], before[1]);
  assert.equal(after[1], before[0]);
});

test('duplicateSubtree clones node and descendants', () => {
  const initial = createSampleWelcomeMap();
  const { doc, newNodeId } = duplicateSubtree(initial, 'n_kb');
  assert.notEqual(newNodeId, 'n_kb');
  assert.equal(doc.nodes[newNodeId].childrenIds.length, initial.nodes['n_kb'].childrenIds.length);
  assert.equal(countDescendants(doc.nodes, newNodeId), countDescendants(initial.nodes, 'n_kb'));
});

test('deleteNodes removes subtree and cleans connected crossLinks without removing root', () => {
  const initial = createSampleWelcomeMap();
  const { doc } = deleteNodes(initial, ['n_kb_search']);
  assert.equal(doc.nodes['n_kb_search'], undefined);
  assert.equal(
    doc.crossLinks.some((cl) => cl.fromId === 'n_kb_search' || cl.toId === 'n_kb_search'),
    false
  );

  const rootAttempt = deleteNodes(doc, ['n_root']);
  assert.ok(rootAttempt.doc.nodes['n_root']);
});

test('toggleCollapse hides descendants count accurately', () => {
  const initial = createSampleWelcomeMap();
  assert.equal(countDescendants(initial.nodes, 'n_vis_fold'), 2);
  const expanded = toggleCollapse(initial, 'n_vis_fold');
  assert.equal(expanded.nodes['n_vis_fold'].collapsed, false);
});

test('markdown export and import roundtrip preserves hierarchy and tags', () => {
  let initial = createSampleWelcomeMap();
  initial = addNodeTag(initial, 'n_kb', '#Sprint 1');
  const md = exportToMarkdown(initial);
  assert.match(md, /^# OTG Mindmap/m);
  assert.match(md, /^## Keyboard Workflow/m);
  assert.match(md, /> Tags: sprint-1/m);

  const imported = importFromMarkdown(md, 'Fallback');
  assert.equal(imported.nodes[imported.rootId].text, 'OTG Mindmap');
  assert.equal(imported.nodes[imported.rootId].childrenIds.length, 4);
  const kbImported = Object.values(imported.nodes).find((n) => n.text === 'Keyboard Workflow');
  assert.deepEqual(kbImported?.tags, ['sprint-1']);
});

test('validateAndNormalizeDocument and searchNodes work reliably including #tags', () => {
  let initial = createSampleWelcomeMap();
  initial = addNodeTag(initial, 'n_exp_idb', 'offline');
  const json = JSON.parse(JSON.stringify(initial));
  const normalized = validateAndNormalizeDocument(json);
  assert.equal(normalized.id, initial.id);

  const { doc } = addCrossLink(normalized, 'n_root', 'n_exp_fmt', 'Related');
  assert.equal(doc.crossLinks.length, initial.crossLinks.length + 1);

  const matches = searchNodes(doc, 'IndexedDB');
  assert.ok(matches.length >= 1);
  assert.equal(matches[0].nodeId, 'n_exp_idb');

  const tagMatches = searchNodes(doc, '#offline');
  assert.ok(tagMatches.some((m) => m.nodeId === 'n_exp_idb'));
});

test('cloneSubtreeSnapshot and pasteSubtree copy a branch cleanly', () => {
  const initial = createSampleWelcomeMap();
  const snap = cloneSubtreeSnapshot(initial.nodes, 'n_kb');
  assert.ok(snap);
  const { doc, newNodeId } = pasteSubtree(initial, 'n_export', snap);
  assert.notEqual(newNodeId, 'n_kb');
  assert.equal(doc.nodes[newNodeId].parentId, 'n_export');
  assert.equal(countDescendants(doc.nodes, newNodeId), countDescendants(initial.nodes, 'n_kb'));
});

test('computeSubtreeProgress rolls up child task completion', () => {
  const initial = createSampleWelcomeMap();
  const rollup = computeSubtreeProgress(initial.nodes, 'n_kb');
  assert.ok(rollup);
  assert.equal(rollup.totalTasks, 2);
  assert.equal(rollup.completedTasks, 1);
  assert.equal(rollup.percent, 88);
});

test('buildPresentationSequence visits all nodes depth-first starting at root', () => {
  const initial = createSampleWelcomeMap();
  const seq = buildPresentationSequence(initial);
  assert.equal(seq[0], initial.rootId);
  assert.equal(seq.length, Object.keys(initial.nodes).length);
});

test('templates and validateWorkspaceBackup produce valid mind maps', () => {
  const docs = MINDMAP_TEMPLATES.map((t) => t.create());
  assert.ok(docs.length >= 4);
  for (const d of docs) {
    assert.ok(d.nodes[d.rootId]);
  }
  const restored = validateWorkspaceBackup({
    version: 1,
    exportedAt: Date.now(),
    maps: docs,
  });
  assert.equal(restored.length, docs.length);
});

test('node tagging, collapseToDepth, and computeFilterMatchIds work accurately', () => {
  let doc = createSampleWelcomeMap();
  doc = addNodeTag(doc, 'n_kb_tab', 'Urgent');
  doc = addNodeTag(doc, 'n_kb_tab', '#MVP');
  assert.deepEqual(doc.nodes['n_kb_tab'].tags, ['urgent', 'mvp']);
  assert.deepEqual(collectAllTags(doc), ['mvp', 'urgent']);

  const filtered = computeFilterMatchIds(doc, { tag: 'mvp' });
  assert.ok(filtered);
  assert.equal(filtered.matchCount, 1);
  assert.equal(filtered.activeIds.has('n_kb_tab'), true);
  assert.equal(filtered.activeIds.has('n_kb'), true);
  assert.equal(filtered.activeIds.has('n_root'), true);
  assert.equal(filtered.activeIds.has('n_export'), false);

  doc = removeNodeTag(doc, 'n_kb_tab', 'mvp');
  assert.deepEqual(doc.nodes['n_kb_tab'].tags, ['urgent']);

  const level1 = collapseToDepth(doc, 1);
  assert.equal(level1.nodes['n_kb'].collapsed, true);
  assert.equal(Boolean(level1.nodes['n_root'].collapsed), false);

  const expanded = collapseToDepth(level1, Infinity);
  assert.equal(expanded.nodes['n_kb'].collapsed, false);
  assert.equal(expanded.nodes['n_vis_fold'].collapsed, false);
});

test('smart clipboard exportSubtreeAsIndentedText and insertBulletListAsChildren roundtrip', () => {
  const initial = createSampleWelcomeMap();
  const bulletText = exportSubtreeAsIndentedText(initial, 'n_kb');
  assert.match(bulletText, /^- Keyboard Workflow/m);
  assert.match(bulletText, /^ {2}- `Tab` Child/m);

  const { doc, insertedIds } = insertBulletListAsChildren(
    initial,
    'n_export',
    '- Phase 1\n  - Spec\n  - Prototype\n- Phase 2'
  );
  assert.equal(insertedIds.length, 2);
  const phase1 = doc.nodes[insertedIds[0]];
  assert.equal(phase1.text, 'Phase 1');
  assert.equal(phase1.childrenIds.length, 2);
  assert.equal(doc.nodes[phase1.childrenIds[0]].text, 'Spec');
});

test('previewFindAndReplace and findAndReplaceInMap replace case-sensitively or across notes', () => {
  const initial = createSampleWelcomeMap();
  const preview = previewFindAndReplace(initial, 'IndexedDB', 'LocalVault', {
    matchCase: true,
    includeNotes: true,
  });
  assert.ok(preview.length >= 1);

  const { doc, replacedCount, affectedNodeCount } = findAndReplaceInMap(
    initial,
    'IndexedDB',
    'LocalVault',
    { matchCase: true, includeNotes: true }
  );
  assert.ok(replacedCount >= 1);
  assert.ok(affectedNodeCount >= 1);
  assert.match(doc.nodes['n_exp_idb'].text, /LocalVault/);
});

test('theme presets include Cotton Candy and Cyberpunk Volt with distinct colors', () => {
  assert.equal(THEME_PRESETS.length, 6);
  const candy = getThemePreset('cotton-candy');
  const volt = getThemePreset('cyberpunk-volt');
  assert.equal(candy.label, 'Cotton Candy');
  assert.equal(candy.isDark, false);
  assert.equal(volt.label, 'Cyberpunk Volt');
  assert.equal(volt.isDark, true);
});

test('toggleMarkdownCheckboxAtLine and computeNotesStats handle checklist items accurately', () => {
  const sample = '# Plan\n- [ ] Write specs\n- [x] Setup store\nSome extra notes';
  const stats = computeNotesStats(sample);
  assert.equal(stats.totalCheckboxes, 2);
  assert.equal(stats.checkedCount, 1);
  assert.ok(stats.words >= 8);

  const toggled = toggleMarkdownCheckboxAtLine(sample, 1);
  assert.match(toggled, /^- \[x\] Write specs/m);
  const stats2 = computeNotesStats(toggled);
  assert.equal(stats2.checkedCount, 2);
});

test('applyStyleToSiblings and applyStyleToBranch copy shape and color cleanly', () => {
  let doc = createSampleWelcomeMap();
  const siblingIds = doc.nodes['n_kb'].childrenIds;
  const firstId = siblingIds[0];
  const secondId = siblingIds[1];
  assert.ok(firstId && secondId);

  doc = updateNode(doc, firstId, { shape: 'pill', color: '#EC4899' });
  const sibStyled = applyStyleToSiblings(doc, firstId);
  assert.equal(sibStyled.nodes[secondId].shape, 'pill');
  assert.equal(sibStyled.nodes[secondId].color, '#EC4899');

  let doc2 = updateNode(doc, 'n_kb', { shape: 'diamond', color: '#22D3EE' });
  doc2 = applyStyleToBranch(doc2, 'n_kb');
  assert.equal(doc2.nodes[firstId].shape, 'diamond');
  assert.equal(doc2.nodes[firstId].color, '#22D3EE');
});

test('collectKanbanTasks and moveKanbanTaskToColumn sync node progress states', () => {
  let doc = createSampleWelcomeMap();
  const tasks = collectKanbanTasks(doc);
  assert.ok(tasks.length >= 2);
  const doneTask = tasks.find((t) => t.column === 'done');
  assert.ok(doneTask);

  doc = moveKanbanTaskToColumn(doc, doneTask!.node.id, 'in-progress');
  assert.equal(doc.nodes[doneTask!.node.id].progress, '50');
  doc = moveKanbanTaskToColumn(doc, doneTask!.node.id, 'todo');
  assert.equal(doc.nodes[doneTask!.node.id].progress, 'todo');
});

test('sanitizeTemplateDoc and instantiateCustomTemplate clone cleanly with new ids', () => {
  const doc = createSampleWelcomeMap();
  const tpl = sanitizeTemplateDoc(doc, 'My Blueprint');
  assert.equal(tpl.name, 'My Blueprint');
  const instance = instantiateCustomTemplate(tpl, 'Q4 Initiative');
  assert.notEqual(instance.id, doc.id);
  assert.equal(instance.title, 'Q4 Initiative');
  assert.equal(instance.nodes[instance.rootId].text, 'Q4 Initiative');
});

test('cycleNodeProgress and autoBalanceSides update canvas workflow cleanly', () => {
  let doc = createSampleWelcomeMap();
  doc = updateNode(doc, 'n_kb_tab', { progress: 'todo' });
  doc = cycleNodeProgress(doc, 'n_kb_tab');
  assert.equal(doc.nodes['n_kb_tab'].progress, '50');
  doc = cycleNodeProgress(doc, 'n_kb_tab');
  assert.equal(doc.nodes['n_kb_tab'].progress, 'done');
  doc = cycleNodeProgress(doc, 'n_kb_tab');
  assert.equal(doc.nodes['n_kb_tab'].progress, 'todo');

  // Force all root children onto right side, then auto-balance
  for (const cid of doc.nodes[doc.rootId].childrenIds) {
    doc = updateNode(doc, cid, { side: 'right' });
  }
  doc = autoBalanceSides(doc);
  const sides = doc.nodes[doc.rootId].childrenIds.map(
    (cid) => doc.nodes[cid].side
  );
  assert.ok(sides.includes('right'));
  assert.ok(sides.includes('left'));
});

test('mergeMapAsSubtree imports full source map branch without id collision', () => {
  const mainDoc = createSampleWelcomeMap();
  const secondary = createSampleWelcomeMap();
  const { doc, newNodeId } = mergeMapAsSubtree(mainDoc, 'n_export', secondary);
  assert.notEqual(newNodeId, secondary.rootId);
  assert.equal(doc.nodes[newNodeId].parentId, 'n_export');
  assert.equal(
    countDescendants(doc.nodes, newNodeId),
    countDescendants(secondary.nodes, secondary.rootId)
  );
});

test('sticky notes and brainstorm inbox CRUD + promoteInboxItemToNode work accurately', () => {
  let doc = createSampleWelcomeMap();
  const { doc: d1, stickyId } = addStickyNote(doc, 120, -80, 'Draft idea');
  doc = updateStickyNote(d1, stickyId, { text: 'Updated note', x: 200 });
  assert.equal(doc.stickyNotes?.length, 1);
  assert.equal(doc.stickyNotes?.[0].text, 'Updated note');
  assert.equal(doc.stickyNotes?.[0].x, 200);
  doc = deleteStickyNote(doc, stickyId);
  assert.equal(doc.stickyNotes, undefined);

  const { doc: d2, itemId } = addInboxItem(doc, 'Quick idea from meeting');
  assert.ok(itemId);
  assert.equal(d2.inboxItems?.length, 1);

  const { doc: d3, newNodeId } = promoteInboxItemToNode(d2, itemId!, 'n_kb');
  assert.ok(newNodeId);
  assert.equal(d3.nodes[newNodeId!].text, 'Quick idea from meeting');
  assert.equal(d3.inboxItems, undefined);

  const { doc: d4, itemId: secondId } = addInboxItem(d3, 'Discard me');
  const d5 = deleteInboxItem(d4, secondId!);
  assert.equal(d5.inboxItems, undefined);
});

test('computeMapInsights computes accurate structural and task breakdowns', () => {
  let doc = createSampleWelcomeMap();
  doc = addStickyNote(doc, 0, 0, 'Sticky').doc;
  doc = addInboxItem(doc, 'Captured').doc;
  const insights = computeMapInsights(doc);
  assert.equal(insights.totalNodes, Object.keys(doc.nodes).length);
  assert.ok(insights.maxDepth >= 2);
  assert.equal(insights.branches.length, doc.nodes[doc.rootId].childrenIds.length);
  assert.equal(insights.stickyCount, 1);
  assert.equal(insights.inboxCount, 1);
  assert.ok(
    insights.progressCounts.done +
      insights.progressCounts.inProgress +
      insights.progressCounts.todo +
      insights.progressCounts.untracked ===
      insights.totalNodes
  );
});

test('OPML export and import roundtrip plus CSV task export escaping', () => {
  let doc = createSampleWelcomeMap();
  doc = updateNode(doc, 'n_kb_tab', {
    text: 'Ship "MVP" & QA',
    notes: 'Line 1\nLine 2',
    priority: 1,
    progress: '50',
  });

  const opml = exportToOpml(doc);
  assert.match(opml, /<opml version="2\.0">/);
  assert.match(opml, /Ship &quot;MVP&quot; &amp; QA/);

  const restored = importFromOpml(opml, 'Fallback');
  assert.equal(restored.title, doc.title);
  const tabNode = Object.values(restored.nodes).find(
    (n) => n.text === 'Ship "MVP" & QA'
  );
  assert.ok(tabNode);
  assert.match(tabNode!.notes || '', /Line 1/);

  const csv = exportTasksToCsv(doc);
  assert.match(csv, /^Task,Branch Path,Status,Progress,Priority,Tags,Notes/m);
  assert.match(csv, /"Ship ""MVP"" & QA"/);
  assert.match(csv, /,In Progress,50%,P1,/);
});



