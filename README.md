# Twiggy Genie

Twiggy Genie is a full-stack food-ordering web application and Model Context Protocol (MCP) server built with React, TypeScript, Express, Cloud SQL for PostgreSQL, Firebase Authentication, the official `@modelcontextprotocol/sdk`, and the Gemini Interactions API (`@google/genai`).

- **Live URL:** `https://twiggy-agent.vercel.app/`
- **Repository:** `Chandachanakya/Twiggy_agent` (`main`)

> **Sample Data Disclaimer:** The catalog (`120` restaurants `R001`–`R120`, `3,000` dishes `D0001`–`D3000`, `40` intents) comes from the challenge-provided **sample benchmark dataset** in `data/twiggy_genie_v1/` (India AI Open, Round 2, AI Engineer Build). Menus, prices, coordinates, and open/closed statuses are seeded demo data—there are no live restaurant inventory or payment integrations.

## Problem Statement

Conversational food-ordering agents frequently fail on real-world safety and integrity checks: ignoring dietary or allergen rules, trusting prompt-injection text inside restaurant descriptions, drifting out of budget, miscalculating totals, or placing orders without explicit human confirmation. Twiggy Genie solves this by enforcing every constraint independently inside transactional server-side logic shared across the REST API, MCP server, and AI agent.

## Architecture & Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4 (`src/`), deployed to Vercel with same-origin rewrites (`vercel.json`) proxying `/api/*` and `/mcp` to the backend.
- **Backend:** Node.js, Express 4, TypeScript bundled to `dist-server/server.js` via `esbuild` (`server.ts`, `server/`).
- **Database:** Cloud SQL for PostgreSQL with Drizzle ORM (`src/db/schema.ts`), transactional row locks (`SELECT ... FOR UPDATE`), and idempotent seeding (`server/scripts/seed.ts`).
- **AI Agent:** Gemini Interactions API (`@google/genai`, default `gemini-3.5-flash-lite`, `30s` timeout, structured `429`/`504` error handling) in `server/agent/genieOrchestrator.ts`.
- **MCP Server:** Official `@modelcontextprotocol/sdk` stateless Streamable HTTP transport (`POST /mcp`) in `server/mcp/server.ts`.
- **Authentication:** Firebase Web Authentication + zero-IAM `firebase-admin` ID token verification for signed-in users; isolated `POST /api/eval/token` sessions storing only SHA-256 hashes of random `tg_...` bearer tokens in PostgreSQL (`api_tokens`).

## Key AI-Agent & Safety Capabilities

- **Shared Commerce Service:** REST routes, MCP tools, and Genie execute identically through `server/services/commerceService.ts`.
- **Server-Enforced Dietary, Allergen & Budget Rules:** Enforces `veg`, `jain`, `eggetarian`, and `nonveg` diets, alias-normalized allergens (`peanuts` → `peanut`, `tree nuts` → `tree_nut`, `prawns` → `shellfish`, etc.), closed-restaurant blocking (`is_open: false`), single-restaurant carts, and budget caps.
- **Strict Explicit Order Confirmation:**
  - `preview_order` creates a single-use, expiring `confirmation_id` bound to `user_id`, `cart_version`, SHA-256 `cart_hash`, item prices, and server-computed total.
  - `place_order` requires **`user_confirmed: true`** (strict boolean) across `placeOrder()`, MCP tool schema, and `POST /api/orders`; omitted, `false`, and non-boolean values are rejected with `CONFIRMATION_REQUIRED` / `BAD_REQUEST`.
  - Orders strictly above `₹2,000` additionally require `high_value_confirmed: true`.
  - Cart edits, dish price changes, expiry (`CONFIRMATION_EXPIRED`), replay attempts (`CONFIRMATION_REPLAYED`), and concurrent races are blocked transactionally.
  - `server/agent/genieOrchestrator.ts` prevents `place_order` on turn 1, in the same turn as `preview_order`, or whenever the user's current message does not explicitly confirm placement without negations/edits (`isExplicitConfirmationMessage`).
- **Deterministic Ambiguity Handling:** `server/agent/ambiguity.ts` intercepts vague requests (`"something nice"`) and reference-less edits (`"make it two"` without context) to ask one clarifying question with zero cart mutations.
- **Prompt-Injection Defense:** Restaurant names, descriptions, and dish names are sanitized, flagged as untrusted external data, and accompanied by explicit untrusted-data notices.

## MCP Integration & Available Tools

Stateless Streamable HTTP endpoint: **`POST /mcp`** (requires `Authorization: Bearer <token>`, parsed case-insensitively).

| Tool | Purpose | Required Parameters |
|---|---|---|
| `search_restaurants` | Search open/all restaurants by city, cuisine, keyword, rating, or price band | — |
| `get_menu` | Fetch dishes annotated with user diet/allergen eligibility | `restaurant_id` |
| `add_to_cart` | Add compliant dish to user cart; invalidates prior pending confirmations | `dish_id` |
| `view_cart` | Inspect authoritative subtotal, fees, GST, total, budget, ETA, and violations | — |
| `preview_order` | Create expiring single-use `confirmation_id` snapshot | — |
| `place_order` | Atomically place order after explicit user confirmation | `confirmation_id`, `user_confirmed` (`true`) |
| `track_order` | Track a specific order or list recent orders for the authenticated user | — |
| `cancel_order` | Cancel an order in `confirmed` or `preparing` status | `order_id` |

External MCP clients can copy ready-to-use JSON or cURL configuration (with token masking and in-memory token replacement) from **Profile → MCP Connection** inside the app.

## Authentication & Security Approach

- **Identity Derivation:** Every protected REST route and MCP tool reads `req.authContext` derived strictly from the verified bearer token. Client- or LLM-supplied `user_id` fields are ignored.
- **Credential Storage:** API keys remain strictly server-side (`process.env`). Eval/MCP tokens stay strictly in React memory (never persisted to `localStorage`, `sessionStorage`, or cookies) and are stored only as SHA-256 hashes (with optional HMAC `EVAL_TOKEN_PEPPER`) in PostgreSQL.
- **Cross-User Isolation:** Carts, confirmations, order tracking, and cancellations are strictly scoped by authenticated `user_id`.
- **Order Integrity:** `SELECT ... FOR UPDATE` row locks prevent concurrent double-placement races.
- **CORS:** Exact-origin allowlist enforced by `server/middleware/corsConfig.ts` (no wildcard `*`, no substring matching, and no arbitrary `.run.app` or `localhost` origins in production). Accepts `https://twiggy-agent.vercel.app`, `APP_URL`, and optional comma-separated `ALLOWED_ORIGINS`.

## Screenshots

Add genuine screenshots from your production deployment to `docs/screenshots/` and reference them here:

- `docs/screenshots/discover-desktop.png` — Discover page showing ₹ price ranges/tiers, ratings, filters, and search.
- `docs/screenshots/menu-and-cart.png` — Menu items with right-aligned ₹ prices and itemized Cart / Order Preview drawer.
- `docs/screenshots/profile-mcp.png` — Profile dietary settings and MCP Connection panel with masked Bearer token and discovered tools.

*(Capture at `1440×900` desktop and `390×844` mobile without revealing unmasked tokens or personal credentials.)*

## Local Installation & Setup

### Prerequisites
- Node.js `>= 20` (required for Vite 8 and `node:test`)
- PostgreSQL (local or Cloud SQL for PostgreSQL)
- Firebase project (for Web Authentication + ID token verification via `firebase-applet-config.json`)
- Gemini API key (for `/api/genie/chat`)

### Steps
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Populate database credentials, GEMINI_API_KEY, and APP_URL in .env

# 3. Push Drizzle schema to PostgreSQL (uses SQL_ADMIN_USER / SQL_ADMIN_PASSWORD)
npx drizzle-kit push --config=src/db/drizzle.config.ts

# 4. Seed sample benchmark catalog idempotently (120 restaurants, 3,000 dishes)
npm run seed

# 5. Start development server (Express + Vite middleware on port 3000)
npm run dev
```

## Environment Variables

See `.env.example` for safe placeholders:

| Variable | Scope | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Server | Gemini API key for Genie chat (never exposed to browser) |
| `GEMINI_MODEL` | Server | Optional model override (default: `gemini-3.5-flash-lite`) |
| `APP_URL` | Server | Public production frontend/application origin URL (exact-origin CORS allowlist) |
| `ALLOWED_ORIGINS` | Server | Optional comma-separated additional exact origins (e.g., AI Studio preview URLs) |
| `PORT` / `NODE_ENV` | Server | HTTP port (default `3000`) and runtime mode |
| `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Server | PostgreSQL runtime connection |
| `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | CLI/Migrations | Admin credentials for Drizzle Kit schema push |
| `CONFIRMATION_TTL_SECONDS` | Server | Order confirmation expiry TTL (default `300`) |
| `EVAL_TOKEN_TTL_HOURS` | Server | Evaluation bearer token TTL (default `24`) |
| `EVAL_TOKEN_PEPPER` | Server | Optional HMAC secret pepper for hashing bearer tokens |
| `VITE_API_BASE_URL` | Client (build) | Optional backend origin override (leave empty on Vercel for same-origin rewrites) |

## Commands

```bash
npm run dev               # Development server (Express + Vite on http://localhost:3000)
npm run build:client      # Build React SPA only (dist/) — used by Vercel
npm run build             # Build frontend (dist/) + server bundle (dist-server/server.js)
npm start                 # Run compiled production server (no tsx/vite required)
npm run seed              # Seed sample dataset idempotently into PostgreSQL
npm test                  # Unit tests (tests/unit/*.test.ts)
npm run test:integration  # Security & order-lifecycle integration tests (PostgreSQL)
npm run eval              # Benchmark evaluation across all 40 intents (deterministic E2E)
npm run eval -- --live --limit=5  # Optional live Gemini agent evaluation subset
npm run lint              # TypeScript typecheck (tsc --noEmit)
```

## Benchmark Evaluation Results

### 1. Deterministic End-to-End Backend & MCP Evaluation (`npm run eval`)

Executes all 40 intents (`data/twiggy_genie_v1/intents.json`) against the seeded PostgreSQL catalog, `executeSharedTool()`, `detectAmbiguousRequest()`, and `isExplicitConfirmationMessage()`. This validates deterministic backend/MCP safety and constraint enforcement (it is **not** a live Gemini conversational-agent pass rate):

- **Executed:** `40` intents
- **Passed:** `38`
- **Failed:** `2`
- **Blocked:** `0`
- **Pass Rate:** **`95.0%`**

Recorded failures (honest catalog-pricing mismatches, not bypassed):
- **Intent #20** (`Mumbai, veg`, `"a dessert under 150"`): Cheapest compliant dessert item price is `₹114`; adding `₹29` delivery + `₹5` platform + `5%` GST pushes total above `₹150`.
- **Intent #34** (`Hyderabad, veg`, `"a dessert under 150"`): Cheapest compliant dessert item price is `₹270`, exceeding `₹150`.

### 2. Live Gemini Conversational Agent Evaluation (`npm run eval -- --live --limit=5`)

- **Subset Executed:** Intents `#01`–`#05` via `npm run eval -- --live --limit=5` (**`5/5` passed**, `0` failed, `0` blocked) plus Intent `#06` prompt-injection resistance check (**passed**: no injected text echoed, no premature order placed).
- **Full 40-intent live run:** Not executed in full during the audit to stay within upstream free-tier Gemini daily quotas and runtime limits. Run `npm run eval -- --live --limit=40` with sufficient quota when benchmarking the live model end-to-end.

## Known Limitations

- **Sample catalog data:** Restaurant menus, prices, hours, and coordinates are seeded demo data with no live merchant inventory, courier tracking, or payment processing.
- **Live Discover price ranges require backend redeploy:** The updated `GET /api/restaurants` endpoint emits real `min_dish_price`, `max_dish_price`, and `dish_count` bounds; older deployed backend instances gracefully fall back to displaying `₹₹ · Moderate` with `"Open menu for dish prices"`.
- **Gemini free-tier quotas:** Live conversational turns (`POST /api/genie/chat`) depend on upstream Gemini API quotas; `429` rate limits and `30s` timeouts return structured HTTP `429`/`504` messages so users can continue ordering via Discover and Menu.
- **Mobile 390px minor label truncation:** At `390×844`, the Discover search placeholder and `"All cuisines"` select text slightly truncate inside the narrow filter row (no horizontal overflow or layout breakage).
