import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email'),
    displayName: text('display_name'),
    userType: text('user_type').notNull().default('firebase'), // 'firebase' | 'eval'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_uid_idx').on(table.uid)]
);

export const userProfiles = pgTable(
  'user_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    diet: text('diet').notNull().default('nonveg'), // 'veg' | 'jain' | 'eggetarian' | 'nonveg'
    allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
    city: text('city').notNull().default('Bengaluru'),
    budget: integer('budget').notNull().default(1500),
    defaultAddressLine: text('default_address_line'),
    defaultPostalCode: text('default_postal_code'),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_profiles_user_id_idx').on(table.userId)]
);

export const apiTokens = pgTable(
  'api_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    tokenPrefix: text('token_prefix').notNull(),
    scopes: jsonb('scopes').$type<string[]>().notNull().default(['mcp', 'api']),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('api_tokens_hash_idx').on(table.tokenHash),
    index('api_tokens_user_id_idx').on(table.userId),
  ]
);

export const restaurants = pgTable(
  'restaurants',
  {
    id: text('id').primaryKey(), // Preserves dataset IDs R001..R120
    name: text('name').notNull(),
    city: text('city').notNull(),
    cuisine: text('cuisine').notNull(),
    description: text('description').notNull().default(''),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    rating: doublePrecision('rating').notNull(),
    openHours: text('open_hours').notNull(),
    isOpen: boolean('is_open').notNull().default(true),
    priceBand: integer('price_band').notNull().default(2),
    seededAt: timestamp('seeded_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('restaurants_city_open_idx').on(table.city, table.isOpen),
    index('restaurants_cuisine_idx').on(table.cuisine),
    index('restaurants_rating_idx').on(table.rating),
  ]
);

export const dishes = pgTable(
  'dishes',
  {
    id: text('id').primaryKey(), // Preserves dataset IDs D0001..D3000
    restaurantId: text('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    vegType: text('veg_type').notNull(), // 'veg' | 'egg' | 'nonveg'
    jainFriendly: boolean('jain_friendly').notNull().default(false),
    spiceLevel: integer('spice_level').notNull().default(2),
    allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
    price: integer('price').notNull(), // Integer INR
    prepMinutes: integer('prep_minutes').notNull(),
    rating: doublePrecision('rating').notNull(),
    seededAt: timestamp('seeded_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('dishes_restaurant_id_idx').on(table.restaurantId),
    index('dishes_veg_type_idx').on(table.vegType),
    index('dishes_jain_friendly_idx').on(table.jainFriendly),
    index('dishes_price_idx').on(table.price),
  ]
);

export const carts = pgTable(
  'carts',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    restaurantId: text('restaurant_id').references(() => restaurants.id, { onDelete: 'set null' }),
    version: integer('version').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('carts_user_id_idx').on(table.userId)]
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    cartId: integer('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
    unitPrice: integer('unit_price').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cart_items_cart_dish_idx').on(table.cartId, table.dishId),
    index('cart_items_cart_id_idx').on(table.cartId),
  ]
);

export const confirmations = pgTable(
  'confirmations',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    restaurantId: text('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'restrict' }),
    cartVersion: integer('cart_version').notNull(),
    cartHash: text('cart_hash').notNull(),
    subtotal: integer('subtotal').notNull(),
    fees: integer('fees').notNull(),
    total: integer('total').notNull(),
    etaMinutes: integer('eta_minutes').notNull(),
    deliveryAddress: jsonb('delivery_address').$type<{
      line1: string;
      city: string;
      postalCode: string;
      lat?: number;
      lng?: number;
      notes?: string;
    }>().notNull(),
    requiresHighValueConfirm: boolean('requires_high_value_confirm').notNull().default(false),
    status: text('status').notNull().default('pending'), // 'pending' | 'consumed' | 'invalidated' | 'expired'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    orderId: text('order_id'),
  },
  (table) => [
    index('confirmations_user_status_idx').on(table.userId, table.status),
    index('confirmations_expires_at_idx').on(table.expiresAt),
  ]
);

export const orders = pgTable(
  'orders',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    restaurantId: text('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'restrict' }),
    confirmationId: text('confirmation_id')
      .notNull()
      .unique()
      .references(() => confirmations.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('confirmed'), // 'confirmed' | 'preparing' | 'out_for_delivery' | 'delivered' | 'cancelled'
    statusHistory: jsonb('status_history')
      .$type<Array<{ status: string; at: string; note?: string }>>()
      .notNull()
      .default([]),
    subtotal: integer('subtotal').notNull(),
    fees: integer('fees').notNull(),
    total: integer('total').notNull(),
    etaMinutes: integer('eta_minutes').notNull(),
    deliveryAddress: jsonb('delivery_address').$type<{
      line1: string;
      city: string;
      postalCode: string;
      lat?: number;
      lng?: number;
      notes?: string;
    }>().notNull(),
    cancellationReason: text('cancellation_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('orders_user_created_idx').on(table.userId, table.createdAt),
    uniqueIndex('orders_confirmation_id_idx').on(table.confirmationId),
  ]
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    dishId: text('dish_id')
      .notNull()
      .references(() => dishes.id, { onDelete: 'restrict' }),
    dishNameSnapshot: text('dish_name_snapshot').notNull(),
    unitPrice: integer('unit_price').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotal: integer('line_total').notNull(),
  },
  (table) => [index('order_items_order_id_idx').on(table.orderId)]
);
