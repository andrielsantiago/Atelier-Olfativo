# Security Specification — Atelier Olfativo (Multi-User)

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs strictly to `userId` (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. `UserPrivateInfo` (containing `email`) is isolated inside `/users/{userId}/private/{docId}` and readable/writable only by `userId`.
3. `InsumoCompra`, `CostProductionConfig`, and `MaceracaoRecord` cannot be created unless `/users/{userId}` exists, and must bind `ownerId == request.auth.uid` (immutable after create).
4. Every string field enforces `.size() <= MAX`, every list enforces `.size() <= MAX` with first-element type check, and every document ID enforces `^[a-zA-Z0-9_\\-]+$` (1..128 chars).
5. `createdAt` (on create) and `updatedAt` (on create/update) must strictly equal `request.time`.
6. Every update action validates the full incoming document via `isValid[Entity](incoming(), userId)` and uses `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-user read/write**: User B reads or writes `/users/userA/insumoCompras/c1`.
2. **Unverified email write**: Auth token with `email_verified: false` attempts to create `/users/userA/maceracoes/m1`.
3. **Owner spoofing**: User A creates `/users/userA/insumoCompras/c1` with `ownerId: "userB"`.
4. **Shadow/Ghost field injection**: User A creates `maceracoes/m1` with extra field `isAdmin: true`.
5. **Orphaned subcollection write**: User A creates `insumoCompras/c1` before `/users/userA` profile exists.
6. **ID poisoning**: User A writes to `/users/userA/maceracoes/../../other` or 500-char ID.
7. **Timestamp spoofing**: User A sends a past `createdAt` or `updatedAt` instead of `request.time`.
8. **Immutable field mutation**: User A updates `ownerId` or `createdAt` on an existing `maceracoes/m1`.
9. **Unbounded array exhaustion**: User A sends 500 items inside `insumoCompras.itens` (limit 30).
10. **List type confusion**: User A sends `[123]` in `maceracoes.notasOlfativas` instead of strings.
11. **Oversized string DoW**: User A sends a 10KB string in `maceracoes.feedback` (limit 2000).
12. **Blanket list scraping**: User B executes a collection query on `/users/userA/maceracoes` without matching `ownerId == request.auth.uid`.
