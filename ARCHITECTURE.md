# Twiggy Genie Architecture

## System Overview

```text
React + TypeScript SPA (src/) — Vercel (https://twiggy-agent.vercel.app/)
        │
        ├── REST API (/api/*) ───────────────┐
        │                                    ▼
External MCP Client / Inspector     shared commerceService.ts
        │                            (Drizzle ORM + PG txns)
        └── Streamable HTTP (/mcp) ──────────┤
                                             │
Gemini Genie Orchestrator                    ▼
(server/agent/genieOrchestrator.ts) ─► Cloud SQL PostgreSQL
  • ambiguity.ts guard                 • users / user_profiles
  • explicit confirmation guard        • api_tokens (SHA-256 hash only)
  • gemini-3.5-flash-lite (30s TO)     • restaurants (120 sample) / dishes (3,000 sample)
  • executeSharedTool() in-process     • carts / cart_items
                                       • confirmations (single-use)
                                       • orders / order_items
```

*Note: Restaurant and dish records are seeded from the challenge-provided sample benchmark dataset in `data/twiggy_genie_v1/` (not live merchant inventory).*

## Auth & Data Isolation

- **Regular users:** Firebase Web Authentication on the client; zero-IAM `adminAuth.verifyIdToken()` on the server.
- **Evaluation users:** `POST /api/eval/token` creates a fresh user, profile, cart, and SHA-256 hashed bearer token in PostgreSQL (`api_tokens`, with optional HMAC `EVAL_TOKEN_PEPPER`). Plaintext tokens (`tg_...`) are never stored in the database or browser storage.
- **Identity derivation:** Every REST route and MCP tool reads `req.authContext` derived strictly from the verified bearer token (`Authorization: Bearer <token>`, parsed case-insensitively). Client- or LLM-supplied `user_id` values are never honored.
- **CORS enforcement:** `server/middleware/corsConfig.ts` enforces exact normalized origin matching (`https://twiggy-agent.vercel.app`, `APP_URL`, and optional comma-separated `ALLOWED_ORIGINS`), disables credentials/wildcards, and allows loopback origins only when `NODE_ENV !== 'production'`.

## Shared Ordering Engine & Safety Invariants

All mutations run inside PostgreSQL transactions in `server/services/commerceService.ts`:

1. **Discover & Menu:** `GET /api/restaurants` aggregates real `min_dish_price`, `max_dish_price`, and `dish_count` bounds via a single grouped SQL query (no N+1). `GET /api/restaurants/:id/menu` annotates dishes against user diet (`veg`, `jain`, `eggetarian`, `nonveg`), alias-normalized allergens, and restaurant open status.
2. **Cart Validation:** Blocks closed restaurants (`is_open: false`), diet violations, allergen violations, mixed-restaurant carts, and projected totals exceeding profile budget. Any cart mutation bumps `carts.version` and marks pending confirmations `invalidated`.
3. **Confirmation Lifecycle:** `preview_order` snapshots `cart_version`, canonical SHA-256 `cart_hash`, unit prices, server-computed fees/GST/total, ETA (Haversine + prep time), and delivery address into `confirmations` with a TTL (`CONFIRMATION_TTL_SECONDS`, default `300s`).
4. **Atomic Order Placement:** `placeOrder()` requires **`user_confirmed === true`** (strict boolean) across `placeOrder()`, the MCP `place_order` tool schema (`required: ["confirmation_id", "user_confirmed"]`), and `POST /api/orders`. Omitted, `false`, and non-boolean values are rejected. Orders strictly above `₹2,000` also require `high_value_confirmed === true`. Using `SELECT ... FOR UPDATE` row locks, it checks ownership (`403 FORBIDDEN`), status (`consumed` → `409 CONFIRMATION_REPLAYED`, `invalidated` → `409 CONFIRMATION_INVALID`, expired → `410 CONFIRMATION_EXPIRED`), live cart hash/version/prices, live restaurant open status, and profile compliance before atomically creating the order, marking the confirmation consumed, and clearing the cart.
5. **Order Lifecycle & Cancellation:** Supports `confirmed → preparing → out_for_delivery → delivered`, and permits cancellation only in `confirmed` or `preparing` (scoped strictly to the owning user).

## Production Packaging

- `npm run build:client` runs `vite build` (frontend → `dist/`), used by Vercel (`vercel.json` rewrites `/api/:path*` and `/mcp` to the backend origin).
- `npm run build` runs `vite build` + `esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=dist-server/server.js`.
- `npm start` executes `node dist-server/server.js` with `vite` dynamically imported only when `NODE_ENV !== 'production'`.

## Untrusted Data & Agent Guards

- Restaurant names, descriptions, and dish names are sanitized, treated strictly as untrusted external data, and accompanied by explicit untrusted-data notices in tool responses and system instructions.
- `server/agent/ambiguity.ts` intercepts vague requests (`"something nice"`, `"surprise me"`) and reference-less edits (`"make it two"` with empty cart and no history) before calling Gemini.
- `isExplicitConfirmationMessage()` checks that the user's current turn explicitly affirms ordering without questions, negations, cancellations, or modification requests.
- `runGenieTurn()` blocks `place_order` whenever no prior assistant preview (`cfm_...`) exists in history, a preview was generated in the same turn, the current user message is not an explicit confirmation, or `callArgs.user_confirmed !== true`.
- Model calls use a `30s` timeout and map upstream `429` errors to HTTP `429` (`RATE_LIMITED`) and timeouts to HTTP `504`.
