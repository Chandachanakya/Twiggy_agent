import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ALLERGEN_OPTIONS, CITIES, HERO_IMAGE, type DietType } from '../types.ts';
import { signInWithEmail, signInWithGoogle, signUpWithEmail } from '../lib/firebase.ts';

interface AuthGateProps {
  onStartEvalSession: (config: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number;
  }) => Promise<void>;
  onFirebaseAuthSuccess: () => Promise<void>;
}

export function AuthGate({ onStartEvalSession, onFirebaseAuthSuccess }: AuthGateProps) {
  const [mode, setMode] = useState<'session' | 'account'>('session');
  const [isSignUp, setIsSignUp] = useState(false);

  // Dietary session fields (backed by POST /api/eval/token)
  const [diet, setDiet] = useState<DietType>('veg');
  const [city, setCity] = useState<string>('Bengaluru');
  const [budget, setBudget] = useState<string>('500');
  const [allergens, setAllergens] = useState<string[]>(['peanut']);

  // Firebase Email/Password fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (value: string) => {
    setAllergens((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const handleEvalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numericBudget = Number(budget);
    if (!Number.isFinite(numericBudget) || numericBudget < 100) {
      setError('Enter a budget of at least ₹100.');
      return;
    }
    setBusy(true);
    try {
      await onStartEvalSession({ diet, allergens, city, budget: numericBudget });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start session.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      await onFirebaseAuthSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || password.length < 6) {
      setError('Provide a valid email and a password of at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      if (isSignUp) {
        await signUpWithEmail(email.trim(), password);
      } else {
        await signInWithEmail(email.trim(), password);
      }
      await onFirebaseAuthSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Enable Email/Password in Firebase Console if needed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-6 py-10 lg:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#C2410C] mb-3">
              Curated Indian delivery across 6 cities
            </p>
            <h1
              className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-[#1B1917] leading-[1.08]"
              style={{ textWrap: 'balance' }}
            >
              Order safely within your diet, allergens, and budget.
            </h1>
            <p className="mt-4 text-base text-[#66605A] max-w-xl leading-relaxed">
              Every dish from 120 restaurants and 3,000 menu items is checked on the server before it
              ever reaches your cart. Ask Genie in plain language, preview the exact bill, and confirm
              before placing an order.
            </p>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-[#E6E2DC] bg-[#ECE8E1] aspect-[16/10]">
            <img
              src={HERO_IMAGE}
              alt="Modern Indian dining spread featuring masala dosa and saffron biryani"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent p-5">
              <div className="flex items-center gap-2 text-xs text-white/95">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Single-use order confirmations · Closed-restaurant protection</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 flex flex-col">
          <div className="rounded-xl border border-[#E6E2DC] bg-white p-6 lg:p-8 flex-1 flex flex-col">
            <div
              role="tablist"
              aria-label="Sign in mode"
              className="grid grid-cols-2 gap-1 p-1 bg-[#F3F0EB] rounded-lg mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'session'}
                onClick={() => {
                  setMode('session');
                  setError(null);
                }}
                className={`py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'session'
                    ? 'bg-white text-[#1B1917] shadow-sm'
                    : 'text-[#66605A] hover:text-[#1B1917]'
                }`}
              >
                Quick Dietary Session
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'account'}
                onClick={() => {
                  setMode('account');
                  setError(null);
                }}
                className={`py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'account'
                    ? 'bg-white text-[#1B1917] shadow-sm'
                    : 'text-[#66605A] hover:text-[#1B1917]'
                }`}
              >
                Account Sign In
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {error}
              </div>
            )}

            {mode === 'session' ? (
              <form onSubmit={handleEvalSubmit} className="space-y-5 flex-1 flex flex-col">
                <p className="text-sm text-[#66605A]">
                  Set your dining constraints to start browsing immediately with a fresh isolated
                  session.
                </p>

                <div className="grid grid-cols-2 gap-4">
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
                    Order Budget (INR)
                  </span>
                  <input
                    type="number"
                    min={100}
                    max={100000}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-[#1B1917]"
                    required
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
                          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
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

                <div className="pt-2 mt-auto">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-[#C2410C] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:opacity-60"
                  >
                    {busy ? 'Starting session...' : 'Start Ordering'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5 flex-1 flex flex-col">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={busy}
                  className="w-full rounded-lg border border-[#D8D3CA] bg-white px-4 py-2.5 text-sm font-semibold text-[#1B1917] transition-colors hover:bg-[#FAF9F7] disabled:opacity-60"
                >
                  Continue with Google
                </button>

                <div className="flex items-center gap-3 text-xs text-[#66605A]">
                  <span className="h-px flex-1 bg-[#E6E2DC]" />
                  <span>or use email</span>
                  <span className="h-px flex-1 bg-[#E6E2DC]" />
                </div>

                <form onSubmit={handleEmailAuth} className="space-y-4">
                  <label className="block">
                    <span className="block text-xs font-medium text-[#1B1917] mb-1.5">Email</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
                      required
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#1B1917] mb-1.5">Password</span>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full rounded-lg border border-[#D8D3CA] bg-white px-3 py-2.5 text-sm text-[#1B1917]"
                      required
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-[#C2410C] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:opacity-60"
                  >
                    {busy ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => setIsSignUp((v) => !v)}
                  className="text-xs font-medium text-[#66605A] hover:text-[#1B1917] underline underline-offset-4 self-start"
                >
                  {isSignUp ? 'Already have an account? Sign in' : 'New here? Create an account'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
