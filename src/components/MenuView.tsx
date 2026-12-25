import { ArrowLeft, Plus, ShieldAlert } from 'lucide-react';
import { getCuisineImage, type Dish, type Restaurant } from '../types.ts';

interface MenuViewProps {
  restaurant: Restaurant | null;
  dishes: Dish[];
  totalMenuItems: number;
  loading: boolean;
  error: string | null;
  showRestricted: boolean;
  addingDishId: string | null;
  onToggleRestricted: (show: boolean) => void;
  onBack: () => void;
  onAddDish: (dishId: string) => void;
}

export function MenuView({
  restaurant,
  dishes,
  totalMenuItems,
  loading,
  error,
  showRestricted,
  addingDishId,
  onToggleRestricted,
  onBack,
  onAddDish,
}: MenuViewProps) {
  return (
    <section className="mx-auto max-w-6xl px-6 py-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#66605A] hover:text-[#1B1917] mb-6"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to restaurants</span>
      </button>

      {error && (
        <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading || !restaurant ? (
        <div className="h-52 rounded-xl border border-[#E6E2DC] bg-white animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pb-8 border-b border-[#E6E2DC]">
            <div className="lg:col-span-5 aspect-[4/3] overflow-hidden rounded-xl border border-[#E6E2DC] bg-[#ECE8E1]">
              <img
                src={getCuisineImage(restaurant.cuisine, restaurant.name)}
                alt={restaurant.name}
                referrerPolicy="no-referrer"
                className={`h-full w-full object-cover ${!restaurant.is_open ? 'grayscale opacity-75' : ''}`}
              />
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center gap-3">
              <p className="text-xs text-[#66605A]">
                {restaurant.id} · {restaurant.cuisine} · {restaurant.city} · Hours {restaurant.open_hours}
              </p>
              <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-[#1B1917]">
                {restaurant.name}
              </h1>
              <p className="text-sm text-[#66605A] max-w-2xl leading-relaxed">
                {restaurant.description}
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-4 text-sm font-mono tabular-nums text-[#1B1917]">
                <span>{restaurant.rating.toFixed(1)} ★ rating</span>
                <span>·</span>
                <span>{'₹'.repeat(Math.max(1, Math.min(4, restaurant.price_band)))} price band</span>
                <span>·</span>
                <span className={restaurant.is_open ? 'text-emerald-700' : 'text-red-700'}>
                  {restaurant.is_open ? 'Open now' : 'Closed — orders paused'}
                </span>
              </div>
              {!restaurant.is_open && (
                <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 self-start">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>This restaurant is closed. Adding items is blocked by the server.</span>
                </div>
              )}
            </div>
          </div>

          <div className="py-5 flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[#66605A] tabular-nums">
              Showing {dishes.length} of {totalMenuItems} menu items
            </p>
            <label className="flex items-center gap-2 text-sm text-[#1B1917] cursor-pointer">
              <input
                type="checkbox"
                checked={showRestricted}
                onChange={(e) => onToggleRestricted(e.target.checked)}
                className="h-4 w-4 accent-[#C2410C]"
              />
              <span>Show restricted dishes with reasons</span>
            </label>
          </div>

          {dishes.length === 0 ? (
            <div className="rounded-xl border border-[#E6E2DC] bg-white p-10 text-center text-sm text-[#66605A]">
              No dishes on this menu match your current diet and allergen restrictions. Toggle “Show
              restricted dishes” to inspect why items were excluded.
            </div>
          ) : (
            <div className="divide-y divide-[#E6E2DC] rounded-xl border border-[#E6E2DC] bg-white">
              {dishes.map((dish) => {
                const vegLabel =
                  dish.jain_friendly
                    ? 'Jain · Veg'
                    : dish.veg_type === 'veg'
                    ? 'Veg'
                    : dish.veg_type === 'egg'
                    ? 'Egg'
                    : 'Non-veg';
                const vegColor =
                  dish.veg_type === 'veg'
                    ? 'text-emerald-700'
                    : dish.veg_type === 'egg'
                    ? 'text-amber-700'
                    : 'text-red-700';

                return (
                  <div
                    key={dish.id}
                    className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      !dish.eligible ? 'bg-[#FAF9F7] opacity-80' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`font-medium ${vegColor}`}>{vegLabel}</span>
                        <span className="text-[#66605A]" aria-hidden="true">·</span>
                        <span className="text-[#66605A] font-mono tabular-nums">{dish.id}</span>
                        <span className="text-[#66605A]" aria-hidden="true">·</span>
                        <span className="text-[#66605A]">Spice {dish.spice_level}/5</span>
                        <span className="text-[#66605A]" aria-hidden="true">·</span>
                        <span className="text-[#66605A] font-mono tabular-nums">
                          {dish.prep_minutes}m prep (~{dish.eta_minutes}m ETA)
                        </span>
                      </div>

                      <h3 className="mt-1 font-display text-lg font-semibold text-[#1B1917]">
                        {dish.name}
                      </h3>

                      <p className="mt-0.5 text-xs text-[#66605A]">
                        {dish.allergens.length > 0
                          ? `Allergens: ${dish.allergens.join(', ')}`
                          : 'No listed allergens'}
                        {' · '}
                        <span className="font-mono tabular-nums">{dish.rating.toFixed(1)} ★</span>
                      </p>

                      {!dish.eligible && dish.restriction_reasons.length > 0 && (
                        <p className="mt-1.5 text-xs text-red-700">
                          Restricted: {dish.restriction_reasons.join('; ')}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono tabular-nums text-base font-semibold text-[#1B1917]">
                        ₹{dish.price}
                      </span>
                      <button
                        type="button"
                        disabled={!dish.eligible || addingDishId === dish.id}
                        onClick={() => onAddDish(dish.id)}
                        aria-label={`Add ${dish.name} to cart`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:bg-[#D8D3CA] disabled:text-[#66605A] disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{addingDishId === dish.id ? 'Adding...' : 'Add'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
