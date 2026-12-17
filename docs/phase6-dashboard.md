# Phase 6 dashboard contract

GET /api/v1/dashboard requires a valid session. Role and account ID come from the authenticated server session, never query parameters. A single PostgreSQL statement scopes policies to holders/assigned staff; quotes to holder/agent/underwriter; endorsements to policy scope; claims and payments to permitted roles and policy scope. Administrative metrics use aggregate platform scope and omit individual recent rows. The endpoint returns `role`, `metrics`, `distribution`, `recent`, and `scope`. It has no mutation side effects.

| Role | Four metrics | Distribution | Recent rows |
|---|---|---|---|
| Holder | active policies, renewals within 30 days, pending quotes, open claims | claim states | next five policies by expiry |
| Agent | distinct assigned customers with policies, active policies, pending quotes, approved quotes | quote states | five latest quotes |
| Underwriter | pending quotes, pending endorsements, assigned appeals, active policies | quote states | five latest quotes |
| Claims | new managed claims assigned to reviewer, managed claims in review assigned to reviewer, open assigned claims, settled assigned claims | claim states | five recent assigned claims |
| Finance | approved managed claims eligible for settlement creation/retry, pending payments, failed payments, simulated paid INR | payment states | five recent assigned claims |
| Admin | enabled accounts, active policies, open claims, pending/failed notifications | platform claim states | none (administrative navigation instead) |

Active policies are issued and within current database date; open claims are submitted/review/appealed. Historical read-only claims contribute to portfolio aggregate counts. Finance ready for settlement includes retryable failures; failed payment count may overlap. Admin access to platform aggregates does not allow raw policyholder/claim workflow records.

Search is case-insensitive and local to currently loaded records. Policy, quote and claim list APIs retain their previous maximum of 100 results; archive and audit retain their previous limits. Pagination is eight loaded records per page, not server-side cursor pagination. Metrics are calculated from all rows within the role's scope, so they may exceed loaded list counts. Review or action buttons do not override backend role and assignment checks. CSV export is from the currently displayed aggregate report, with date range and scope, no individual claim references. Derived indicators are advisory, not fraud determinations.

The responsive frontend uses Next.js and React, lucide icons, keyboard-accessible controls, session renewal, native forms and mobile sidebar navigation. The hash-based navigation supports browser back/forward and rejects inaccessible sections. Existing backend authentication, idempotency and transaction constraints remain in place. All integrations remain synthetic and loopback-only.

Reference verification uses Linux PostgreSQL, Redis and a local Chromium binary. Windows Docker setup and GitHub-hosted Actions must also be verified by the learner. No hosted infrastructure, real payment gateway, identity service, mail or SMS provider is provisioned.
