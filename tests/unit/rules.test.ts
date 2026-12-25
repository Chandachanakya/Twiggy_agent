import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCancelOrder,
  checkDishCompliance,
  computeCartHash,
  computeCartTotals,
  computeEtaMinutes,
  generateBearerToken,
  hashBearerToken,
  isHighValueOrder,
  normalizeAllergen,
  normalizeDiet,
} from '../../server/domain/rules.ts';

test('allergen aliases normalize plural and variant terms', () => {
  assert.equal(normalizeAllergen('peanuts'), 'peanut');
  assert.equal(normalizeAllergen('Tree Nuts'), 'tree_nut');
  assert.equal(normalizeAllergen('eggs'), 'egg');
  assert.equal(normalizeAllergen('prawns'), 'shellfish');
  assert.equal(normalizeAllergen('milk'), 'dairy');
});

test('diet aliases normalize cleanly', () => {
  assert.equal(normalizeDiet('vegetarian'), 'veg');
  assert.equal(normalizeDiet('jain'), 'jain');
  assert.equal(normalizeDiet('eggetarian'), 'eggetarian');
  assert.equal(normalizeDiet('egg'), 'eggetarian');
  assert.equal(normalizeDiet('non-veg'), 'nonveg');
});

test('checkDishCompliance enforces veg, jain, eggetarian, and allergens', () => {
  const jainSafe = {
    id: 'D1',
    name: 'Jain Paneer Tikka',
    vegType: 'veg',
    jainFriendly: true,
    allergens: ['dairy'],
    price: 250,
  };
  const vegNotJain = {
    id: 'D2',
    name: 'Masala Dosa',
    vegType: 'veg',
    jainFriendly: false,
    allergens: ['peanut'],
    price: 180,
  };
  const eggDish = {
    id: 'D3',
    name: 'Egg Curry',
    vegType: 'egg',
    jainFriendly: false,
    allergens: ['egg'],
    price: 220,
  };

  assert.equal(
    checkDishCompliance(jainSafe, { diet: 'jain', allergens: [], city: 'Mumbai', budget: 500 }).compliant,
    true
  );
  assert.equal(
    checkDishCompliance(vegNotJain, { diet: 'jain', allergens: [], city: 'Mumbai', budget: 500 }).compliant,
    false
  );
  assert.equal(
    checkDishCompliance(vegNotJain, { diet: 'veg', allergens: ['peanuts'], city: 'Bengaluru', budget: 500 }).compliant,
    false
  );
  assert.equal(
    checkDishCompliance(eggDish, { diet: 'veg', allergens: [], city: 'Pune', budget: 500 }).compliant,
    false
  );
  assert.equal(
    checkDishCompliance(eggDish, { diet: 'eggetarian', allergens: [], city: 'Pune', budget: 500 }).compliant,
    true
  );
});

test('computeCartTotals waives delivery fee at or above 499 INR', () => {
  const small = computeCartTotals([{ unitPrice: 200, quantity: 1 }]);
  assert.equal(small.subtotal, 200);
  assert.equal(small.fees, 29 + 5 + 10);
  assert.equal(small.total, 244);

  const free = computeCartTotals([{ unitPrice: 500, quantity: 1 }]);
  assert.equal(free.subtotal, 500);
  assert.equal(free.fees, 0 + 5 + 25);
  assert.equal(free.total, 530);

  const empty = computeCartTotals([]);
  assert.deepEqual(empty, { subtotal: 0, fees: 0, total: 0 });
});

test('computeCartHash is order-independent and sensitive to quantity and price changes', () => {
  const h1 = computeCartHash('R001', [
    { dishId: 'D0002', quantity: 1, unitPrice: 200 },
    { dishId: 'D0001', quantity: 2, unitPrice: 100 },
  ]);
  const h2 = computeCartHash('R001', [
    { dishId: 'D0001', quantity: 2, unitPrice: 100 },
    { dishId: 'D0002', quantity: 1, unitPrice: 200 },
  ]);
  const h3 = computeCartHash('R001', [
    { dishId: 'D0001', quantity: 3, unitPrice: 100 },
    { dishId: 'D0002', quantity: 1, unitPrice: 200 },
  ]);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('ETA increases with distance and includes prep minutes', () => {
  const near = computeEtaMinutes(15, 17.385, 78.4867, 17.39, 78.49);
  const far = computeEtaMinutes(15, 17.385, 78.4867, 17.48, 78.58);
  assert.ok(near.etaMinutes >= 23);
  assert.ok(far.etaMinutes > near.etaMinutes);
  assert.ok(far.distanceKm > near.distanceKm);
});

test('high-value double confirm triggers strictly above 2000 INR', () => {
  assert.equal(isHighValueOrder(2000), false);
  assert.equal(isHighValueOrder(2001), true);
});

test('bearer token generation and hashing never match plaintext', () => {
  const tok1 = generateBearerToken();
  const tok2 = generateBearerToken();
  assert.ok(tok1.startsWith('tg_'));
  assert.notEqual(tok1, tok2);
  const h1 = hashBearerToken(tok1);
  assert.equal(h1.length, 64);
  assert.notEqual(h1, tok1);
  assert.equal(hashBearerToken(tok1), h1);
});

test('canCancelOrder allows only confirmed and preparing', () => {
  assert.equal(canCancelOrder('confirmed'), true);
  assert.equal(canCancelOrder('preparing'), true);
  assert.equal(canCancelOrder('out_for_delivery'), false);
  assert.equal(canCancelOrder('delivered'), false);
  assert.equal(canCancelOrder('cancelled'), false);
});
