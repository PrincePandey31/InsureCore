# Assessment 03 · Insurance database

Express owns PostgreSQL writes. Prisma supplies typed catalogue queries and deploys versioned SQL. The SQL migration is authoritative for checks, indexes and triggers, including rules Prisma cannot describe. Do not replace it with db push. The pg driver exercises raw SQL invariants independently in tests/database.mjs. Redis is disposable and currently only checked for readiness. Both Python services are stateless.

Products own coverage options. A policy selects a product, holder, inclusive dates, insured parties and premium revisions. A claim references a covered party and an option on that same product through composite keys. Each claim can have several documents and decisions and at most one payment. Money is INR with two decimal places. Document rows store a key and hash only.

The seed transaction skips existing unique keys. Claim request keys and one payment per claim prevent duplicate inserts even when requests race. Payment retries must reuse the existing row. Full idempotent response handling and conditional state updates still belong to the workflow phase. Date order is checked here. Eligibility at loss time, coverage snapshots, decision permissions and payment authorization remain future business rules.

Row triggers append changes in the same transaction, with identifiers, action, database login or transaction-local app.actor, and timestamp. Ordinary UPDATE, DELETE and TRUNCATE on audit are rejected. This is a local owner account. A database administrator can bypass triggers. Before external use separate migration/runtime privileges, protect the actor identity and export logs to independently protected storage.

To demonstrate, run npm run test:db after seeding. It inserts a temporary lifecycle and tests duplicate settlement, invalid dates, premium and coverage constraints, and audit protections using savepoints. The outer transaction rolls back. For inspection run docker compose exec db psql -U insure -d insurecore and execute

```sql
SELECT entity, action, count(*) FROM audit GROUP BY entity, action;
SELECT product, code, limit_amount, deductible FROM coverage ORDER BY product;
```

Use incremental migrations and test against a copy first. Back up before schema changes. If deployment fails, inspect migration status and the transaction outcome before resolving a failed migration. Never reset a shared database.

# Assessment 10 · Change governance

Local groundwork includes a PR template, a GitHub Actions check and commit instructions. Remote enforcement and review evidence are pending.

1. Create a tracked issue for each change. Branch from main using feature/<issue>-<description>.
2. Configure a main branch ruleset requiring a pull request, an independent approval, stale review dismissal and the successful Foundation check. Block force pushes and deletion. Assign real reviewers for /prisma/migrations/ and /services/engine.py through CODEOWNERS and require their review.
3. Attach boundary tests, a migration recovery plan and before/after rating examples for changed rules. Link the issue in the PR. Keep the reviewed diff and successful CI run.
4. After merge, tag the verified commit with git tag -a v0.1.0 -m "InsureCore foundation" and push the tag to the designated remote. Record the release URL, commit SHA and evidence. No remote changes were made by setup.

Full authentication, role dashboards, underwriting, claims workflows, documents, external integrations, release automation, cloud deployment and incident drills are outside Phase 1.
