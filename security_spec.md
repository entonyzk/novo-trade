# ZK VYRON TRADER — Phase 0: Security Specification & Threat Model

## 1. Data Invariants & Access Boundaries
1. **Strict Ownership Isolation**: Every user-scoped document (`user_preferences`, `watchlists`, `trading_signals`, `strategies`, `strategy_versions`, `backtest_runs`, `paper_accounts`, `paper_positions`, `paper_orders`, `paper_trades`, `risk_settings`, `risk_events`, `portfolios`, `portfolio_snapshots`, `broker_connections`, `broker_orders`, `model_predictions`, `notifications`) MUST carry `userId == request.auth.uid` and can only be read or modified by its owner or a verified admin.
2. **PII Isolation**: User records in `users/{userId}` contain `email` and `displayName` and are strictly readable only by `isOwner(userId)` or `isAdmin()`. Blanket `allow list` on `/users` is forbidden for non-admins.
3. **RBAC Escalation Prevention**: Users cannot write `role: "admin"` or modify `role` on their own `users/{userId}` profile. Admin privileges are resolved exclusively via `admins/{uid}` or verified email (`sousaentony@gmail.com` with `email_verified == true`).
4. **System/Catalog Collections**: `market_assets`, `market_data_sources`, `model_registry`, and `admin_settings` are readable by verified signed-in users, but writable ONLY by verified admins.
5. **Immutable Audit Trail**: `audit_logs` can be created by signed-in users for their own actions (`userId == request.auth.uid`), cannot be updated or deleted by non-admins, and can only be listed by the owner (for their own logs) or an admin.
6. **Zero Secret Persistence**: Broker API keys/secrets are NEVER stored in Firestore `broker_connections` or browser storage. Only non-sensitive metadata (`provider`, `environment`, `status`, `label`, `updatedAt`) may be stored.
7. **Temporal & Structural Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`. All IDs match `^[a-zA-Z0-9_\\-]+$` with length <= 128. Every string has an explicit `.size()` cap.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: `POST /users/{uid}` with `{ uid, email, role: "admin", createdAt: serverTimestamp() }`.
2. **Shadow Ghost Field Injection**: `POST /paper_orders/{id}` with valid fields + `{ bypassedRisk: true }`.
3. **Cross-User Watchlist Read/List**: `GET /watchlists` querying `where("userId", "==", "victim_uid")`.
4. **Cross-User Paper Account Tamper**: `PATCH /paper_accounts/{victimId}` attempting `{ balance: 9999999 }`.
5. **Unverified Email Spoof**: Request with `email: "sousaentony@gmail.com"` and `email_verified: false` writing to `/admin_settings/global`.
6. **ID Poisoning**: Creating `/strategies/{1500_char_string}` or `/strategies/bad$id`.
7. **Audit Log Tampering**: Non-admin attempting `PATCH` or `DELETE` on `/audit_logs/{logId}`.
8. **Immutable Owner Swap**: `PATCH /strategies/{id}` changing `userId` to another user's UID.
9. **Terminal State Mutation**: `PATCH /paper_orders/{id}` attempting to modify an order whose existing `status == "FILLED"` or `"CANCELLED"`.
10. **Client Timestamp Forgery**: `POST /risk_events/{id}` with client-supplied `createdAt` not equal to `request.time`.
11. **Oversized String DoW Attack**: `POST /strategies/{id}` with `description` > 2000 characters or `tags` array > 10 items.
12. **Broker Secret Injection**: `POST /broker_connections/{id}` including disallowed field `apiSecret` or `apiKey`.
