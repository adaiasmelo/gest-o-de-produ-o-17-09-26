# Firestore Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants

1. **Verified Cloud Identity Gate**: Every read and write operation against application data requires a verified Firebase Authentication session (`request.auth != null && request.auth.token.email_verified == true`). Unauthenticated or unverified-email requests receive `PERMISSION_DENIED`.
2. **Strict Tenant Ownership (`ownerUid`)**: Every document in all 21 operational collections MUST store `ownerUid == request.auth.uid` on creation. On update, `ownerUid` is immutable (`incoming().ownerUid == existing().ownerUid`).
3. **Secure List Enforcement (No Blanket Reads)**: Every `allow list` rule explicitly evaluates `resource.data.ownerUid == request.auth.uid` without calling `get()` or `exists()`, preventing unauthorized cross-tenant scraping or O(n) read explosions.
4. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) validates the document ID against `^[a-zA-Z0-9_-]{1,128}$` via `isValidId(docId)` and enforces `incoming().id == docId` on writes.
5. **Strict Key Allowlists & Size Limits**: Every entity validator enforces `data.keys().hasAll([...]) && data.keys().hasOnly([...])` to block shadow fields, plus explicit `.size()` bounds on every string and array field to prevent resource-exhaustion attacks.
6. **Temporal Integrity**: Every document write requires `incoming().serverUpdatedAt == request.time`, preventing client clock spoofing.
7. **PII & Privilege Isolation**:
   - `system_users` contains operator credentials/permissions and is strictly readable/writable only by its verified owner (`existing().ownerUid == request.auth.uid`) or a trusted admin (`exists(/databases/$(database)/documents/admins/$(request.auth.uid))`).
   - `admins/{uid}` is strictly read-only for `request.auth.uid == uid` and denies all client writes, preventing self-assigned admin escalation.
8. **Immutable Audit Trail**: `audit_trail` records are append-only (`create` and `get`/`list` by owner); `update` and `delete` are denied for non-admins.
9. **Terminal State Protection**: Completed/cancelled maintenance requests (`status in ['Concluído', 'Cancelado']`) and approved/rejected overtime requests (`status in ['Aprovado', 'Reprovado']`) cannot be mutated unless overridden by a trusted admin (`isAdmin()`).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Read/Write** (`auth: null`) on `production_entries/entry_1`: must return `PERMISSION_DENIED`.
2. **Unverified Email Spoof** (`auth: { uid: 'u1', token: { email: 'admin@corp.com', email_verified: false } }`) creating `production_entries/entry_1`: must return `PERMISSION_DENIED`.
3. **Identity Spoofing on Create**: Verified user `u1` creates `production_entries/entry_1` with `{ ownerUid: 'u2', ... }`: must return `PERMISSION_DENIED`.
4. **Owner Hijack on Update**: Verified user `u1` updates `production_entries/entry_1` attempting to change `ownerUid` from `'u1'` to `'u2'`: must return `PERMISSION_DENIED`.
5. **Shadow Field Injection**: Verified user `u1` creates or updates `production_entries/entry_1` with extra ghost field `isAdminBypass: true`: must return `PERMISSION_DENIED` (`hasOnly` rejection).
6. **Path ID Poisoning**: Verified user `u1` writes to `production_entries/bad..id$with/spaces` or 200-char ID: must return `PERMISSION_DENIED` (`isValidId` rejection).
7. **Client Timestamp Forgery**: Verified user `u1` writes `production_entries/entry_1` with client-supplied `serverUpdatedAt: '2020-01-01T00:00:00Z'` instead of `serverTimestamp()`: must return `PERMISSION_DENIED` (`request.time` check).
8. **Resource Exhaustion / Value Poisoning**: Verified user `u1` sets `notes` to a 10,000-character string or `net_weight` to a boolean: must return `PERMISSION_DENIED` (type & `.size()` guard).
9. **Cross-Tenant PII Read**: Verified user `u2` attempts `get` on `system_users/u1_operator` owned by `u1`: must return `PERMISSION_DENIED`.
10. **Blanket List Scraping**: Verified user `u2` runs unfiltered `list` query on `production_entries` without matching `ownerUid == 'u2'`: must return `PERMISSION_DENIED`.
11. **Privilege Escalation**: Verified user `u1` attempts to create `/admins/u1` with `{ uid: 'u1' }`: must return `PERMISSION_DENIED`.
12. **Audit Tampering & Terminal State Bypass**: Verified user `u1` attempts to `update` or `delete` an `audit_trail` document, or mutate a `maintenance_requests` doc whose existing `status == 'Concluído'`: must return `PERMISSION_DENIED`.
