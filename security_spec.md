# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Master Source of Truth**: `/buildings/{buildingId}` holds building/owner PII; `/buildings/{buildingId}/members/{uid}` holds RBAC role (`admin` or `user`).
2. **No Unapproved Access**: Pending users, unverified accounts, and non-members cannot read or list building settings, shops, tenants, agreements, templates, payments, or audit logs.
3. **Self-Service Request Isolation**: Users can only create and read their own access request at `/buildings/{buildingId}/requests/{uid}` (`status == 'pending'`). They cannot approve themselves or create their own member document (unless they are the verified bootstrapped admin).
4. **Admin Self-Lockout Guard**: Admins cannot change their own role or delete their own member record (`memberUid != request.auth.uid`).
5. **Relational Integrity**: Shops, tenants, agreements, templates, payments, and audit events must belong to an existing `buildingId` and match the path `buildingId`. Agreements must reference existing `shopId` and `tenantId`.
6. **Terminal State Locking**: Agreements in `ended` or `terminated` state cannot be altered by non-admins.
7. **Immutable Audit Log**: Audit events are append-only (`whoUid == request.auth.uid`, `at == request.time`); updates and deletes are denied.
8. **Strict Key & Size Enforcement**: Every collection enforces `keys().hasAll(...) && keys().hasOnly(...)`, regex ID checks, string `.size()` bounds, bounded lists (`furnitureItems.size() <= 50`, `witnesses.size() <= 2`), and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Promotion on Request**: Pending user creates `/buildings/primary-building/members/{uid}` with `{ role: "admin" }`.
2. **Email Spoofing**: Unverified user (`email_verified: false`) attempts to read or write `/buildings/primary-building`.
3. **Shadow Field Injection**: Member creates a shop with an extra ghost field `{ isApproved: true }`.
4. **PII Cross-User Read**: Pending user attempts to `get` `/buildings/primary-building/requests/{otherUid}` or `/buildings/primary-building/tenants/{tenantId}`.
5. **Query Trust Bypass**: Non-member executes `list` on `/buildings/primary-building/agreements`.
6. **Admin Self-Removal / Self-Demotion**: Admin attempts to `delete` or `update` `/buildings/primary-building/members/{ownUid}`.
7. **Non-Admin Template Tampering**: `user` role attempts to update `/buildings/primary-building/templates/lease-v1`.
8. **Non-Admin Delete**: `user` role attempts to `delete` a shop, tenant, or agreement.
9. **Terminal State Overwrite**: `user` role attempts to revert an `ended` agreement back to `active`.
10. **Orphaned Agreement Create**: Member creates an agreement referencing a non-existent `shopId`.
11. **Oversized ID / Payload Poisoning**: Member creates a shop with `shopId` length > 128 or `number` string length > 40.
12. **Timestamp Spoofing / Audit Tampering**: Member backdates `createdAt` or attempts to delete/update an `/audit/{eventId}` record.
