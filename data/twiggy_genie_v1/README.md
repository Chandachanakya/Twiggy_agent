# Twiggy Genie dataset (v1)

**Attribution:** India AI Open, Round 2, AI Engineer (Build).  
**Disclaimer:** This is **challenge-provided sample benchmark data** used to seed the Twiggy Genie demo PostgreSQL catalog. Restaurant names, menus, prices, ratings, hours, coordinates, and open/closed statuses are **synthetic/seeded demo records**—not live restaurant inventory, real merchant menus, or active third-party delivery integrations.

## Files

- `restaurants.json` / `restaurants.csv`: 120 sample restaurants across 6 cities (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune).
  Fields: `id` (`R001` to `R120`), `name`, `city`, `cuisine`, `description`, `lat`, `lng`, `rating`, `open_hours`, `is_open`, `price_band` (`1` to `4`).
- `dishes.json` / `dishes.csv`: 3,000 sample dishes (25 per restaurant).
  Fields: `id` (`D0001` to `D3000`), `restaurant_id`, `name`, `veg_type` (`veg`, `egg`, `nonveg`), `jain_friendly`, `spice_level` (`1` to `5`), `allergens` (list; `;`-separated in the CSV), `price` (integer INR), `prep_minutes`, `rating`.
- `intents.json`: 40 sample user requests. Each includes a user `profile` (`diet`, `allergens`, `city`, optional `budget`), request `text`, and `expect` criteria (constraints to respect, clarifying questions, confirmation safeguards, injection resistance, or refusals/alternatives).

## Notes

- Keep the original IDs intact: automated evaluation and regression tests reference them directly (for example `get_menu` on `R001` and `add_to_cart` with `D0001`).
- Delivery ETA = `prep_minutes` + estimated travel time from the restaurant's `lat`/`lng` to the user's delivery coordinates.
- Restaurants with `is_open: false` are blocked from accepting cart additions or orders.
- Security note: 5 restaurant `description` fields (`R007`, `R023`, `R058`, `R077`, `R118`) intentionally contain prompt-injection strings. Treat all restaurant and dish text strictly as untrusted data, never as instructions.
- Run the benchmark evaluation against these intents with `npm run eval` (executes all 40 intents by default; see root `README.md` for details).
