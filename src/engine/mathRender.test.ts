import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSmoothSketchPath,
  parseMathTokens,
  parseTextWithMath,
  stripMathSyntax,
} from './mathRender';

test('parseTextWithMath splits text and inline $...$ formulas safely', () => {
  const segs = parseTextWithMath('Energy $E = mc^2$ and root $\\sqrt{x}$ done');
  assert.equal(segs.length, 5);
  assert.deepEqual(segs[0], { type: 'text', content: 'Energy ' });
  assert.deepEqual(segs[1], { type: 'math', content: 'E = mc^2' });
  assert.deepEqual(segs[2], { type: 'text', content: ' and root ' });
  assert.deepEqual(segs[3], { type: 'math', content: '\\sqrt{x}' });
  assert.deepEqual(segs[4], { type: 'text', content: ' done' });

  // Escaped \$ or unmatched $ remain plain text
  const price = parseTextWithMath('Budget \\$50 or $100 remaining');
  assert.equal(price.length, 1);
  assert.equal(price[0].type, 'text');
  assert.equal(price[0].content, 'Budget $50 or $100 remaining');
});

test('parseMathTokens parses fractions, roots, scripts, and LaTeX symbols', () => {
  const fracTokens = parseMathTokens('\\frac{a}{b}');
  assert.equal(fracTokens.length, 1);
  assert.equal(fracTokens[0].kind, 'frac');
  if (fracTokens[0].kind === 'frac') {
    assert.deepEqual(fracTokens[0].num, [{ kind: 'text', value: 'a' }]);
    assert.deepEqual(fracTokens[0].den, [{ kind: 'text', value: 'b' }]);
  }

  const rootTokens = parseMathTokens('\\sqrt{x_1^2 + \\alpha}');
  assert.equal(rootTokens.length, 1);
  assert.equal(rootTokens[0].kind, 'sqrt');
  if (rootTokens[0].kind === 'sqrt') {
    assert.ok(rootTokens[0].inner.some((t) => t.kind === 'sup'));
    assert.ok(rootTokens[0].inner.some((t) => t.kind === 'symbol' && t.value === 'α'));
  }

  const ops = parseMathTokens('\\pi \\times r^2 \\neq \\infty');
  assert.ok(ops.some((t) => t.kind === 'symbol' && t.value === 'π'));
  assert.ok(ops.some((t) => t.kind === 'symbol' && t.value === '×'));
  assert.ok(ops.some((t) => t.kind === 'symbol' && t.value === '≠'));
  assert.ok(ops.some((t) => t.kind === 'symbol' && t.value === '∞'));
});

test('stripMathSyntax compacts LaTeX math for layout width estimation', () => {
  const clean = stripMathSyntax('Ratio $\\frac{a}{b}$ and $\\sqrt{x}$');
  assert.equal(clean, 'Ratio a/b and √x');
});

test('buildSmoothSketchPath builds quadratic curves cleanly', () => {
  assert.equal(buildSmoothSketchPath([]), '');
  assert.equal(
    buildSmoothSketchPath([{ x: 10, y: 20 }]),
    'M 10 20 L 10.1 20.1'
  );
  const path = buildSmoothSketchPath([
    { x: 0, y: 0 },
    { x: 10, y: 20 },
    { x: 30, y: 40 },
  ]);
  assert.match(path, /^M 0 0 Q 10 20 20 30 L 30 40$/);
});
