# Security Specification — Portfolio & Admin CMS

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path under `/databases/{database}/documents` is denied unless explicitly permitted.
2. **Admin-Only Writes**: Only the bootstrapped verified admin (`mfrizkiandi17@gmail.com` with `email_verified == true`) or a UID listed in `/admins/{uid}` (with `email_verified == true`) can create, update, or delete `portfolioItems`, `profileSections`, or `siteProfile`.
3. **Public Read Scoping**: Unauthenticated and non-admin visitors may ONLY read `portfolioItems` and `profileSections` where `published == true`, and may only `get` `siteProfile/main` (no blanket `list` on `siteProfile` or `admins`).
4. **No Self-Privilege Escalation**: Non-admin users cannot create or modify `/admins/{uid}` documents. Only the bootstrapped admin can grant or revoke admin records.
5. **Immutable Audit & Temporal Integrity**: `authorId` and `createdAt` cannot be modified after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Strict Bounds & Anti-Shadow Fields**: Every write must pass `keys().hasAll(...)` and `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update, with strict string `.size()` bounds and bounded array checks (`tools.size() <= 12`, `galleryUrls.size() <= 8`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Anonymous caller tries to `create` `/portfolioItems/item1` -> `PERMISSION_DENIED`.
2. **Non-Admin Signed-In Create**: Authenticated non-admin (`attacker@gmail.com`) tries to `create` `/portfolioItems/item2` -> `PERMISSION_DENIED`.
3. **Email Spoofing (`email_verified: false`)**: Caller with `email: 'mfrizkiandi17@gmail.com'` and `email_verified: false` tries to write -> `PERMISSION_DENIED`.
4. **Self-Assigned Admin**: Non-admin tries to `create` `/admins/{attackerUid}` -> `PERMISSION_DENIED`.
5. **Draft Leakage via List**: Unauthenticated caller runs `list` on `/portfolioItems` without `where('published', '==', true)` -> `PERMISSION_DENIED`.
6. **Draft Leakage via Get**: Unauthenticated caller runs `get` on an unpublished `/portfolioItems/draft1` -> `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Admin sends extra ghost field `isVerified: true` on `portfolioItems` create -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Admin uses invalid doc ID `../../evil` or 200-char string -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (1MB String)**: Admin sends 10,000-character `title` or `coverImageUrl` -> `PERMISSION_DENIED`.
10. **Array Flood / Type Poisoning**: Admin sends 50 items in `galleryUrls` or `[123]` instead of strings -> `PERMISSION_DENIED`.
11. **Temporal Forgery**: Admin sets `createdAt` or `updatedAt` to a past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
12. **Immutable Field Tampering**: Admin attempts to alter `createdAt` or `authorId` during `update` -> `PERMISSION_DENIED`.
