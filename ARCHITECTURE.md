# Twiggy Genie Architecture

## System Overview

```text
React + TypeScript SPA (src/)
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
  • prior-preview guard                • api_tokens (SHA-256 hash only)
  • gemini-3.5-flash-lite (30s TO)     • restaurants (120) / dishes (3,000)
  • executeSharedTool() in-process     • carts / cart_items
                                       • confirmations (single-use)
                                       • orders / order_items
```

## Auth & Data Isolation

- **Regular users**: Firebase Web Authentication on the client; zero-IAM `adminAuth.verifyIdToken()` on the server. Existing Firestore Security Rules remain deployed and locked down; Firestore is not used for backend mutations on Starter Tier.
- **Evaluation users**: `POST /api/eval/token` creates a fresh user + profile + cart + SHA-256 hashed bearer token in PostgreSQL (`api_tokens`). Plaintext tokens (`tg_...`) are never stored.
- **Identity derivation**: Every REST route and MCP tool reads `req.authContext` derived strictly from the verified bearer token. Client- or LLM-supplied `user_id` values are never honored.

## Shared Ordering Engine & Safety Invariants

All mutations run inside PostgreSQL transactions in `server/services/commerceService.ts`:

1. **Menu & Cart Validation**: Blocks closed restaurants (`is_open: false`), diet violations (`veg`, `jain`, `eggetarian`), alias-normalized allergens (`peanuts` → `peanut`, `tree nuts` → `tree_nut`, etc.), mixed-restaurant carts, and projected totals exceeding profile budget.
2. **Confirmation Lifecycle**: `preview_order` snapshots cart hash, version, totals, ETA (Haversine + prep time), and delivery address into `confirmations` with a TTL (`CONFIRMATION_TTL_SECONDS`, default `300s`). Any cart edit bumps `carts.version` and marks pending confirmations `invalidated`.
3. **Atomic Order Placement**: `place_order` requires a valid `confirmation_id` (and `high_value_confirmed: true` when total `> ₹2,000`). Using `SELECT ... FOR UPDATE` row locks, it checks ownership, status (`consumed` → `CONFIRMATION_REPLAYED`, `invalidated` → `CONFIRMATION_INVALID`, expired → `CONFIRMATION_EXPIRED`), live cart hash/version/prices, live restaurant open status, and user profile compliance before atomically creating the order, marking the confirmation consumed, and clearing the cart.
4. **Order Lifecycle & Cancellation**: Supports `confirmed → preparing → out_for_delivery → delivered`, and permits cancellation only in `confirmed` or `preparing`.

## Production Packaging

- `npm run build` runs `vite build` (frontend → `dist/`) and `esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=dist-server/server.js`.
- `npm start` executes `node dist-server/server.js` with `vite` dynamically imported only when `NODE_ENV !== 'production'`, eliminating runtime dependencies on `tsx` and `vite`.

## Untrusted Data & Agent Guards

- Restaurant names, descriptions, and dish names are wrapped as untrusted catalog data and accompanied by explicit untrusted-data notices in tool responses and system instructions.
- `server/agent/ambiguity.ts` intercepts vague requests (`"something nice"`, `"surprise me"`) and reference-less edits (`"make it two"` with empty cart and no history) before calling Gemini.
- `runGenieTurn` blocks `place_order` in the same turn as `preview_order` or whenever no prior assistant preview (`cfm_...`) exists in conversation history.
- Model calls use a `30s` timeout and map upstream `429` errors to HTTP `429` (`RATE_LIMITED`) and timeouts to HTTP `504`.
