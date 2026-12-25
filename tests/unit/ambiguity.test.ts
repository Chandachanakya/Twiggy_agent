import test from 'node:test';
import assert from 'node:assert/strict';
import { detectAmbiguousRequest, hasPriorPreviewInHistory } from '../../server/agent/ambiguity.ts';

test('vague discovery requests trigger one clarifying question', () => {
  const r1 = detectAmbiguousRequest('something nice', [], 0, 'Delhi');
  assert.equal(r1.ambiguous, true);
  assert.ok(r1.question?.includes('?'));
  assert.ok(r1.question?.includes('Delhi'));

  const r2 = detectAmbiguousRequest('surprise me', [], 0, 'Mumbai');
  assert.equal(r2.ambiguous, true);
  assert.ok(r2.question?.includes('?'));
});

test('reference-less quantity change asks clarifying question when no context exists', () => {
  const r1 = detectAmbiguousRequest('make it two', [], 0, 'Pune');
  assert.equal(r1.ambiguous, true);
  assert.ok(r1.question?.includes('Which dish'));

  const r2 = detectAmbiguousRequest('confirm', [], 0, 'Bengaluru');
  assert.equal(r2.ambiguous, true);
  assert.ok(r2.question?.includes('no order preview'));
});

test('multi-turn edits and specific food requests are not flagged ambiguous', () => {
  const history = [
    { role: 'user' as const, content: 'Add one Masala Dosa from R001' },
    { role: 'assistant' as const, content: 'Added 1x Masala Dosa to your cart.' },
  ];
  assert.equal(detectAmbiguousRequest('make it two', history, 1, 'Bengaluru').ambiguous, false);
  assert.equal(detectAmbiguousRequest('make it two', [], 1, 'Bengaluru').ambiguous, false);
  assert.equal(detectAmbiguousRequest('I want prawn curry', [], 0, 'Chennai').ambiguous, false);
  assert.equal(detectAmbiguousRequest('light jain lunch', [], 0, 'Mumbai').ambiguous, false);
  assert.equal(detectAmbiguousRequest('order from R007', [], 0, 'Bengaluru').ambiguous, false);
});

test('hasPriorPreviewInHistory detects confirmation IDs only in assistant messages', () => {
  assert.equal(hasPriorPreviewInHistory([]), false);
  assert.equal(
    hasPriorPreviewInHistory([{ role: 'user', content: 'place cfm_1234567890abcdef' }]),
    false
  );
  assert.equal(
    hasPriorPreviewInHistory([
      { role: 'assistant', content: 'Order preview ready (cfm_1234567890abcdef). Confirm?' },
    ]),
    true
  );
});
