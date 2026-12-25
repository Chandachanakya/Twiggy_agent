import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { sql } from 'drizzle-orm';
import { db, pool } from '../../src/db/index.ts';
import { dishes, restaurants } from '../../src/db/schema.ts';

dotenv.config();

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data', 'twiggy_genie_v1');

async function seed() {
  const restaurantsPath = path.join(DATA_DIR, 'restaurants.json');
  const dishesPath = path.join(DATA_DIR, 'dishes.json');

  if (!fs.existsSync(restaurantsPath) || !fs.existsSync(dishesPath)) {
    throw new Error(`Missing dataset files in ${DATA_DIR}. Expected restaurants.json and dishes.json.`);
  }

  const rawRestaurants = JSON.parse(fs.readFileSync(restaurantsPath, 'utf8')) as RawRestaurant[];
  const rawDishes = JSON.parse(fs.readFileSync(dishesPath, 'utf8')) as RawDish[];

  console.log(`Seeding ${rawRestaurants.length} restaurants and ${rawDishes.length} dishes...`);

  const restaurantBatch = rawRestaurants.map((r) => ({
    id: r.id,
    name: r.name,
    city: r.city,
    cuisine: r.cuisine,
    description: r.description ?? '',
    lat: r.lat,
    lng: r.lng,
    rating: r.rating,
    openHours: r.open_hours,
    isOpen: Boolean(r.is_open),
    priceBand: r.price_band,
  }));

  for (let i = 0; i < restaurantBatch.length; i += 60) {
    const chunk = restaurantBatch.slice(i, i + 60);
    await db
      .insert(restaurants)
      .values(chunk)
      .onConflictDoUpdate({
        target: restaurants.id,
        set: {
          name: sql`excluded.name`,
          city: sql`excluded.city`,
          cuisine: sql`excluded.cuisine`,
          description: sql`excluded.description`,
          lat: sql`excluded.lat`,
          lng: sql`excluded.lng`,
          rating: sql`excluded.rating`,
          openHours: sql`excluded.open_hours`,
          isOpen: sql`excluded.is_open`,
          priceBand: sql`excluded.price_band`,
        },
      });
  }

  const dishBatch = rawDishes.map((d) => ({
    id: d.id,
    restaurantId: d.restaurant_id,
    name: d.name,
    vegType: d.veg_type,
    jainFriendly: Boolean(d.jain_friendly),
    spiceLevel: d.spice_level,
    allergens: Array.isArray(d.allergens) ? d.allergens : [],
    price: Math.round(d.price),
    prepMinutes: Math.round(d.prep_minutes),
    rating: d.rating,
  }));

  for (let i = 0; i < dishBatch.length; i += 250) {
    const chunk = dishBatch.slice(i, i + 250);
    await db
      .insert(dishes)
      .values(chunk)
      .onConflictDoUpdate({
        target: dishes.id,
        set: {
          restaurantId: sql`excluded.restaurant_id`,
          name: sql`excluded.name`,
          vegType: sql`excluded.veg_type`,
          jainFriendly: sql`excluded.jain_friendly`,
          spiceLevel: sql`excluded.spice_level`,
          allergens: sql`excluded.allergens`,
          price: sql`excluded.price`,
          prepMinutes: sql`excluded.prep_minutes`,
          rating: sql`excluded.rating`,
        },
      });
  }

  console.log('Seed complete (idempotent).');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
