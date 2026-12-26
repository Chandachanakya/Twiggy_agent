import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ShoppingBag } from 'lucide-react';
import { AuthGate } from './components/AuthGate.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { GenieView } from './components/GenieView.tsx';
import { MenuView } from './components/MenuView.tsx';
import { OrdersView } from './components/OrdersView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import {
  apiRequest,
  clearSessionTokens,
  getEvalToken,
  getMcpToken,
  requestEvalToken,
} from './lib/api.ts';
import { auth, logOutFirebase } from './lib/firebase.ts';
import type {
  CartView,
  ChatTurn,
  DietType,
  Dish,
  OrderPreview,
  OrderRecord,
  Restaurant,
  UserProfile,
} from './types.ts';

type ActiveView = 'discover' | 'menu' | 'genie' | 'orders' | 'profile';

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [view, setView] = useState<ActiveView>('discover');

  // Catalog & filters
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState('Bengaluru');
  const [cuisineFilter, setCuisineFilter] = useState('all');
  const [openOnly, setOpenOnly] = useState(true);

  // Menu state
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [menuRestaurant, setMenuRestaurant] = useState<Restaurant | null>(null);
  const [menuDishes, setMenuDishes] = useState<Dish[]>([]);
  const [totalMenuItems, setTotalMenuItems] = useState(0);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [showRestricted, setShowRestricted] = useState(false);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);

  // Cart & Preview
  const [cart, setCart] = useState<CartView | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);
  const [preview, setPreview] = useState<OrderPreview | null>(null);

  // Orders
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Genie chat
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [genieBusy, setGenieBusy] = useState(false);
  const [genieError, setGenieError] = useState<string | null>(null);

  // Profile saving, in-memory MCP token & toast
  const [profileBusy, setProfileBusy] = useState(false);
  const [mcpToken, setMcpToken] = useState<string | null>(() => getMcpToken());
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  const hydrateSession = useCallback(async () => {
    const me = await apiRequest<{ profile: UserProfile }>('/api/me');
    setCatalogLoading(true);
    setProfile(me.profile);
    setCityFilter(me.profile.city);
    const cartData = await apiRequest<CartView>('/api/cart');
    setCart(cartData);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user && !getEvalToken()) {
        try {
          await hydrateSession();
        } catch (err) {
          console.error('Failed to hydrate Firebase session:', err);
          setProfile(null);
        }
      }
      setAuthChecking(false);
    });
    return () => unsub();
  }, [hydrateSession]);

  const loadRestaurants = useCallback(async () => {
    if (!profile) return;
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const qs = new URLSearchParams();
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      if (cityFilter) qs.set('city', cityFilter);
      if (cuisineFilter !== 'all') qs.set('cuisine', cuisineFilter);
      qs.set('open_only', String(openOnly));
      qs.set('limit', '40');
      const data = await apiRequest<{ restaurants: Restaurant[] }>(`/api/restaurants?${qs.toString()}`);
      setRestaurants(data.restaurants);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to load restaurants.');
    } finally {
      setCatalogLoading(false);
    }
  }, [profile, searchQuery, cityFilter, cuisineFilter, openOnly]);

  useEffect(() => {
    if (!profile || view !== 'discover') return;
    if (!searchQuery.trim()) {
      void loadRestaurants();
      return;
    }
    setCatalogLoading(true);
    const timer = window.setTimeout(() => {
      void loadRestaurants();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [profile, view, searchQuery, loadRestaurants]);

  const loadMenu = useCallback(async (restId: string, includeRestricted: boolean) => {
    setMenuLoading(true);
    setMenuError(null);
    try {
      const data = await apiRequest<{
        restaurant: Restaurant;
        dishes: Dish[];
        total_menu_items: number;
      }>(`/api/restaurants/${encodeURIComponent(restId)}/menu?include_restricted=${String(includeRestricted)}`);
      setMenuRestaurant(data.restaurant);
      setMenuDishes(data.dishes);
      setTotalMenuItems(data.total_menu_items);
    } catch (err) {
      setMenuError(err instanceof Error ? err.message : 'Unable to load menu.');
    } finally {
      setMenuLoading(false);
    }
  }, []);

  useEffect(() => {
    if (profile && view === 'menu' && selectedRestaurantId) {
      void loadMenu(selectedRestaurantId, showRestricted);
    }
  }, [profile, view, selectedRestaurantId, showRestricted, loadMenu]);

  const loadOrders = useCallback(async () => {
    if (!profile) return;
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const data = await apiRequest<{ orders: OrderRecord[] }>('/api/orders');
      setOrders(data.orders);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setOrdersLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    if (profile && view === 'orders') {
      void loadOrders();
    }
  }, [profile, view, loadOrders]);

  const refreshCart = useCallback(async () => {
    if (!profile) return;
    const data = await apiRequest<CartView>('/api/cart');
    setCart(data);
  }, [profile]);

  const handleStartEvalSession = async (config: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number;
  }) => {
    const token = await requestEvalToken(config, { activateAsSession: true });
    setMcpToken(token);
    await hydrateSession();
    setView('discover');
  };

  const handleGenerateMcpToken = async (): Promise<string> => {
    if (!profile) {
      throw new Error('Sign in before generating an MCP token.');
    }
    const config = {
      diet: profile.diet,
      allergens: profile.allergens,
      city: profile.city,
      budget: profile.budget,
    };
    const isEvalSession = profile.user_type === 'eval';
    const token = await requestEvalToken(config, { activateAsSession: isEvalSession });
    setMcpToken(token);
    if (isEvalSession) {
      await hydrateSession();
      showToast('Issued replacement session & MCP token');
    } else {
      showToast('Issued isolated MCP evaluation token');
    }
    return token;
  };

  const handleFirebaseAuthSuccess = async () => {
    clearSessionTokens();
    setMcpToken(null);
    await hydrateSession();
    setView('discover');
  };

  const handleSignOut = async () => {
    clearSessionTokens();
    setMcpToken(null);
    if (auth.currentUser) {
      await logOutFirebase();
    }
    setProfile(null);
    setCart(null);
    setPreview(null);
    setTurns([]);
    setOrders([]);
    setCartOpen(false);
    setView('discover');
  };

  const handleAddDish = async (dishId: string) => {
    setAddingDishId(dishId);
    setMenuError(null);
    setCartError(null);
    try {
      const res = await apiRequest<{ cart: CartView }>('/api/cart/items', {
        method: 'POST',
        body: { dish_id: dishId, quantity: 1 },
      });
      setCart(res.cart);
      setPreview(null);
      showToast('Added to cart');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to add item.';
      setMenuError(msg);
      showToast(msg);
    } finally {
      setAddingDishId(null);
    }
  };

  const handleUpdateCartQuantity = async (dishId: string, quantity: number) => {
    setCartBusy(true);
    setCartError(null);
    try {
      const res = await apiRequest<{ cart: CartView }>(`/api/cart/items/${encodeURIComponent(dishId)}`, {
        method: 'PATCH',
        body: { quantity },
      });
      setCart(res.cart);
      setPreview(null);
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'Unable to update quantity.');
    } finally {
      setCartBusy(false);
    }
  };

  const handleClearCart = async () => {
    setCartBusy(true);
    setCartError(null);
    try {
      const res = await apiRequest<{ cart: CartView }>('/api/cart', { method: 'DELETE' });
      setCart(res.cart);
      setPreview(null);
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'Unable to clear cart.');
    } finally {
      setCartBusy(false);
    }
  };

  const handlePreviewOrder = async () => {
    setCartBusy(true);
    setCartError(null);
    try {
      const data = await apiRequest<OrderPreview>('/api/orders/preview', {
        method: 'POST',
        body: {},
      });
      setPreview(data);
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'Unable to preview order.');
    } finally {
      setCartBusy(false);
    }
  };

  const handlePlaceOrder = async (confirmationId: string, highValueConfirmed: boolean) => {
    setCartBusy(true);
    setCartError(null);
    try {
      const placed = await apiRequest<{ order_id: string }>('/api/orders', {
        method: 'POST',
        body: {
          confirmation_id: confirmationId,
          user_confirmed: true,
          high_value_confirmed: highValueConfirmed,
        },
      });
      setPreview(null);
      setCartOpen(false);
      await refreshCart();
      setView('orders');
      await loadOrders();
      showToast(`Order ${placed.order_id} confirmed`);
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setCartBusy(false);
    }
  };

  const handleAdvanceOrder = async (orderId: string) => {
    setBusyOrderId(orderId);
    setOrdersError(null);
    try {
      await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/advance`, { method: 'POST' });
      await loadOrders();
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Unable to advance order.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setBusyOrderId(orderId);
    setOrdersError(null);
    try {
      await apiRequest(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by user' },
      });
      await loadOrders();
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleSendGenie = async (message: string) => {
    setGenieError(null);
    const nextHistory = turns.map((t) => ({ role: t.role, content: t.content }));
    setTurns((prev) => [...prev, { role: 'user', content: message }]);
    setGenieBusy(true);
    try {
      const res = await apiRequest<{
        reply: string;
        tool_calls: ChatTurn['tool_calls'];
        preview?: OrderPreview | null;
      }>('/api/genie/chat', {
        method: 'POST',
        body: { message, history: nextHistory },
      });
      setTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          tool_calls: res.tool_calls,
          preview: res.preview ?? null,
        },
      ]);
      if (res.preview) {
        setPreview(res.preview);
      }
      await refreshCart();
    } catch (err) {
      setGenieError(err instanceof Error ? err.message : 'Unable to reach Genie.');
    } finally {
      setGenieBusy(false);
    }
  };

  const handleSaveProfile = async (patch: {
    diet: DietType;
    allergens: string[];
    city: string;
    budget: number;
    default_address_line?: string;
    default_postal_code?: string;
  }) => {
    setProfileBusy(true);
    try {
      const res = await apiRequest<{ profile: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: patch,
      });
      setProfile(res.profile);
      setCityFilter(res.profile.city);
      await refreshCart();
    } finally {
      setProfileBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#1B1917] flex flex-col">
      {/* Strict 3-zone top navigation bar */}
      <header className="sticky top-0 z-40 bg-[#FAF9F7]/95 backdrop-blur border-b border-[#E6E2DC]">
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setView('discover')}
            className="font-display text-lg font-bold tracking-tight text-[#1B1917] whitespace-nowrap shrink-0"
          >
            Twiggy Genie
          </button>

          {profile ? (
            <nav aria-label="Primary" className="hidden sm:flex items-center gap-6 text-sm font-medium text-[#66605A]">
              {(
                [
                  ['discover', 'Discover'],
                  ['genie', 'Genie'],
                  ['orders', 'Orders'],
                  ['profile', 'Profile'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setView(key)}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#1B1917] ${
                    view === key ? 'text-[#1B1917] underline underline-offset-8 decoration-[#C2410C] decoration-2' : ''
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-3 shrink-0">
            {profile ? (
              <button
                type="button"
                onClick={() => {
                  setCartError(null);
                  setCartOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9A3412] transition-colors whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>
                  Cart{cart && cart.item_count > 0 ? ` (${cart.item_count})` : ''}
                </span>
              </button>
            ) : (
              <span className="text-xs font-medium text-[#66605A] whitespace-nowrap shrink-0">
                Sign in below
              </span>
            )}
          </div>
        </div>

        {/* Compact mobile navigation row when authenticated */}
        {profile && (
          <nav
            aria-label="Mobile navigation"
            className="sm:hidden flex items-center justify-around border-t border-[#E6E2DC] px-2 py-2 text-xs font-medium text-[#66605A]"
          >
            {(
              [
                ['discover', 'Discover'],
                ['genie', 'Genie'],
                ['orders', 'Orders'],
                ['profile', 'Profile'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={`px-3 py-1 rounded-md whitespace-nowrap ${
                  view === key ? 'bg-[#FFF4EE] text-[#9A3412]' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <div className="flex-1">
        {authChecking ? (
          <div className="mx-auto max-w-6xl px-6 py-20 text-center text-sm text-[#66605A]">
            Loading Twiggy Genie...
          </div>
        ) : !profile ? (
          <AuthGate
            onStartEvalSession={handleStartEvalSession}
            onFirebaseAuthSuccess={handleFirebaseAuthSuccess}
          />
        ) : view === 'discover' ? (
          <CatalogView
            profile={profile}
            restaurants={restaurants}
            loading={catalogLoading}
            error={catalogError}
            searchQuery={searchQuery}
            cityFilter={cityFilter}
            cuisineFilter={cuisineFilter}
            openOnly={openOnly}
            onSearchChange={setSearchQuery}
            onCityChange={setCityFilter}
            onCuisineChange={setCuisineFilter}
            onOpenOnlyChange={setOpenOnly}
            onResetFilters={() => {
              setSearchQuery('');
              setCityFilter(profile.city);
              setCuisineFilter('all');
              setOpenOnly(true);
            }}
            onRetry={() => void loadRestaurants()}
            onSelectRestaurant={(id) => {
              setSelectedRestaurantId(id);
              setView('menu');
            }}
            onOpenGenie={() => setView('genie')}
          />
        ) : view === 'menu' ? (
          <MenuView
            restaurant={menuRestaurant}
            dishes={menuDishes}
            totalMenuItems={totalMenuItems}
            cart={cart}
            loading={menuLoading}
            error={menuError}
            showRestricted={showRestricted}
            addingDishId={addingDishId}
            onToggleRestricted={setShowRestricted}
            onBack={() => setView('discover')}
            onRetry={() => {
              if (selectedRestaurantId) {
                void loadMenu(selectedRestaurantId, showRestricted);
              }
            }}
            onAddDish={handleAddDish}
          />
        ) : view === 'genie' ? (
          <GenieView
            profile={profile}
            turns={turns}
            busy={genieBusy}
            error={genieError}
            onSendMessage={handleSendGenie}
            onReviewPreview={(p) => {
              setPreview(p);
              setCartOpen(true);
            }}
          />
        ) : view === 'orders' ? (
          <OrdersView
            orders={orders}
            loading={ordersLoading}
            error={ordersError}
            busyOrderId={busyOrderId}
            onRetry={() => void loadOrders()}
            onAdvanceOrder={handleAdvanceOrder}
            onCancelOrder={handleCancelOrder}
          />
        ) : (
          <ProfileView
            profile={profile}
            busy={profileBusy}
            mcpToken={mcpToken}
            onGenerateMcpToken={handleGenerateMcpToken}
            onSave={handleSaveProfile}
            onSignOut={handleSignOut}
          />
        )}
      </div>

      <footer className="border-t border-[#E6E2DC] py-6 px-6 text-center text-xs text-[#66605A]">
        Twiggy Genie · Prices in INR · Dietary and allergen checks enforced on every order
      </footer>

      <CartDrawer
        open={cartOpen}
        cart={cart}
        preview={preview}
        busy={cartBusy}
        error={cartError}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQuantity}
        onClearCart={handleClearCart}
        onPreviewOrder={handlePreviewOrder}
        onPlaceOrder={handlePlaceOrder}
        onDismissPreview={() => setPreview(null)}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] w-max rounded-lg bg-[#1B1917] px-4 py-2.5 text-center text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
