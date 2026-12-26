export type DietType = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export interface UserProfile {
  user_type: 'firebase' | 'eval';
  email: string | null;
  display_name: string | null;
  diet: DietType;
  allergens: string[];
  city: string;
  budget: number;
  default_address_line: string | null;
  default_postal_code: string | null;
  lat: number | null;
  lng: number | null;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  lat: number;
  lng: number;
  estimated_eta_minutes?: number;
  distance_km?: number;
  min_dish_price?: number | null;
  max_dish_price?: number | null;
  dish_count?: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  eta_minutes: number;
  rating: number;
  eligible: boolean;
  restriction_reasons: string[];
}

export interface CartItem {
  dish_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total: number;
  prep_minutes: number;
}

export interface CartView {
  cart_id: number;
  cart_version: number;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_city: string | null;
  is_open: boolean;
  items: CartItem[];
  item_count: number;
  subtotal: number;
  fees: number;
  total: number;
  budget: number;
  remaining_budget: number;
  eta_minutes: number;
  distance_km: number;
  active_confirmation_id: string | null;
  violations: string[];
  requires_high_value_confirm: boolean;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  cart_version: number;
  cart_hash: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  subtotal: number;
  fees: number;
  total: number;
  budget: number;
  eta_minutes: number;
  distance_km: number;
  delivery_address: {
    line1: string;
    city: string;
    postalCode: string;
    notes?: string;
  };
  requires_extra_high_value_confirm: boolean;
  summary_for_user: string;
}

export interface OrderRecord {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  confirmation_id: string;
  status: 'confirmed' | 'preparing' | 'out_for_delivery' | 'delivered' | 'cancelled';
  status_history: Array<{ status: string; at: string; note?: string }>;
  subtotal: number;
  fees: number;
  total: number;
  eta_minutes: number;
  delivery_address: {
    line1: string;
    city: string;
    postalCode: string;
    notes?: string;
  };
  cancellation_reason: string | null;
  items: Array<{
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  created_at: string;
  updated_at: string;
}

export interface ToolTraceEntry {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary?: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  tool_calls?: ToolTraceEntry[];
  preview?: OrderPreview | null;
}

import heroIndianTable from './assets/images/hero_indian_table_1798221559234.jpg';
import cuisineBiryaniFeast from './assets/images/cuisine_biryani_feast_1798221558749.jpg';
import cuisineHealthyBowl from './assets/images/cuisine_healthy_bowl_1798221560444.jpg';
import cuisineSouthIndian from './assets/images/cuisine_south_indian_1798221560335.jpg';

export const HERO_IMAGE = heroIndianTable;

export function getCuisineImage(cuisine: string, restaurantName = ''): string {
  const c = cuisine.toLowerCase();
  const n = restaurantName.toLowerCase();
  if (c.includes('biryani') || c.includes('north') || c.includes('seafood') || n.includes('biryani') || n.includes('tandoor')) {
    return cuisineBiryaniFeast;
  }
  if (c.includes('healthy') || c.includes('chinese') || n.includes('green') || n.includes('wok')) {
    return cuisineHealthyBowl;
  }
  if (c.includes('dessert') || n.includes('sweet') || n.includes('tadka')) {
    return heroIndianTable;
  }
  return cuisineSouthIndian;
}

export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'] as const;
export const CUISINES = [
  'South Indian',
  'North Indian',
  'Biryani',
  'Chinese',
  'Street Food',
  'Healthy',
  'Desserts',
  'Seafood',
] as const;
export const ALLERGEN_OPTIONS = [
  { value: 'peanut', label: 'Peanut' },
  { value: 'tree_nut', label: 'Tree Nut' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'gluten', label: 'Gluten' },
  { value: 'soy', label: 'Soy' },
  { value: 'egg', label: 'Egg' },
  { value: 'shellfish', label: 'Shellfish' },
] as const;
