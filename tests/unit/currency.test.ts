import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCartTotals } from '../../server/domain/rules.ts';
import {
  PRICE_UNAVAILABLE_LABEL,
  computeFeeBreakdown,
  formatInr,
  formatPriceBand,
  formatPriceRange,
  parseValidPrice,
} from '../../src/lib/currency.ts';

test('parseValidPrice handles numbers, numeric strings, decimals, and rejects invalid inputs', () => {
  assert.equal(parseValidPrice(343), 343);
  assert.equal(parseValidPrice('343'), 343);
  assert.equal(parseValidPrice('₹1,250.50'), 1250.5);
  assert.equal(parseValidPrice(0), null);
  assert.equal(parseValidPrice(0, { allowZero: true }), 0);
  assert.equal(parseValidPrice(-10), null);
  assert.equal(parseValidPrice(-10, { allowNegative: true }), -10);
  assert.equal(parseValidPrice(null), null);
  assert.equal(parseValidPrice(undefined), null);
  assert.equal(parseValidPrice(''), null);
  assert.equal(parseValidPrice('free'), null);
  assert.equal(parseValidPrice(Number.NaN), null);
  assert.equal(parseValidPrice(Number.POSITIVE_INFINITY), null);
  assert.equal(parseValidPrice(true), null);
});

test('formatInr formats Indian rupee amounts consistently with safe fallback', () => {
  assert.equal(formatInr(343), '₹343');
  assert.equal(formatInr(1500), '₹1,500');
  assert.equal(formatInr('2499.5'), '₹2,499.50');
  assert.equal(formatInr(0), PRICE_UNAVAILABLE_LABEL);
  assert.equal(formatInr(0, { allowZero: true }), '₹0');
  assert.equal(formatInr(-250, { allowNegative: true }), '-₹250');
  assert.equal(formatInr(null), PRICE_UNAVAILABLE_LABEL);
  assert.equal(formatInr(undefined), PRICE_UNAVAILABLE_LABEL);
  assert.equal(formatInr('bad'), PRICE_UNAVAILABLE_LABEL);
  assert.equal(formatInr(Number.NaN, { fallback: 'N/A' }), 'N/A');
});

test('formatPriceRange formats valid ranges and never invents missing prices', () => {
  assert.equal(formatPriceRange(128, 540), '₹128 – ₹540');
  assert.equal(formatPriceRange(540, 128), '₹128 – ₹540');
  assert.equal(formatPriceRange(250, 250), '₹250');
  assert.equal(formatPriceRange(150, null), 'From ₹150');
  assert.equal(formatPriceRange(null, 400), 'Up to ₹400');
  assert.equal(formatPriceRange(null, null), null);
  assert.equal(formatPriceRange(0, 0), null);
});

test('formatPriceBand maps 1-4 clearly and falls back when invalid', () => {
  assert.deepEqual(formatPriceBand(1), { symbols: '₹', label: 'Budget', valid: true });
  assert.deepEqual(formatPriceBand(2), { symbols: '₹₹', label: 'Moderate', valid: true });
  assert.deepEqual(formatPriceBand(3), { symbols: '₹₹₹', label: 'Upscale', valid: true });
  assert.deepEqual(formatPriceBand(4), { symbols: '₹₹₹₹', label: 'Fine dining', valid: true });
  assert.deepEqual(formatPriceBand(null), { symbols: '—', label: PRICE_UNAVAILABLE_LABEL, valid: false });
  assert.deepEqual(formatPriceBand(0), { symbols: '—', label: PRICE_UNAVAILABLE_LABEL, valid: false });
  assert.deepEqual(formatPriceBand(99), { symbols: '—', label: PRICE_UNAVAILABLE_LABEL, valid: false });
});

test('computeFeeBreakdown matches server computeCartTotals exactly', () => {
  // Below ₹499 threshold -> ₹29 delivery + ₹5 platform + 5% GST
  const small = computeCartTotals([{ unitPrice: 200, quantity: 2 }]);
  const smallBreakdown = computeFeeBreakdown(small.subtotal, small.fees);
  assert.equal(smallBreakdown.exactMatch, true);
  assert.equal(smallBreakdown.deliveryFee, 29);
  assert.equal(smallBreakdown.platformFee, 5);
  assert.equal(smallBreakdown.taxes, 20);

  // At or above ₹499 threshold -> free delivery + ₹5 platform + 5% GST
  const large = computeCartTotals([{ unitPrice: 300, quantity: 2 }]);
  const largeBreakdown = computeFeeBreakdown(large.subtotal, large.fees);
  assert.equal(largeBreakdown.exactMatch, true);
  assert.equal(largeBreakdown.deliveryFee, 0);
  assert.equal(largeBreakdown.platformFee, 5);
  assert.equal(largeBreakdown.taxes, 30);

  // Mismatched server fee sets exactMatch=false so UI never contradicts server
  const mismatched = computeFeeBreakdown(400, 999);
  assert.equal(mismatched.exactMatch, false);
});
