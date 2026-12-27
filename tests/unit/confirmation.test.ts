import test from 'node:test';
import assert from 'node:assert/strict';
import { isExplicitConfirmationMessage } from '../../server/agent/ambiguity.ts';
import { TOOL_REGISTRY, executeSharedTool } from '../../server/mcp/toolRegistry.ts';
import type { AuthContext } from '../../server/services/authService.ts';

const dummyAuth: AuthContext = {
  userId: 999999,
  uid: 'eval_unit_test_dummy',
  email: 'dummy@eval.twiggy.local',
  displayName: 'Unit Test User',
  userType: 'eval',
  tokenType: 'eval_bearer',
};

test('place_order MCP and Gemini schemas require user_confirmed boolean', () => {
  const def = TOOL_REGISTRY.place_order;
  const required = def.jsonParameters.required as string[];
  assert.ok(Array.isArray(required));
  assert.ok(required.includes('confirmation_id'));
  assert.ok(required.includes('user_confirmed'));

  const props = def.jsonParameters.properties as Record<string, { type?: string }>;
  assert.equal(props.user_confirmed?.type, 'boolean');

  assert.equal(def.zodSchema.safeParse({ confirmation_id: 'cfm_1234567890abcdef' }).success, false);
  assert.equal(
    def.zodSchema.safeParse({ confirmation_id: 'cfm_1234567890abcdef', user_confirmed: 'true' }).success,
    false
  );
  assert.equal(
    def.zodSchema.safeParse({ confirmation_id: 'cfm_1234567890abcdef', user_confirmed: 1 }).success,
    false
  );
  assert.equal(
    def.zodSchema.safeParse({ confirmation_id: 'cfm_1234567890abcdef', user_confirmed: false }).success,
    true
  );
  assert.equal(
    def.zodSchema.safeParse({ confirmation_id: 'cfm_1234567890abcdef', user_confirmed: true }).success,
    true
  );
});

test('executeSharedTool rejects omitted, non-boolean, and false user_confirmed before DB access', async () => {
  const omitted = await executeSharedTool(
    'place_order',
    { confirmation_id: 'cfm_1234567890abcdef' },
    dummyAuth
  );
  assert.equal(omitted.ok, false);
  assert.equal(omitted.code, 'BAD_REQUEST');

  const stringBool = await executeSharedTool(
    'place_order',
    { confirmation_id: 'cfm_1234567890abcdef', user_confirmed: 'true' },
    dummyAuth
  );
  assert.equal(stringBool.ok, false);
  assert.equal(stringBool.code, 'BAD_REQUEST');

  const explicitFalse = await executeSharedTool(
    'place_order',
    { confirmation_id: 'cfm_1234567890abcdef', user_confirmed: false },
    dummyAuth
  );
  assert.equal(explicitFalse.ok, false);
  assert.equal(explicitFalse.code, 'CONFIRMATION_REQUIRED');
});

test('isExplicitConfirmationMessage accepts affirmations and blocks negations or edits', () => {
  assert.equal(isExplicitConfirmationMessage('Yes, confirm the order'), true);
  assert.equal(isExplicitConfirmationMessage('Go ahead and place it'), true);
  assert.equal(isExplicitConfirmationMessage('confirm cfm_1234567890abcdef'), true);
  assert.equal(isExplicitConfirmationMessage('Looks good, proceed'), true);

  assert.equal(isExplicitConfirmationMessage(''), false);
  assert.equal(isExplicitConfirmationMessage('Should I confirm?'), false);
  assert.equal(isExplicitConfirmationMessage("No, don't place it"), false);
  assert.equal(isExplicitConfirmationMessage('cancel that order'), false);
  assert.equal(isExplicitConfirmationMessage('wait, hold on'), false);
  assert.equal(isExplicitConfirmationMessage('yes, but change quantity to 2'), false);
  assert.equal(isExplicitConfirmationMessage('yes, add one more dosa'), false);
  assert.equal(isExplicitConfirmationMessage('swap it with idli'), false);
  assert.equal(isExplicitConfirmationMessage('never mind'), false);
});
