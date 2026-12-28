# SENSEL Marketplace Security Specification (Authoritative Role Model)

## Database Identity
- **Firebase Project ID**: `confident-reflector-s8spf`
- **Dedicated Firestore Database ID**: `ai-studio-c82bb5f8-384f-47e2-a656-364180f0d828`

## Role & Access Model
1. **Default-Deny & Zero Public Writes**:
   - Every unspecified collection (including `/admins`, `/users`, `/stores`, `/sessions`, `/sales`, `/invoices`, `/subscriptions`) is completely denied.
   - **No unauthenticated write access exists on any collection.** Even `/analyticsEvents` requires a verified Google sign-in to create.
2. **Admin (ONLY verified `pinakin.workmail@gmail.com`)**:
   - Checked strictly via `request.auth != null && request.auth.token.email_verified == true && 'email' in request.auth.token && request.auth.token.email is string && request.auth.token.email.lower() == 'pinakin.workmail@gmail.com'`.
   - No `/admins/{uid}` fallback or secondary admin grant exists.
   - Admin can read, create, update, approve, and delete all `/shops`, `/products`, `/itemRequests`, and `/payments`, and read `/analyticsEvents`.
3. **Approved Shopkeepers**:
   - A shopkeeper owns a `/shops/{shopId}` document where `ownerUid == request.auth.uid`.
   - Shopkeepers may submit a **pending** shop application (`approved == false`, `active == false`). Only Admin can set `approved == true`, `active == true`, or change `ownerUid` / `ownerEmail`.
   - **Approved** shopkeepers (`approved == true && ownerUid == request.auth.uid`) can:
     - Read their own shop and their own products (approved or pending).
     - **Create** products linked to their own approved shop with `ownerUid == request.auth.uid` and `approved == false` (Admin approves before shoppers see them).
     - **Update** only their own products (`ownerUid == request.auth.uid`, immutable `ownerUid`, `shopId`, `approved`, `createdAt`). Cannot edit or delete other shopkeepers' products.
     - **Read** only their own orders (`/itemRequests` where `shopOwnerUid == request.auth.uid`).
     - **Read** only their own payments (`/payments` where `shopOwnerUid == request.auth.uid`). Cannot create, edit, or delete payments.
4. **Shoppers & Public Visitors**:
   - Unauthenticated visitors and shoppers can read **only** `/products` where `approved == true && available == true`, and `/shops` where `approved == true && active == true`.
   - Shoppers must sign in with a verified Google account to submit a local shop item request (`/itemRequests`) with `consentGiven == true`, `status == 'new'`, and `shopOwnerUid` matching the shop record (or `''` for sample previews).
   - Shoppers can read **only** their own requests (`userId == request.auth.uid`).

## Adversarial Cases (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/products`, `/shops`, `/itemRequests`, `/payments`, or `/analyticsEvents`.
2. Non-admin (even with an `/admins/{uid}` doc) attempts Admin action or approves a shop/product.
3. Unverified spoofed email `pinakin.workmail@gmail.com` (`email_verified: false`).
4. Pending (unapproved) shopkeeper tries to create/edit a product or read orders/payments.
5. Approved shopkeeper A tries to create/edit a product under shopkeeper B's `shopId` or `ownerUid`.
6. Approved shopkeeper tries to self-approve a product (`approved: true`) or shop.
7. Approved shopkeeper tries to create/modify a payment or read shopkeeper B's orders/payments.
8. Shopper tries to query `/products` without `approved == true && available == true`.
9. Shopper tries to read another shopper's `/itemRequests` or inject a mismatched `shopOwnerUid`.
10. Public/unauthenticated read of `/itemRequests`, `/payments`, `/analyticsEvents`, or `/admins`.
11. Unsafe `productUrl` (`javascript:...`) or missing `area`/`delivers` on local shop items.
12. Analytics event containing personal detail fields (`userEmail`, `phone`, `searchText`, etc.) or forged timestamp.

## Server-Side Enforcement Note
- Because this app runs on a Google-hosted (Starter Tier) Firebase project where IAM roles for `firebase-admin` Firestore access are not available to preview containers, **Firestore Security Rules** are the authoritative server-side enforcement layer. Do not add `firebase-admin` Firestore read/write code unless the project is upgraded to a user-owned Google Cloud project with IAM granted.
