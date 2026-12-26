import { Clock, MapPin, RotateCcw, Search, SlidersHorizontal, Star, Utensils, X } from 'lucide-react';
import { formatInr, formatPriceBand, formatPriceRange } from '../lib/currency.ts';
import {
  CITIES,
  CUISINES,
  getCuisineImage,
  type Restaurant,
  type UserProfile,
} from '../types.ts';

interface CatalogViewProps {
  profile: UserProfile;
  restaurants: Restaurant[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  cityFilter: string;
  cuisineFilter: string;
  openOnly: boolean;
  onSearchChange: (q: string) => void;
  onCityChange: (city: string) => void;
  onCuisineChange: (cuisine: string) => void;
  onOpenOnlyChange: (openOnly: boolean) => void;
  onResetFilters: () => void;
  onRetry: () => void;
  onSelectRestaurant: (restaurantId: string) => void;
  onOpenGenie: () => void;
}

export function CatalogView({
  profile,
  restaurants,
  loading,
  error,
  searchQuery,
  cityFilter,
  cuisineFilter,
  openOnly,
  onSearchChange,
  onCityChange,
  onCuisineChange,
  onOpenOnlyChange,
  onResetFilters,
  onRetry,
  onSelectRestaurant,
  onOpenGenie,
}: CatalogViewProps) {
  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    cityFilter !== profile.city ||
    cuisineFilter !== 'all' ||
    !openOnly;

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E2DC]">
        <div>
          <p className="text-xs font-medium text-[#66605A] mb-1.5 tabular-nums">
            {profile.diet.toUpperCase()} · Max {formatInr(profile.budget, { allowZero: false })}
            {profile.allergens.length > 0
              ? ` · Excludes ${profile.allergens.join(', ')}`
              : ' · No allergen exclusions'}
          </p>
          <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-[#1B1917]">
            Restaurants in {cityFilter === 'all' ? 'All Cities' : cityFilter}
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenGenie}
          className="self-start md:self-auto rounded-lg border border-[#D8D3CA] bg-white px-4 py-2.5 text-sm font-medium text-[#1B1917] hover:bg-[#F3F0EB] transition-colors whitespace-nowrap shrink-0"
        >
          Ask Genie for a meal
        </button>
      </div>

      {/* Search and filter toolbar */}
      <div className="py-5 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
          <label className="relative flex-1 min-w-0">
            <span className="sr-only">Search restaurants or cuisines</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#66605A]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by restaurant name, cuisine, or style"
              className="w-full rounded-lg border border-[#D8D3CA] bg-white pl-9 pr-9 py-2.5 text-sm text-[#1B1917] placeholder:text-[#78716C]"
            />
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#66605A] hover:bg-[#F3F0EB] hover:text-[#1B1917]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-sm flex-1 sm:flex-none">
              <SlidersHorizontal className="h-4 w-4 text-[#66605A] hidden sm:block shrink-0" />
              <span className="sr-only">City</span>
              <select
                value={cityFilter}
                onChange={(e) => onCityChange(e.target.value)}
                className="w-full sm:w-auto rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
              >
                <option value="all">All cities</option>
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex-1 sm:flex-none">
              <span className="sr-only">Cuisine</span>
              <select
                value={cuisineFilter}
                onChange={(e) => onCuisineChange(e.target.value)}
                className="w-full sm:w-auto rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
              >
                <option value="all">All cuisines</option>
                {CUISINES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 rounded-lg border border-[#E6E2DC] bg-white px-3 py-2.5 text-sm text-[#1B1917] cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => onOpenOnlyChange(e.target.checked)}
                className="h-4 w-4 accent-[#C2410C]"
              />
              <span>Open now</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66605A]">
          <p className="tabular-nums">
            {loading
              ? 'Loading restaurants...'
              : `${restaurants.length} ${restaurants.length === 1 ? 'restaurant' : 'restaurants'} shown`}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 font-medium text-[#9A3412] hover:text-[#C2410C] underline underline-offset-2"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading ? (
        <div
          aria-busy="true"
          aria-label="Loading restaurants"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 py-2"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#E6E2DC] bg-white overflow-hidden animate-pulse flex flex-col"
            >
              <div className="aspect-[16/10] bg-[#ECE8E1]" />
              <div className="p-4 space-y-3 flex-1">
                <div className="flex justify-between gap-3">
                  <div className="h-3.5 w-1/2 bg-[#ECE8E1] rounded" />
                  <div className="h-5 w-12 bg-[#ECE8E1] rounded" />
                </div>
                <div className="h-5 w-3/4 bg-[#ECE8E1] rounded" />
                <div className="h-3 w-full bg-[#F3F0EB] rounded" />
                <div className="pt-3 border-t border-[#F3F0EB] flex justify-between gap-2">
                  <div className="h-4 w-24 bg-[#ECE8E1] rounded" />
                  <div className="h-4 w-16 bg-[#ECE8E1] rounded" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-xl border border-[#E6E2DC] bg-white p-10 sm:p-12 text-center">
          <Utensils className="mx-auto h-6 w-6 text-[#66605A] mb-3" />
          <h2 className="font-display text-lg font-semibold text-[#1B1917]">
            No restaurants matched
          </h2>
          <p className="mt-1 text-sm text-[#66605A] max-w-md mx-auto">
            Try broadening your search, switching cities, or turning off “Open now” to browse closed venues.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {restaurants.map((rest) => {
            const dishPriceRange = formatPriceRange(rest.min_dish_price, rest.max_dish_price);
            const band = formatPriceBand(rest.price_band);
            const ratingValue =
              typeof rest.rating === 'number' && Number.isFinite(rest.rating)
                ? rest.rating.toFixed(1)
                : '—';

            return (
              <button
                key={rest.id}
                type="button"
                data-testid="restaurant-card"
                onClick={() => onSelectRestaurant(rest.id)}
                className="group text-left rounded-xl border border-[#E6E2DC] bg-white overflow-hidden transition-all duration-150 hover:border-[#C2410C]/50 hover:shadow-md flex flex-col min-w-0"
              >
                <div className="relative aspect-[16/10] w-full bg-[#ECE8E1] overflow-hidden">
                  <img
                    src={getCuisineImage(rest.cuisine, rest.name)}
                    alt={`${rest.name} — ${rest.cuisine}`}
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover object-center transition-transform duration-200 group-hover:scale-[1.03] ${
                      !rest.is_open ? 'grayscale opacity-70' : ''
                    }`}
                  />
                  {!rest.is_open && (
                    <div className="absolute inset-0 bg-black/45 flex items-end p-3">
                      <span className="text-xs font-semibold text-white bg-black/75 px-2.5 py-1 rounded">
                        Closed · Ordering paused
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col gap-2 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <span className="text-xs font-medium text-[#66605A] truncate">
                      {rest.cuisine} · {rest.city}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#FFF4EE] px-2 py-0.5 text-xs font-mono font-semibold tabular-nums text-[#9A3412] shrink-0">
                      <span>{ratingValue}</span>
                      <Star className="h-3 w-3 fill-[#C2410C] text-[#C2410C]" aria-hidden="true" />
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-bold leading-snug text-[#1B1917] group-hover:text-[#C2410C] transition-colors line-clamp-1">
                    {rest.name}
                  </h2>

                  {rest.description && (
                    <p className="text-xs text-[#66605A] line-clamp-1 leading-relaxed">
                      {rest.description}
                    </p>
                  )}

                  {/* Delivery metadata */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#66605A] font-mono tabular-nums pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {rest.is_open
                          ? `~${rest.estimated_eta_minutes ?? 30} min`
                          : rest.open_hours}
                      </span>
                    </span>
                    {typeof rest.distance_km === 'number' && Number.isFinite(rest.distance_km) && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{rest.distance_km.toFixed(1)} km</span>
                      </span>
                    )}
                  </div>

                  {/* High-contrast, aligned price footer */}
                  <div className="mt-auto pt-3 border-t border-[#F0ECE6] flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0" data-testid="restaurant-price">
                      {dishPriceRange ? (
                        <div className="flex flex-col">
                          <span className="text-sm font-mono font-bold tabular-nums text-[#1B1917] whitespace-nowrap">
                            {dishPriceRange}
                          </span>
                          <span className="text-[11px] text-[#66605A] whitespace-nowrap">
                            Menu dish range
                          </span>
                        </div>
                      ) : band.valid ? (
                        <div className="flex flex-col">
                          <span className="text-sm font-mono font-bold tabular-nums text-[#1B1917] whitespace-nowrap">
                            {band.symbols} · <span className="font-sans font-semibold">{band.label}</span>
                          </span>
                          <span className="text-[11px] text-[#66605A] whitespace-nowrap">
                            Open menu for dish prices
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-[#66605A] whitespace-nowrap">
                          {band.label}
                        </span>
                      )}
                    </div>

                    {dishPriceRange && band.valid && (
                      <span className="shrink-0 rounded-md border border-[#E6E2DC] bg-[#FAF9F7] px-2 py-1 text-xs font-mono font-semibold text-[#1B1917] whitespace-nowrap">
                        {band.symbols}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
