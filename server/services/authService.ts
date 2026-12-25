import crypto from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { apiTokens, carts, userProfiles, users } from '../../src/db/schema.ts';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { AppError } from '../domain/errors.ts';
import {
  CITY_COORDS,
  generateBearerToken,
  hashBearerToken,
  normalizeAllergenList,
  normalizeDiet,
  type DietType,
} from '../domain/rules.ts';

export interface AuthContext {
  userId: number;
  uid: string;
  email: string | null;
  displayName: string | null;
  userType: 'firebase' | 'eval';
  tokenType: 'firebase_id' | 'eval_bearer';
}

const EVAL_TOKEN_TTL_HOURS = Number(process.env['EVAL_TOKEN_TTL_HOURS'] ?? '24') || 24;
const TOKEN_PEPPER = process.env['EVAL_TOKEN_PEPPER'] ?? '';

export async function ensureUserCartAndProfile(
  userId: number,
  defaults?: { diet?: DietType; allergens?: string[]; city?: string; budget?: number }
) {
  const city = defaults?.city ?? 'Bengaluru';
  const coords = CITY_COORDS[city] ?? CITY_COORDS.Bengaluru;

  await db
    .insert(userProfiles)
    .values({
      userId,
      diet: defaults?.diet ?? 'nonveg',
      allergens: defaults?.allergens ?? [],
      city,
      budget: defaults?.budget ?? 1500,
      lat: coords.lat,
      lng: coords.lng,
    })
    .onConflictDoNothing({ target: userProfiles.userId });

  await db
    .insert(carts)
    .values({ userId, version: 1 })
    .onConflictDoNothing({ target: carts.userId });
}

export async function upsertFirebaseUser(
  uid: string,
  email: string | null,
  displayName: string | null
): Promise<AuthContext> {
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? email?.split('@')[0] ?? 'Twiggy Diner',
        userType: 'firebase',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email ?? undefined,
          displayName: displayName ?? undefined,
          updatedAt: new Date(),
        },
      })
      .returning();

    await ensureUserCartAndProfile(row.id);

    return {
      userId: row.id,
      uid: row.uid,
      email: row.email,
      displayName: row.displayName,
      userType: 'firebase',
      tokenType: 'firebase_id',
    };
  } catch (error) {
    console.error('Failed to upsert Firebase user:', error);
    throw new AppError(500, 'INTERNAL_ERROR', 'Unable to load user account.');
  }
}

export async function createEvalUserAndToken(input: {
  diet: string;
  allergens: string[];
  city: string;
  budget: number;
}): Promise<{ token: string }> {
  const diet = normalizeDiet(input.diet);
  const allergens = normalizeAllergenList(input.allergens);
  const city = input.city.trim();
  const budget = Math.round(input.budget);

  if (!Number.isFinite(budget) || budget <= 0 || budget > 100000) {
    throw new AppError(400, 'BAD_REQUEST', 'Budget must be a positive integer between 1 and 100000.');
  }

  const uid = `eval_${crypto.randomBytes(12).toString('hex')}`;
  const rawToken = generateBearerToken();
  const tokenHash = hashBearerToken(rawToken, TOKEN_PEPPER);
  const tokenPrefix = rawToken.slice(0, 9);
  const expiresAt = new Date(Date.now() + EVAL_TOKEN_TTL_HOURS * 60 * 60 * 1000);
  const coords = CITY_COORDS[city] ?? CITY_COORDS.Bengaluru;

  try {
    await db.transaction(async (tx) => {
      const [createdUser] = await tx
        .insert(users)
        .values({
          uid,
          email: `${uid}@eval.twiggy.local`,
          displayName: `Eval Diner (${city})`,
          userType: 'eval',
        })
        .returning();

      await tx.insert(userProfiles).values({
        userId: createdUser.id,
        diet,
        allergens,
        city,
        budget,
        defaultAddressLine: `${city} Central`,
        defaultPostalCode: '500001',
        lat: coords.lat,
        lng: coords.lng,
      });

      await tx.insert(carts).values({
        userId: createdUser.id,
        version: 1,
      });

      await tx.insert(apiTokens).values({
        userId: createdUser.id,
        tokenHash,
        tokenPrefix,
        scopes: ['mcp', 'api'],
        expiresAt,
      });
    });

    return { token: rawToken };
  } catch (error) {
    console.error('Failed to create eval user and token:', error);
    throw new AppError(500, 'INTERNAL_ERROR', 'Unable to issue evaluation token.');
  }
}

export async function verifyBearerToken(rawToken: string): Promise<AuthContext> {
  const token = rawToken.trim();
  if (!token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing bearer token.');
  }

  // 1. Check hashed API/eval token store first (prefix tg_)
  if (token.startsWith('tg_')) {
    const tokenHash = hashBearerToken(token, TOKEN_PEPPER);
    try {
      const now = new Date();
      const rows = await db
        .select({
          tokenId: apiTokens.id,
          userId: users.id,
          uid: users.uid,
          email: users.email,
          displayName: users.displayName,
          userType: users.userType,
        })
        .from(apiTokens)
        .innerJoin(users, eq(apiTokens.userId, users.id))
        .where(
          and(
            eq(apiTokens.tokenHash, tokenHash),
            isNull(apiTokens.revokedAt),
            gt(apiTokens.expiresAt, now)
          )
        )
        .limit(1);

      if (rows.length === 0) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired bearer token.');
      }

      const match = rows[0];
      // Best-effort lastUsedAt update (do not block auth on non-fatal timestamp update)
      db.update(apiTokens)
        .set({ lastUsedAt: now })
        .where(eq(apiTokens.id, match.tokenId))
        .catch((err) => console.error('Failed to update token lastUsedAt:', err));

      return {
        userId: match.userId,
        uid: match.uid,
        email: match.email,
        displayName: match.displayName,
        userType: match.userType === 'eval' ? 'eval' : 'firebase',
        tokenType: 'eval_bearer',
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('Error verifying API bearer token:', error);
      throw new AppError(500, 'INTERNAL_ERROR', 'Authentication check failed.');
    }
  }

  // 2. Otherwise verify Firebase ID token cryptographically (zero IAM required)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return await upsertFirebaseUser(
      decoded.uid,
      decoded.email ?? null,
      decoded.name ?? null
    );
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired Firebase ID token.');
  }
}
