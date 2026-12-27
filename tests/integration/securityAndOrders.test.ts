import 'dotenv/config';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { eq, inArray } from 'drizzle-orm';
import { db, pool } from '../../src/db/index.ts';
import { apiTokens, confirmations, dishes, orders, users } from '../../src/db/schema.ts';
import { hashBearerToken } from '../../server/domain/rules.ts';
import { createEvalUserAndToken, verifyBearerToken, type AuthContext } from '../../server/services/authService.ts';
import {
  addToCart,
  cancelOrder,
  getMenu,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  updateCartItemQuantity,
  viewCart,
} from '../../server/services/commerceService.ts';
import { AppError } from '../../server/domain/errors.ts';

const createdUserIds: number[] = [];

async function makeEvalUser(config: {
  diet?: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
  allergens?: string[];
  city?: string;
  budget?: number;
} = {}): Promise<{ token: string; auth: AuthContext }> {
  const { token } = await createEvalUserAndToken({
    diet: config.diet ?? 'veg',
    allergens: config.allergens ?? [],
    city: config.city ?? 'Bengaluru',
    budget: config.budget ?? 5000,
  });
  const auth = await verifyBearerToken(token);
  createdUserIds.push(auth.userId);
  return { token, auth };
}

async function findSafeDish(auth: AuthContext, minPrice = 0): Promise<{ restaurantId: string; dishId: string; price: number }> {
  const res = await searchRestaurants(auth, { open_only: true, limit: 20 });
  for (const rest of res.restaurants) {
    const menu = await getMenu(auth, { restaurant_id: rest.id });
    const dish = menu.dishes.find((d) => d.eligible && d.price >= minPrice);
    if (dish) {
      return { restaurantId: rest.id, dishId: dish.id, price: dish.price };
    }
  }
  throw new Error('Could not find a compliant open restaurant dish for integration test.');
}

async function assertAppError(fn: () => Promise<unknown>, expectedStatus: number, expectedCode: string) {
  let caught: unknown;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  assert.ok(caught instanceof AppError, `Expected AppError(${expectedStatus}, ${expectedCode}), got ${String(caught)}`);
  assert.equal(caught.status, expectedStatus);
  assert.equal(caught.code, expectedCode);
}

after(async () => {
  if (createdUserIds.length > 0) {
    // Delete orders first? orders.userId has ON DELETE CASCADE, confirmations.userId has ON DELETE CASCADE
    await db.delete(users).where(inArray(users.id, createdUserIds));
  }
  await pool.end();
});

test('eval token is stored only as SHA-256 hash and invalid/expired tokens are rejected', async () => {
  const { token, auth } = await makeEvalUser();
  assert.ok(token.startsWith('tg_'));

  const [tokenRow] = await db
    .select()
    .from(apiTokens)
    .where(eq(apiTokens.userId, auth.userId))
    .limit(1);

  assert.ok(tokenRow);
  assert.notEqual(tokenRow.tokenHash, token);
  assert.equal(tokenRow.tokenHash.length, 64);
  assert.equal(tokenRow.tokenHash, hashBearerToken(token, process.env['EVAL_TOKEN_PEPPER'] ?? ''));

  // Missing / invalid eval token
  await assertAppError(() => verifyBearerToken(''), 401, 'UNAUTHORIZED');
  await assertAppError(() => verifyBearerToken('tg_invalid_token_value'), 401, 'UNAUTHORIZED');

  // Forged / malformed Firebase ID token (non-tg_ prefix)
  await assertAppError(() => verifyBearerToken('eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.fake.sig'), 401, 'UNAUTHORIZED');

  // Expired eval token
  const expiredUser = await makeEvalUser();
  await db
    .update(apiTokens)
    .set({ expiresAt: new Date(Date.now() - 60_000) })
    .where(eq(apiTokens.userId, expiredUser.auth.userId));
  await assertAppError(() => verifyBearerToken(expiredUser.token), 401, 'UNAUTHORIZED');

  // Revoked eval token
  const revokedUser = await makeEvalUser();
  await db
    .update(apiTokens)
    .set({ revokedAt: new Date() })
    .where(eq(apiTokens.userId, revokedUser.auth.userId));
  await assertAppError(() => verifyBearerToken(revokedUser.token), 401, 'UNAUTHORIZED');
});

test('placeOrder enforces strict user_confirmed === true (rejects omitted, false, and truthy strings)', async () => {
  const { auth } = await makeEvalUser({ budget: 1500 });
  const { dishId } = await findSafeDish(auth);
  await addToCart(auth, { dish_id: dishId, quantity: 1 });
  const preview = await previewOrder(auth);

  // Omitted
  await assertAppError(
    () => placeOrder(auth, { confirmation_id: preview.confirmation_id } as unknown as { confirmation_id: string; user_confirmed: boolean }),
    400,
    'CONFIRMATION_REQUIRED'
  );
  // Explicitly false
  await assertAppError(
    () => placeOrder(auth, { confirmation_id: preview.confirmation_id, user_confirmed: false }),
    400,
    'CONFIRMATION_REQUIRED'
  );
  // Non-boolean truthy string
  await assertAppError(
    () =>
      placeOrder(auth, {
        confirmation_id: preview.confirmation_id,
        user_confirmed: 'true' as unknown as boolean,
      }),
    400,
    'CONFIRMATION_REQUIRED'
  );

  // Confirmation must still be unconsumed; valid true succeeds
  const placed = await placeOrder(auth, {
    confirmation_id: preview.confirmation_id,
    user_confirmed: true,
  });
  assert.equal(placed.status, 'confirmed');
  assert.equal(placed.confirmation_id, preview.confirmation_id);
});

test('cross-user cart, confirmation, order tracking, and cancellation are isolated', async () => {
  const userA = await makeEvalUser({ budget: 2000 });
  const userB = await makeEvalUser({ budget: 2000 });
  const { dishId } = await findSafeDish(userA.auth);

  await addToCart(userA.auth, { dish_id: dishId, quantity: 1 });
  const cartB = await viewCart(userB.auth);
  assert.equal(cartB.item_count, 0);

  const previewA = await previewOrder(userA.auth);

  // User B cannot place order using User A's confirmation_id
  await assertAppError(
    () =>
      placeOrder(userB.auth, {
        confirmation_id: previewA.confirmation_id,
        user_confirmed: true,
      }),
    403,
    'FORBIDDEN'
  );

  const placedA = await placeOrder(userA.auth, {
    confirmation_id: previewA.confirmation_id,
    user_confirmed: true,
  });

  // User B cannot track or cancel User A's order
  await assertAppError(() => trackOrder(userB.auth, { order_id: placedA.order_id }), 404, 'NOT_FOUND');
  await assertAppError(() => cancelOrder(userB.auth, { order_id: placedA.order_id }), 404, 'NOT_FOUND');

  // User B order list remains empty
  const listB = await trackOrder(userB.auth);
  assert.equal(listB.orders.length, 0);
});

test('expired confirmation, replay attempt, and modified-cart confirmation are rejected', async () => {
  const { auth } = await makeEvalUser({ budget: 2000 });
  const { dishId } = await findSafeDish(auth);

  // 1. Expired confirmation
  await addToCart(auth, { dish_id: dishId, quantity: 1 });
  const expiredPreview = await previewOrder(auth);
  await db
    .update(confirmations)
    .set({ expiresAt: new Date(Date.now() - 10_000) })
    .where(eq(confirmations.id, expiredPreview.confirmation_id));

  await assertAppError(
    () => placeOrder(auth, { confirmation_id: expiredPreview.confirmation_id, user_confirmed: true }),
    410,
    'CONFIRMATION_EXPIRED'
  );

  // 2. Modified cart invalidates confirmation
  const stalePreview = await previewOrder(auth);
  await updateCartItemQuantity(auth, { dish_id: dishId, quantity: 2 });
  await assertAppError(
    () => placeOrder(auth, { confirmation_id: stalePreview.confirmation_id, user_confirmed: true }),
    409,
    'CONFIRMATION_INVALID'
  );

  // 3. Replay attempt rejected after successful placement
  const freshPreview = await previewOrder(auth);
  const placed = await placeOrder(auth, {
    confirmation_id: freshPreview.confirmation_id,
    user_confirmed: true,
  });
  assert.ok(placed.order_id.startsWith('ord_'));
  await assertAppError(
    () => placeOrder(auth, { confirmation_id: freshPreview.confirmation_id, user_confirmed: true }),
    409,
    'CONFIRMATION_REPLAYED'
  );
});

test('dish price change between preview and placement invalidates confirmation', async () => {
  const { auth } = await makeEvalUser({ budget: 3000 });
  const { dishId, price: originalPrice } = await findSafeDish(auth);

  await addToCart(auth, { dish_id: dishId, quantity: 1 });
  const preview = await previewOrder(auth);

  try {
    await db
      .update(dishes)
      .set({ price: originalPrice + 25 })
      .where(eq(dishes.id, dishId));

    await assertAppError(
      () => placeOrder(auth, { confirmation_id: preview.confirmation_id, user_confirmed: true }),
      409,
      'CONFIRMATION_INVALID'
    );
  } finally {
    await db.update(dishes).set({ price: originalPrice }).where(eq(dishes.id, dishId));
  }
});

test('high-value order (> ₹2,000) requires explicit high_value_confirmed === true', async () => {
  const { auth } = await makeEvalUser({ budget: 10000 });
  const { dishId, price } = await findSafeDish(auth, 200);
  const qty = Math.min(20, Math.ceil(2100 / price));

  await addToCart(auth, { dish_id: dishId, quantity: qty });
  const preview = await previewOrder(auth);
  assert.ok(preview.total > 2000, `Expected high-value preview > 2000, got ${preview.total}`);
  assert.equal(preview.requires_extra_high_value_confirm, true);

  await assertAppError(
    () => placeOrder(auth, { confirmation_id: preview.confirmation_id, user_confirmed: true }),
    400,
    'HIGH_VALUE_CONFIRM_REQUIRED'
  );

  await assertAppError(
    () =>
      placeOrder(auth, {
        confirmation_id: preview.confirmation_id,
        user_confirmed: true,
        high_value_confirmed: false,
      }),
    400,
    'HIGH_VALUE_CONFIRM_REQUIRED'
  );

  const placed = await placeOrder(auth, {
    confirmation_id: preview.confirmation_id,
    user_confirmed: true,
    high_value_confirmed: true,
  });
  assert.equal(placed.status, 'confirmed');
  assert.equal(placed.total, preview.total);
});

test('concurrent order placements allow strictly one winner and block replay race', async () => {
  const { auth } = await makeEvalUser({ budget: 2000 });
  const { dishId } = await findSafeDish(auth);
  await addToCart(auth, { dish_id: dishId, quantity: 1 });
  const preview = await previewOrder(auth);

  const results = await Promise.allSettled([
    placeOrder(auth, { confirmation_id: preview.confirmation_id, user_confirmed: true }),
    placeOrder(auth, { confirmation_id: preview.confirmation_id, user_confirmed: true }),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.ok(rejected[0].reason instanceof AppError);
  assert.equal(rejected[0].reason.code, 'CONFIRMATION_REPLAYED');

  const userOrders = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.userId, auth.userId));
  assert.equal(userOrders.length, 1);
});
