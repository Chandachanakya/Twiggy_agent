# Twiggy Genie

AI-powered food ordering application built with React, TypeScript, Express, Cloud SQL for PostgreSQL (Drizzle ORM), Firebase Authentication, the official Model Context Protocol (MCP) TypeScript SDK, and the Gemini Interactions API (`@google/genai`).

## Key Features

- **Real Catalog Dataset**: Seeded idempotently from `data/twiggy_genie_v1/` (120 restaurants `R001`–`R120`, 3,000 dishes `D0001`–`D3000`, 40 sample intents).
- **Shared Commerce Service**: REST APIs (`/api/*`), Streamable HTTP MCP tools (`/mcp`), and the Gemini Genie orchestrator all execute through `server/services/commerceService.ts`.
- **Independent Server Enforcement**: Diet (`veg`, `jain`, `eggetarian`, `nonveg`), alias-normalized allergens (`peanuts` → `peanut`, etc.), budget caps, closed-restaurant blocking (`is_open: false`), user isolation, confirmation expiry/ownership/cart-hash/version/single-use replay protection, and secondary confirmation above ₹2,000.
- **Exact 8 MCP Tools**: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order` (`place_order` requires only `confirmation_id`; `user_confirmed` and `high_value_confirmed` are optional safety flags).
- **Evaluation Token API**: `POST /api/eval/token` accepts `{ diet, allergens, city, budget }`, creates a fresh evaluation user and profile in PostgreSQL, stores only the SHA-256 hash of a random bearer token in `api_tokens`, and returns `{ token }`.
- **Prompt-Injection Defense**: External restaurant descriptions are wrapped as untrusted catalog data and never treated as instructions.
- **Deterministic Ambiguity & Confirmation Guards**: Vague requests (`"something nice"`) and reference-less edits (`"make it two"` with no context) return one clarifying question without adding items or generating a preview. Genie also blocks `place_order` during the same turn as `preview_order` or before a prior confirmation preview exists.

## Environment Variables

Copy `.env.example` and configure server-side environment variables:

- `GEMINI_API_KEY` — Server-side Gemini API key (never exposed to frontend)
- `GEMINI_MODEL` — Optional model override (default: `gemini-3.5-flash-lite`)
- `APP_URL` — Public application origin URL
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` — Cloud SQL PostgreSQL connection details
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — Admin credentials for Drizzle schema updates only
- `CONFIRMATION_TTL_SECONDS` — Optional preview confirmation TTL (default: `300`)
- `EVAL_TOKEN_TTL_HOURS` — Optional eval token TTL (default: `24`)

## Commands

```bash
# Development (Express + Vite middleware on port 3000)
npm run dev

# Production build (frontend dist/ + compiled server dist-server/server.js)
npm run build

# Production start (no tsx or devDependencies required)
npm start

# Seed real dataset idempotently
npm run seed

# Unit tests and typecheck
npm test
npm run lint
```

## API & MCP Quick Reference

- `GET /api/health` — Unauthenticated health probe (`{ status: "ok" }`)
- `POST /api/eval/token` — Issue fresh evaluation user + bearer token
- `POST /mcp` — Stateless Streamable HTTP MCP endpoint (requires `Authorization: Bearer <token>`)
- `POST /api/genie/chat` — Natural-language ordering agent (Gemini Interactions API with 30s timeout and structured `429`/`504` handling)
