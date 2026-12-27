# Twiggy Genie Architecture

## System Overview

```text
Browser (React 19 + TypeScript + Tailwind CSS 4, Vite 8 — src/)
   Hosted on Vercel: https://twiggy-agent.vercel.app/
   (vercel.json rewrites /api/* and /mcp to backend origin)
                           │
        ┌──────────────────┴──────────────────┐
        │                                     │
        ▼                                     ▼
Express Server (server.ts, Node.js, dist-server/server.js)
   Hosted on Google AI Studio: https://twiggy-genie-2490.ai.studio/
   Middleware: helmet → exact-origin corsConfig.ts → express.json(1mb)
   Auth: requireAuth (Firebase Admin ID token OR SHA-256 api_tokens lookup)
        │
        ├── REST API (/api/*) ───────────────┐
        │   (server/routes/apiRoutes.ts)     │
        │                                    │
External MCP Client / Inspector              │
        │                                    ▼
        └── POST /mcp (Stateless) ──► toolRegistry.ts (8 tools + Zod)
            (server/mcp/server.ts)           │
                                             ├──► commerceService.ts
Gemini Genie Orchestrator                    │    (PostgreSQL txns + FOR UPDATE)
(server/agent/genieOrchestrator.ts)          │
   • ambiguity.ts guard                      ▼
   • explicit confirmation guard      Cloud SQL PostgreSQL
   • gemini-3.5-flash-lite (30s TO)   (Drizzle ORM — src/db/schema.ts)
   • executeSharedTool() in-process   10 tables (see Data Model below)
```

*Note: Restaurant (`R001`–`R120`) and dish (`D0001`–`D3000`) records are seeded from the challenge-provided sample benchmark dataset in `data/twiggy_genie_v1/`. No payment gateway, live merchant inventory system, or external courier service is part of this architecture.*

## Architecture Trade-offs and Design Decisions

### Why React and Express are used
- **Trade-off:** Using a Vite React SPA served behind Express (with Vercel handling static SPA delivery + rewrites in production) keeps client interactivity fast while isolating all secrets, database access, MCP transport, and Gemini orchestration in a standard Node.js runtime.
- **Benefit:** Clean deployment split (`dist/` for Vercel via `npm run build:client`, `dist-server/server.js` for Cloud Run/AI Studio via `npm run build`) with zero dependency on `tsx` or `vite` in production (`npm start`).

### Why REST and MCP share the same commerce service
- **Decision:** Every REST endpoint, MCP tool, and Genie tool call delegates to `server/services/commerceService.ts`.
- **Benefit:** Eliminates policy drift between UI clicks, external MCP clients, and AI agent turns. Dietary rules, allergen filtering, budget caps, fee math, closed-restaurant blocking, and single-use order confirmation invariants are implemented exactly once.

### Why PostgreSQL and Drizzle are used
- **Decision:** Cloud SQL for PostgreSQL stores transactional commerce state using Drizzle ORM (`src/db/schema.ts`) and typed schema migrations (`drizzle-kit`).
- **Benefit:** Real relational foreign keys, unique indexes (`orders.confirmation_id`, `api_tokens.token_hash`, `cart_items(cart_id, dish_id)`), grouped SQL price-range aggregations without N+1 queries, and row-level locking (`SELECT ... FOR UPDATE`) prevent concurrent double-order race conditions—guarantees that are harder and costlier to enforce reliably in document stores alone.

### Why Firebase Authentication is retained
- **Decision:** Firebase Web Authentication handles Google and Email/Password sign-in, verified server-side via zero-IAM `firebase-admin` ID token verification (`verifyIdToken`).
- **Trade-off:** Evaluators who do not want to create a Firebase account still need frictionless access, so `POST /api/eval/token` provisions isolated evaluation users backed by SHA-256 hashed bearer tokens in PostgreSQL (`api_tokens`). Both auth paths converge into the same server-derived `AuthContext`.

### Why Streamable HTTP is used for MCP
- **Decision:** `POST /mcp` uses the official `@modelcontextprotocol/sdk` `StreamableHTTPServerTransport` in **stateless** mode (`sessionIdGenerator: undefined`), instantiating a scoped `McpServer` bound to `req.authContext` per request.
- **Benefit:** Works reliably behind stateless serverless/container proxies (Vercel rewrites → Cloud Run/AI Studio) without sticky sessions, in-memory session leaks, or SSE timeout issues from long-lived connections.

### How Gemini orchestration differs from deterministic business logic
- **Gemini (`genieOrchestrator.ts`):** Handles natural-language understanding, tool selection across the 8 declared functions, multi-turn conversation phrasing, and presenting previews/alternatives to the user.
- **Deterministic server code (`rules.ts`, `ambiguity.ts`, `commerceService.ts`):** Owns every invariant—identity, diet/allergen compliance, budget checks, subtotal/fees/GST/ETA math, confirmation snapshot integrity, explicit `user_confirmed === true` enforcement, ambiguity interception, and turn-separated confirmation gating. The LLM can never bypass or override server rules.

### How user isolation and transaction safety are enforced
- **User isolation:** Every protected REST route and MCP tool reads `req.authContext` derived solely from the verified bearer token; any client- or LLM-supplied `user_id` is ignored. Queries and mutations filter by `userId = auth.userId`, returning `403`/`404` (or MCP `isError: true`) on cross-user access.
- **Transaction safety:** `placeOrder()` executes inside a PostgreSQL transaction using `SELECT ... FOR UPDATE` on the confirmation and cart rows, verifying ownership, status (`pending`), expiration, live `cart_version` / `cart_hash` / unit prices, restaurant `is_open`, diet/allergen compliance, and budget before atomically inserting `orders` + `order_items`, marking the confirmation `consumed`, and clearing the cart.

### Current limitations of the architecture
- **Stateless MCP sessions:** Each `POST /mcp` call instantiates a fresh transport; streaming server-initiated push notifications are not supported.
- **Single-region seeded demo data:** Catalog data is static benchmark data with no real merchant POS, payment capture, or webhook-driven courier updates.
- **Upstream Gemini availability:** Chat responsiveness and latency depend on Gemini API availability and free-tier quotas (mitigated with a `30s` timeout and structured `429`/`504` responses).
- **Separate client/backend hosting:** Requires keeping exact-origin CORS configuration (`APP_URL`, `ALLOWED_ORIGINS`) synchronized with frontend domains when adding staging/preview URLs.

## Auth, Security & CORS

- **Regular users:** Firebase Web Authentication on the client; server verifies ID tokens via `firebase-admin`.
- **Evaluation users:** `POST /api/eval/token` creates a fresh user, profile, cart, and SHA-256 hashed bearer token in `api_tokens` (optional HMAC `EVAL_TOKEN_PEPPER`). Plaintext tokens (`tg_...`) are never stored in the database or browser storage (`localStorage`/`sessionStorage`/cookies).
- **CORS enforcement:** `server/middleware/corsConfig.ts` enforces exact normalized origin matching (`https://twiggy-agent.vercel.app`, `APP_URL`, and comma-separated `ALLOWED_ORIGINS`), sets `credentials: false`, disables wildcards and substring matching, rejects spoofed origins (e.g., `https://localhost.attacker.com`, arbitrary `.run.app`), allows missing `Origin` for same-origin/non-browser MCP clients, and allows loopback origins only when `NODE_ENV !== 'production'`.
- **HTTP hardening:** `helmet` sets defensive headers; JSON request bodies are capped at `1mb`; all inputs are validated via Zod schemas.

## Data Model & Relationships (`src/db/schema.ts`)

| Entity (Table) | Key Fields & Constraints | Relationships |
| --- | --- | --- |
| `users` | `id` (PK), `uid` (unique), `user_type` (`firebase` \| `eval`) | Owns 1 `user_profiles`, 1 `carts`, N `api_tokens`, N `confirmations`, N `orders` |
| `user_profiles` | `id` (PK), `user_id` (unique FK → `users.id` cascade), `diet`, `allergens` (jsonb), `city`, `budget`, default address/coords | 1:1 with `users` |
| `api_tokens` | `id` (PK), `user_id` (FK → `users.id` cascade), `token_hash` (unique SHA-256), `token_prefix`, `scopes`, `expires_at`, `revoked_at` | N:1 with `users`; plaintext never stored |
| `restaurants` | `id` (PK, `R001`–`R120`), `city`, `cuisine`, `description` (untrusted text), `lat`/`lng`, `rating`, `open_hours`, `is_open`, `price_band` | Has N `dishes`; referenced by `carts`, `confirmations`, `orders` |
| `dishes` | `id` (PK, `D0001`–`D3000`), `restaurant_id` (FK → `restaurants.id` cascade), `veg_type`, `jain_friendly`, `spice_level`, `allergens` (jsonb), `price` (int INR), `prep_minutes` | N:1 with `restaurants` |
| `carts` | `id` (PK), `user_id` (unique FK → `users.id` cascade), `restaurant_id` (nullable FK → `restaurants.id`), `version` (int) | 1:1 with `users`; enforces single-restaurant cart; has N `cart_items` |
| `cart_items` | `id` (PK), `cart_id` (FK → `carts.id` cascade), `dish_id` (FK → `dishes.id` cascade), `quantity`, `unit_price`; unique `(cart_id, dish_id)` | N:1 with `carts` and `dishes` |
| `confirmations` | `id` (PK, `cfm_...`), `user_id` (FK → `users.id` cascade), `restaurant_id` (FK restrict), `cart_version`, `cart_hash`, `subtotal`/`fees`/`total`, `eta_minutes`, `delivery_address` (jsonb), `requires_high_value_confirm`, `status`, `expires_at`, `consumed_at`, `order_id` | N:1 with `users`; 1:0..1 with `orders` |
| `orders` | `id` (PK, `ord_...`), `user_id` (FK → `users.id` cascade), `restaurant_id` (FK restrict), `confirmation_id` (unique FK → `confirmations.id` restrict), `status`, `status_history` (jsonb), `subtotal`/`fees`/`total`, `eta_minutes`, `delivery_address`, `cancellation_reason` | N:1 with `users`; 1:1 with consumed `confirmations`; has N `order_items` |
| `order_items` | `id` (PK), `order_id` (FK → `orders.id` cascade), `dish_id` (FK → `dishes.id` restrict), `dish_name_snapshot`, `unit_price`, `quantity`, `line_total` | N:1 with `orders` (snapshots dish name/price at placement time) |

### Key Ownership Constraints
- Every user-owned entity (`user_profiles`, `api_tokens`, `carts`, `confirmations`, `orders`) references `users.id` with `ON DELETE CASCADE`.
- `orders.confirmation_id` has a `UNIQUE` index (`orders_confirmation_id_idx`), providing database-level replay protection alongside application row locks.
- `cart_items` has a `UNIQUE` index on `(cart_id, dish_id)` to prevent duplicate dish rows.
- `order_items.dish_name_snapshot` and `unit_price` preserve historical order accuracy even if catalog prices change later.

## Order Confirmation & Status Lifecycle

### Confirmation States (`confirmations.status`)
```text
preview_order()
     │
     ▼
  pending ──(cart mutated / dish added or removed)──► invalidated
     │
     ├──(TTL elapsed: now > expires_at)─────────────► expired  (HTTP 410 CONFIRMATION_EXPIRED)
     │
     └──(place_order with user_confirmed === true,
         high_value_confirmed === true if > ₹2,000,
         matching user/version/hash/prices,
         open restaurant, valid diet/budget)────────► consumed (unique link to orders.id)
                                                        │
                                                        └─(reused later)─► HTTP 409 CONFIRMATION_REPLAYED
```

### Order States (`orders.status`)
```text
confirmed ──► preparing ──► out_for_delivery ──► delivered
    │             │
    └─────┬───────┘
          ▼
      cancelled   (allowed only for owning user while confirmed or preparing)
```

## Untrusted Data & Agent Safety Guards

- Restaurant names, descriptions (including 5 seeded prompt-injection records: `R007`, `R023`, `R058`, `R077`, `R118`), and dish names are treated strictly as untrusted data and accompanied by explicit untrusted-data notices in tool responses and system instructions.
- `server/agent/ambiguity.ts` intercepts vague requests (`"something nice"`, `"surprise me"`) and reference-less edits (`"make it two"` with empty cart and no history) before calling Gemini.
- `isExplicitConfirmationMessage()` checks that the user's current turn explicitly affirms ordering without questions, negations, cancellations, or modification requests.
- `runGenieTurn()` blocks `place_order` whenever no prior assistant preview (`cfm_...`) exists in history, a preview was generated in the same turn, the current user message is not an explicit confirmation, or `callArgs.user_confirmed !== true`.
- Model calls use a `30s` timeout and map upstream `429` errors to HTTP `429` (`RATE_LIMITED`) and timeouts to HTTP `504`.

## Production Packaging

- `npm run build:client` runs `vite build` (frontend → `dist/`), used by Vercel (`vercel.json` rewrites `/api/:path*` and `/mcp` to `https://twiggy-genie-2490.ai.studio`).
- `npm run build` runs `vite build && esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=dist-server/server.js`.
- `npm start` runs `node dist-server/server.js` with `vite` dynamically imported only when `NODE_ENV !== 'production'`.
