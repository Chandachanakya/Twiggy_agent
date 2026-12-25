import { Search, SlidersHorizontal, Utensils } from 'lucide-react';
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
  onSelectRestaurant,
  onOpenGenie,
}: CatalogViewProps) {
  return (
    <section className="mx-auto max-w-6xl px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E2DC]">
        <div>
          <p className="text-xs font-medium text-[#66605A] mb-1.5">
            {profile.diet.toUpperCase()} · Max ₹{profile.budget}
            {profile.allergens.length > 0 ? ` · Excludes ${profile.allergens.join(', ')}` : ' · No allergen exclusions'}
          </p>
          <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-[#1B1917]">
            Restaurants in {cityFilter === 'all' ? 'All Cities' : cityFilter}
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenGenie}
          className="self-start md:self-auto rounded-lg border border-[#D8D3CA] bg-white px-4 py-2 text-sm font-medium text-[#1B1917] hover:bg-[#F3F0EB] transition-colors whitespace-nowrap shrink-0"
        >
          Ask Genie for a meal
        </button>
      </div>

      {/* Filter toolbar */}
      <div className="py-5 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search restaurants or cuisines</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#66605A]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name, cuisine, or dish style"
            className="w-full rounded-lg border border-[#D8D3CA] bg-white pl-9 pr-3 py-2.5 text-sm text-[#1B1917]"
          />
        </label>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <SlidersHorizontal className="h-4 w-4 text-[#66605A] hidden sm:block" />
            <span className="sr-only">City</span>
            <select
              value={cityFilter}
              onChange={(e) => onCityChange(e.target.value)}
              className="rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
            >
              <option value="all">All cities</option>
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="sr-only">Cuisine</span>
            <select
              value={cuisineFilter}
              onChange={(e) => onCuisineChange(e.target.value)}
              className="rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
            >
              <option value="all">All cuisines</option>
              {CUISINES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-sm text-[#1B1917] px-2 cursor-pointer whitespace-nowrap shrink-0">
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

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 py-4">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="rounded-xl border border-[#E6E2DC] bg-white overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-[#ECE8E1]" />
              <div className="p-4 space-y-2.5">
                <div className="h-4 w-2/3 bg-[#ECE8E1] rounded" />
                <div className="h-3 w-1/2 bg-[#F3F0EB] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="rounded-xl border border-[#E6E2DC] bg-white p-12 text-center">
          <Utensils className="mx-auto h-6 w-6 text-[#66605A] mb-3" />
          <h2 className="font-display text-lg font-semibold text-[#1B1917]">No restaurants matched</h2>
          <p className="mt-1 text-sm text-[#66605A]">
            Try broadening your search, switching cities, or showing closed venues.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {restaurants.map((rest) => (
            <button
              key={rest.id}
              type="button"
              onClick={() => onSelectRestaurant(rest.id)}
              className="group text-left rounded-xl border border-[#E6E2DC] bg-white overflow-hidden transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-sm flex flex-col"
            >
              <div className="relative aspect-[4/3] w-full bg-[#ECE8E1] overflow-hidden">
                <img
                  src={getCuisineImage(rest.cuisine, rest.name)}
                  alt={`${rest.name} — ${rest.cuisine}`}
                  referrerPolicy="no-referrer"
                  className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03] ${
                    rest.id.charCodeAt(rest.id.length - 1) % 3 === 0
                      ? 'object-center'
                      : rest.id.charCodeAt(rest.id.length - 1) % 3 === 1
                        ? 'object-left'
                        : 'object-right'
                  } ${!rest.is_open ? 'grayscale opacity-70' : ''}`}
                />
                {!rest.is_open && (
                  <div className="absolute inset-0 bg-black/40 flex items-end p-3">
                    <span className="text-xs font-medium text-white bg-black/70 px-2.5 py-1 rounded">
                      Closed · Ordering disabled
                    </span>
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-[#66605A] truncate">
                    {rest.cuisine} · {rest.city}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#1B1917] shrink-0">
                    {rest.rating.toFixed(1)} ★
                  </span>
                </div>

                <h2 className="font-display text-lg font-semibold text-[#1B1917] group-hover:text-[#C2410C] transition-colors">
                  {rest.name}
                </h2>

                <div className="mt-auto pt-2 flex items-center justify-between text-xs text-[#66605A] font-mono tabular-nums">
                  <span>
                    {rest.is_open ? `~${rest.estimated_eta_minutes ?? 30} min` : rest.open_hours}
                  </span>
                  <span>{'₹'.repeat(Math.max(1, Math.min(4, rest.price_band)))}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
