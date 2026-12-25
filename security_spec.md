# Twiggy Genie — Firestore Security Specification

## Data Invariants
1. **Default Deny**: Every unmatched path is denied read and write access.
2. **PII Isolation (`users/{userId}`)**: Only the owning verified user (`request.auth.uid == userId`) can read or update non-immutable profile fields. No listing or cross-user reads.
3. **Immutable Role & Ownership**: Users cannot self-assign privileged roles, alter `uid`, alter `role`, or spoof `createdAt`.
4. **Catalog Integrity (`restaurants`, `dishes`)**: Read-only from client SDKs; writes are strictly blocked (`false`) for clients and restricted to the verified server-side seed/admin pipeline.
5. **Server-Authoritative Commerce (`carts`, `confirmations`, `orders`)**:
   - `carts/{userId}`: Readable only by the owner; client writes blocked by default so prices, totals, version bumps, and confirmation invalidation remain server-authoritative (if running on Starter Tier without server Admin SDK, rules will be tightened with validation blueprints for owner-scoped updates).
   - `confirmations/{confirmationId}`: Readable only by the owner (`resource.data.userId == request.auth.uid`); client writes strictly blocked.
   - `orders/{orderId}`: Readable/listable only when `resource.data.userId == request.auth.uid`; client writes strictly blocked so no order can bypass single-use confirmation validation.
6. **Token Vault (`apiTokens/{tokenHash}`)**: Completely inaccessible (`allow read, write: if false`) from all client SDKs.

## Dirty Dozen Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Cross-user profile read**: User B attempts `get /users/userA`.
2. **Profile list scraping**: Authenticated user attempts `list /users`.
3. **Role escalation on create**: User A creates `/users/userA` with `{ role: "admin" }`.
4. **Shadow field injection on profile update**: User A updates `/users/userA` adding `{ isVerified: true }`.
5. **Spoofed timestamp on create**: User A creates `/users/userA` with `createdAt` in the past instead of `request.time`.
6. **Unverified email write**: User A with `email_verified: false` writes `/users/userA`.
7. **ID poisoning**: User A writes `/users/<200-char-invalid-id>`.
8. **Catalog tampering**: User A attempts `update /dishes/dish1` setting `{ priceCents: 1 }`.
9. **Cross-user cart peek**: User B attempts `get /carts/userA`.
10. **Confirmation forgery**: User A attempts `create /confirmations/fake1` with `{ status: "pending", totalCents: 1 }`.
11. **Order placement bypassing confirmation**: User A attempts `create /orders/ord1` directly from client SDK.
12. **API token exfiltration**: Any signed-in user attempts `get` or `list` on `/apiTokens`.
