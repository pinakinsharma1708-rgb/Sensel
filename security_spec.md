# SENSEL Security Specification

## 1. Data Invariants
1. **Store Tenant Isolation**: Every document in `products`, `sessions`, `sales`, `invoices`, `subscriptions`, and `payments` belongs to exactly one existing `storeId`. A signed-in member of Store A can NEVER read or write data belonging to Store B.
2. **Immutable Identity & Role**: Once a `users/{uid}` document is created, its `uid`, `email`, `role`, `storeId`, and `createdAt` cannot be modified by the user. Self-registration requires a matching entry in `stores/{storeId}.invites[email]` and can only assign `'owner'` or `'staff'` (never `'admin'`).
3. **Admin-Only Billing**: `subscriptions` and `payments` can be read by members of the matching store or an admin, but can ONLY be created, updated, or deleted by a verified platform admin.
4. **Verified Auth & Strict Timestamps**: All writes require `request.auth != null && request.auth.token.email_verified == true`. Server timestamps (`request.time`) are enforced for `createdAt`, `updatedAt`, `lastLoginAt`, and `paidAt`.
5. **Bounded Schemas & Anti-Poisoning**: Every document ID path variable is validated with `isValidId()`. Every string and list enforces `.size()` limits. Exact required/allowed keys are enforced with `hasAll`/`hasOnly`.
6. **Outcome Terminal Protection**: Once a session `outcome` changes from `'pending'` to `'bought'` or `'not_bought'`, regular staff cannot overwrite it (only store owners or admins may amend it).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Store Product Read**: Store A staff tries to `get` or `list` a product with `storeId: "store-b"`. -> `PERMISSION_DENIED`.
2. **Cross-Store Product Create**: Store A staff tries to `create` a product with `storeId: "store-b"`. -> `PERMISSION_DENIED`.
3. **Self-Role Escalation**: Store staff updates their own `users/{uid}` with `{ role: "admin" }`. -> `PERMISSION_DENIED`.
4. **Self-Store Hopping**: Store staff updates their own `users/{uid}` with `{ storeId: "store-b" }`. -> `PERMISSION_DENIED`.
5. **Uninvited Registration**: Uninvited Google user attempts to `setDoc` `users/{uid}` with `{ role: "owner", storeId: "store-a" }`. -> `PERMISSION_DENIED`.
6. **Role Mismatch Invite Registration**: User invited as `"staff"` attempts to register with `{ role: "owner" }`. -> `PERMISSION_DENIED`.
7. **Owner Subscription Write**: Store owner attempts to `create` a document in `subscriptions`. -> `PERMISSION_DENIED`.
8. **Staff Payment Write**: Store staff attempts to `create` or `update` a document in `payments`. -> `PERMISSION_DENIED`.
9. **Ghost / Shadow Field Injection**: Staff creates a product with an extra undeclared field `{ isVerified: true }`. -> `PERMISSION_DENIED`.
10. **Email Spoofing (Unverified)**: Request claims `email: "pinakin.workmail@gmail.com"` with `email_verified: false`. -> `PERMISSION_DENIED`.
11. **ID Poisoning**: Client writes to `/products/` with a 1500-char document ID or invalid characters (`../hack`). -> `PERMISSION_DENIED`.
12. **Client Timestamp Tampering / Negative Price**: Client creates a product with `price: -500` or backdated `createdAt`. -> `PERMISSION_DENIED`.
