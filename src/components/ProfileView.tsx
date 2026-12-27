import { useEffect, useState } from 'react';
import { ALLERGEN_OPTIONS, CITIES, type DietType, type UserProfile } from '../types.ts';
import { McpConnectionPanel } from './McpConnectionPanel.tsx';

interface ProfileViewProps {
  profile: UserProfile;
  busy: boolean;
  mcpToken: string | null;
  onGenerateMcpToken: () => Promise<string>;
  onSave: (patch: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number;
    default_address_line?: string;
    default_postal_code?: string;
  }) => Promise<void>;
  onSignOut: () => void;
}

export function ProfileView({
  profile,
  busy,
  mcpToken,
  onGenerateMcpToken,
  onSave,
  onSignOut,
}: ProfileViewProps) {
  const [diet, setDiet] = useState<DietType>(profile.diet);
  const [city, setCity] = useState(profile.city);
  const [budget, setBudget] = useState(String(profile.budget));
  const [allergens, setAllergens] = useState<string[]>(profile.allergens);
  const [addressLine, setAddressLine] = useState(profile.default_address_line ?? '');
  const [postalCode, setPostalCode] = useState(profile.default_postal_code ?? '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDiet(profile.diet);
    setCity(profile.city);
    setBudget(String(profile.budget));
    setAllergens(profile.allergens);
    setAddressLine(profile.default_address_line ?? '');
    setPostalCode(profile.default_postal_code ?? '');
  }, [profile]);

  const toggleAllergen = (value: string) => {
    setAllergens((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(false);
    await onSave({
      diet,
      allergens,
      city,
      budget: Number(budget),
      default_address_line: addressLine,
      default_postal_code: postalCode,
    });
    setSavedNotice(true);
  };

  return (
    <section className="mx-auto max-w-3xl px-6 py-8">
      <div className="pb-6 border-b border-[#E6E2DC] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1917]">
            Dietary Profile
          </h1>
          <p className="mt-1 text-sm text-[#66605A] break-all">
            {profile.display_name ?? 'Diner'} · {profile.email ?? 'Session account'}
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="self-start sm:self-auto rounded-lg border border-[#D8D3CA] bg-white px-4 py-2 text-xs font-semibold text-[#1B1917] hover:bg-[#F3F0EB] whitespace-nowrap shrink-0"
        >
          Sign Out
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 rounded-xl border border-[#E6E2DC] bg-white p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-[#1B1917] mb-1.5">Diet</span>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value as DietType)}
              className="w-full rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
            >
              <option value="veg">Vegetarian</option>
              <option value="jain">Jain</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="nonveg">Non-vegetarian</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[#1B1917] mb-1.5">City</span>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="block text-xs font-medium text-[#1B1917] mb-1.5">
            Max Order Budget (INR)
          </span>
          <input
            type="number"
            min={100}
            max={100000}
            step={50}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className="w-full rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-[#1B1917]"
          />
        </label>

        <div>
          <span className="block text-xs font-medium text-[#1B1917] mb-2">
            Allergens to Exclude
          </span>
          <div className="flex flex-wrap gap-2">
            {ALLERGEN_OPTIONS.map((item) => {
              const active = allergens.includes(item.value);
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => toggleAllergen(item.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                    active
                      ? 'border-[#C2410C] bg-[#FFF4EE] text-[#9A3412]'
                      : 'border-[#E6E2DC] bg-[#FAF9F7] text-[#66605A] hover:text-[#1B1917]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#E6E2DC]">
          <label className="block sm:col-span-2">
            <span className="block text-xs font-medium text-[#1B1917] mb-1.5">
              Default Delivery Address
            </span>
            <input
              type="text"
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="Street, apartment, or landmark"
              className="w-full rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-[#1B1917] mb-1.5">Postal Code</span>
            <input
              type="text"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="560001"
              className="w-full rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-[#1B1917]"
            />
          </label>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#C2410C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9A3412] disabled:opacity-60"
          >
            {busy ? 'Saving...' : 'Save Preferences'}
          </button>
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-700">Preferences saved</span>
          )}
        </div>
      </form>

      <McpConnectionPanel
        profile={profile}
        mcpToken={mcpToken}
        onGenerateToken={onGenerateMcpToken}
      />
    </section>
  );
}
