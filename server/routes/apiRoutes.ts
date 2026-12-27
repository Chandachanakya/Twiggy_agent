import express from 'express';
import { z } from 'zod';
import { runGenieTurn } from '../agent/genieOrchestrator.ts';
import { AppError } from '../domain/errors.ts';
import { requireAuth, sendErrorResponse, type AuthenticatedRequest } from '../middleware/auth.ts';
import { createEvalUserAndToken } from '../services/authService.ts';
import {
  addToCart,
  advanceOrderStatus,
  cancelOrder,
  clearCart,
  getMenu,
  getUserProfile,
  placeOrder,
  previewOrder,
  searchRestaurants,
  trackOrder,
  updateCartItemQuantity,
  updateUserProfile,
  viewCart,
} from '../services/commerceService.ts';

export const apiRouter = express.Router();

const evalTokenSchema = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']),
  allergens: z.array(z.string().min(1).max(40)).max(20).default([]),
  city: z.string().min(2).max(60),
  budget: z.number().finite().positive().max(100000),
});

// Required evaluation endpoint (no Firebase account creation needed)
apiRouter.post('/eval/token', async (req, res) => {
  const parsed = evalTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid request body. Required fields: diet, allergens, city, budget.',
      details: parsed.error.issues,
    });
    return;
  }

  try {
    const result = await createEvalUserAndToken(parsed.data);
    res.status(201).json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

// Protected routes — all identity comes strictly from verified bearer token
apiRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const profile = await getUserProfile(req.authContext!);
    res.json({ profile });
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

const profilePatchSchema = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string().min(1).max(40)).max(20).optional(),
  city: z.string().min(2).max(60).optional(),
  budget: z.number().finite().positive().max(100000).optional(),
  default_address_line: z.string().max(200).optional(),
  default_postal_code: z.string().max(20).optional(),
});

apiRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = profilePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    sendErrorResponse(res, new AppError(400, 'BAD_REQUEST', 'Invalid profile update payload.'));
    return;
  }
  try {
    const profile = await updateUserProfile(req.authContext!, parsed.data);
    res.json({ profile });
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.get('/restaurants', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const openOnlyParam = req.query.open_only;
    const result = await searchRestaurants(req.authContext!, {
      query: typeof req.query.q === 'string' ? req.query.q : undefined,
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      cuisine: typeof req.query.cuisine === 'string' ? req.query.cuisine : undefined,
      min_rating: req.query.min_rating ? Number(req.query.min_rating) : undefined,
      max_price_band: req.query.max_price_band ? Number(req.query.max_price_band) : undefined,
      open_only: openOnlyParam === 'false' ? false : true,
      limit: req.query.limit ? Number(req.query.limit) : 40,
    });
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.get('/restaurants/:restaurantId/menu', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const restaurantId = String(req.params.restaurantId);
    const result = await getMenu(req.authContext!, {
      restaurant_id: restaurantId,
      max_price: req.query.max_price ? Number(req.query.max_price) : undefined,
      max_spice: req.query.max_spice ? Number(req.query.max_spice) : undefined,
      max_prep_minutes: req.query.max_prep_minutes ? Number(req.query.max_prep_minutes) : undefined,
      include_restricted: req.query.include_restricted === 'true',
    });
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.get('/cart', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const cart = await viewCart(req.authContext!);
    res.json(cart);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.post('/cart/items', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      dish_id: z.string().min(1).max(64),
      quantity: z.number().int().min(1).max(20).default(1),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    sendErrorResponse(res, new AppError(400, 'BAD_REQUEST', 'dish_id and valid quantity (1-20) are required.'));
    return;
  }
  try {
    const result = await addToCart(req.authContext!, parsed.data);
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.patch('/cart/items/:dishId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ quantity: z.number().int().min(0).max(20) }).safeParse(req.body);
  if (!parsed.success) {
    sendErrorResponse(res, new AppError(400, 'BAD_REQUEST', 'quantity must be an integer between 0 and 20.'));
    return;
  }
  try {
    const result = await updateCartItemQuantity(req.authContext!, {
      dish_id: String(req.params.dishId),
      quantity: parsed.data.quantity,
    });
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.delete('/cart', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await clearCart(req.authContext!);
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.post('/orders/preview', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      delivery_address: z
        .object({
          line1: z.string().min(2).max(200),
          city: z.string().min(2).max(80),
          postal_code: z.string().min(3).max(20),
          lat: z.number().min(-90).max(90).optional(),
          lng: z.number().min(-180).max(180).optional(),
          notes: z.string().max(240).optional(),
        })
        .optional(),
    })
    .safeParse(req.body ?? {});

  if (!parsed.success) {
    sendErrorResponse(res, new AppError(400, 'BAD_REQUEST', 'Invalid delivery address format.'));
    return;
  }

  try {
    const result = await previewOrder(req.authContext!, parsed.data);
    res.status(201).json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.post('/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = z
    .object({
      confirmation_id: z.string().min(4).max(128),
      user_confirmed: z.boolean(),
      high_value_confirmed: z.boolean().optional(),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    sendErrorResponse(
      res,
      new AppError(
        400,
        'CONFIRMATION_REQUIRED',
        'confirmation_id and explicit boolean user_confirmed (true) are required.'
      )
    );
    return;
  }

  try {
    const result = await placeOrder(req.authContext!, parsed.data);
    res.status(201).json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.get('/orders', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await trackOrder(req.authContext!, {
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.get('/orders/:orderId', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await trackOrder(req.authContext!, { order_id: String(req.params.orderId) });
    res.json(result.orders[0]);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.post('/orders/:orderId/cancel', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = z.object({ reason: z.string().max(240).optional() }).safeParse(req.body ?? {});
  try {
    const result = await cancelOrder(req.authContext!, {
      order_id: String(req.params.orderId),
      reason: parsed.success ? parsed.data.reason : undefined,
    });
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

apiRouter.post('/orders/:orderId/advance', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const result = await advanceOrderStatus(req.authContext!, {
      order_id: String(req.params.orderId),
    });
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});

const genieChatSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .optional(),
});

apiRouter.post('/genie/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = genieChatSchema.safeParse(req.body);
  if (!parsed.success) {
    sendErrorResponse(res, new AppError(400, 'BAD_REQUEST', 'message is required.'));
    return;
  }

  try {
    const result = await runGenieTurn(req.authContext!, parsed.data);
    res.json(result);
  } catch (err) {
    sendErrorResponse(res, err);
  }
});
