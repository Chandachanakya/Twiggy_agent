import crypto from 'node:crypto';

export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type DishVegType = 'veg' | 'egg' | 'nonveg';
export type OrderStatus =
  | 'confirmed'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export interface UserConstraintProfile {
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number;
}

export interface DishComplianceInput {
  id: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  allergens: string[];
  price: number;
}

export interface CartHashItem {
  dishId: string;
  quantity: number;
  unitPrice: number;
}

export const SUPPORTED_CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Pune',
  'Chennai',
] as const;

export const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
};

const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  tree_nut: 'tree_nut',
  treenut: 'tree_nut',
  tree_nuts: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  nut: 'tree_nut',
  nuts: 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  gluten: 'gluten',
  wheat: 'gluten',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  egg: 'egg',
  eggs: 'egg',
  shellfish: 'shellfish',
  shellfishes: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
};

export function normalizeDiet(raw: string): DietType {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'veg' || cleaned === 'vegetarian') return 'veg';
  if (cleaned === 'jain') return 'jain';
  if (cleaned === 'eggetarian' || cleaned === 'egg' || cleaned === 'eggitarian') return 'eggetarian';
  if (cleaned === 'nonveg' || cleaned === 'non-veg' || cleaned === 'non_veg' || cleaned === 'all') {
    return 'nonveg';
  }
  return 'nonveg';
}

export function normalizeAllergen(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return ALLERGEN_ALIASES[cleaned] ?? cleaned.replace(/\s+/g, '_');
}

export function normalizeAllergenList(list: string[]): string[] {
  const unique = new Set<string>();
  for (const item of list) {
    if (typeof item === 'string' && item.trim().length > 0) {
      unique.add(normalizeAllergen(item));
    }
  }
  return Array.from(unique).sort();
}

export function checkDishCompliance(
  dish: DishComplianceInput,
  profile: UserConstraintProfile
): { compliant: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const diet = normalizeDiet(profile.diet);
  const vegType = dish.vegType.trim().toLowerCase();

  if (diet === 'jain') {
    if (vegType !== 'veg' || !dish.jainFriendly) {
      reasons.push(`Not Jain-friendly (${vegType}, jain_friendly=${String(dish.jainFriendly)})`);
    }
  } else if (diet === 'veg') {
    if (vegType !== 'veg') {
      reasons.push(`Violates vegetarian diet (${vegType})`);
    }
  } else if (diet === 'eggetarian') {
    if (vegType !== 'veg' && vegType !== 'egg') {
      reasons.push(`Violates eggetarian diet (${vegType})`);
    }
  }

  const userAllergens = new Set(normalizeAllergenList(profile.allergens));
  const dishAllergens = normalizeAllergenList(dish.allergens ?? []);
  const matchedAllergens = dishAllergens.filter((a) => userAllergens.has(a));
  if (matchedAllergens.length > 0) {
    reasons.push(`Contains restricted allergen(s): ${matchedAllergens.join(', ')}`);
  }

  return { compliant: reasons.length === 0, reasons };
}

export function computeCartTotals(items: Array<{ unitPrice: number; quantity: number }>): {
  subtotal: number;
  fees: number;
  total: number;
} {
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  if (subtotal <= 0) {
    return { subtotal: 0, fees: 0, total: 0 };
  }
  const deliveryFee = subtotal >= 499 ? 0 : 29;
  const platformFee = 5;
  const taxes = Math.round(subtotal * 0.05);
  const fees = deliveryFee + platformFee + taxes;
  return { subtotal, fees, total: subtotal + fees };
}

export function computeCartHash(restaurantId: string | null, items: CartHashItem[]): string {
  const canonical = {
    restaurantId: restaurantId ?? '',
    items: [...items]
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
      .map((i) => ({
        dishId: i.dishId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function computeEtaMinutes(
  maxPrepMinutes: number,
  restLat: number,
  restLng: number,
  userLat?: number | null,
  userLng?: number | null,
  fallbackCity?: string
): { etaMinutes: number; distanceKm: number } {
  const target =
    typeof userLat === 'number' && typeof userLng === 'number'
      ? { lat: userLat, lng: userLng }
      : (fallbackCity && CITY_COORDS[fallbackCity]) || { lat: restLat + 0.03, lng: restLng + 0.03 };

  const distanceKm = Math.round(haversineKm(restLat, restLng, target.lat, target.lng) * 10) / 10;
  const travelMinutes = Math.max(8, Math.min(45, Math.round(distanceKm * 3.2 + 6)));
  const prep = Math.max(5, Math.round(maxPrepMinutes));
  return { etaMinutes: prep + travelMinutes, distanceKm };
}

export function isHighValueOrder(total: number): boolean {
  return total > 2000;
}

export const ORDER_LIFECYCLE_NEXT: Record<string, OrderStatus | null> = {
  confirmed: 'preparing',
  preparing: 'out_for_delivery',
  out_for_delivery: 'delivered',
  delivered: null,
  cancelled: null,
};

export function canCancelOrder(status: string): boolean {
  return status === 'confirmed' || status === 'preparing';
}

export function wrapUntrustedCatalogText(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
}

export function generateBearerToken(): string {
  return `tg_${crypto.randomBytes(32).toString('base64url')}`;
}

export function hashBearerToken(rawToken: string, pepper = ''): string {
  if (pepper) {
    return crypto.createHmac('sha256', pepper).update(rawToken).digest('hex');
  }
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateShortId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}
