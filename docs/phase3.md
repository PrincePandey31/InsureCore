# InsureCore · Phase 3

Insurance quote, underwriting and policy lifecycle sandbox. This release extends Phases 1–2 and retains the existing database, users, generated passwords and login flows.

## Windows installation

Use Docker Desktop (Linux containers), Node.js 24, Python 3.12, Git and PowerShell. Stop the previous InsureCore development terminal using Ctrl+C. Extract the ZIP to a separate temporary directory.

```powershell
$stage="P:\InsureCore-Phase3-$(New-Guid)"
Expand-Archive "$HOME\Downloads\InsureCore-Phase-3.zip" -DestinationPath $stage
powershell -NoProfile -ExecutionPolicy Bypass -File "$stage\Install-Phase3.ps1" -Destination "P:\InsureCore"
```

The upgrade accepts Phase 1 or 2 source files and does not overwrite unrelated local files. It verifies source hashes and checks for conflicting local edits before copying. It preserves .env, .local and the database volume. If setup is interrupted by a download problem, resume from P:\InsureCore with scripts\setup-phase3.ps1.

```powershell
Set-Location P:\InsureCore
Get-Content .\.local\demo.json -Raw | ConvertFrom-Json | Format-Table email,password
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-phase3.ps1
```

Website http://127.0.0.1:3085. Keep the terminal running. Demo accounts use individually generated passwords. Never commit .local or .env.

## Use the application

1. Sign in as holder@insurecore.example. Open Quotes. Select a product and start date and submit.
2. Sign out and sign in as underwriter@insurecore.example. Open Quotes and review. Approve or reject with a reason.
3. Sign in as holder or the assigned agent, open Quotes and select Issue policy on an approved quote. The resulting policy appears in Policies.
4. From Policies, request a renewal. Review and approve the new renewal quote as underwriter, then issue as holder or agent. The new term starts the day after the old term ends.
5. From Policies, select Change deductible on an issued policy. Select a future date inside the policy term, a different nonnegative deductible below the limit, and a reason. Underwriters can approve or reject from Endorsements. Approved changes appear in coverage history. The old terms are retained and the new deductible applies on its effective date.
6. Claims and finance staff can view assigned policy summaries. Existing evidence privacy and administrative audit functions remain available. The seven seeded logins and roles are described in docs/phase2.md.

## Implementation

- PostgreSQL migration 003 adds quotes, dated policy coverage snapshots and endorsements. The migration backfills STANDARD snapshots for existing demo policies. The demo seeder creates snapshots when installing from scratch. The original migrations remain unchanged.
- Scope is checked on every server operation. In the educational sandbox, new requests route to enabled staff, preferring staff already assigned to the holder. Agent quote creation is limited to customers with assigned policies. Underwriter approval is separate from issuance. Existing assignments are preserved.
- Annual premium is a provisional demonstration rate of 2% of the catalogue coverage limit using PostgreSQL exact decimals. Rules are tagged sandbox-rate-v1. The configurable Python rating and eligibility engine is planned for Phase 4. The deductible endorsement intentionally changes only the deductible and does not reprice premiums at this stage.
- One transaction inserts an issued policy, insured party, premium, coverage terms, staff assignments and the quote link. A locked quote prevents simultaneous duplicate issuance. Request keys are scoped to requester and reused with identical inputs. One pending/approved/issued renewal per predecessor and one pending endorsement per policy are allowed. Approval of an endorsement appends a dated immutable terms row.
- Renewals create a new policy record and retain the original. Issued policy status is recorded, displayed dates determine its term; expiry automation, broader eligibility rules and claims integration are later work. No real insurance decisions, payments or coverage guarantees are made.
- Audit triggers use the authenticated account actor for transactional changes. The Phase 2 limitations on local HTTP and database owner permissions remain. Do not deploy this release publicly.

## API summary

Authenticated paths below use /api/v1 prefix. Mutations use POST with the X-InsureCore: 1 header, JSON body and approved local Origin. UUIDs identify records. Dates use YYYY-MM-DD.

| Method and path | Purpose |
|---|---|
| GET /products | Public product catalogue |
| GET /customers | Agent's assigned customers |
| GET /quotes | Scoped quotes |
| POST /quotes | product, coverage_code, starts, request_key; holder required for agent |
| POST /quotes/{id}/decision | Assigned underwriter, approve boolean, reason |
| POST /quotes/{id}/issue | Approved quote, empty JSON object |
| GET /policies | Scoped policies and dated terms |
| POST /policies/{id}/renew | request_key |
| GET /endorsements | Scoped endorsement history |
| POST /policies/{id}/endorsements | effective, deductible (decimal string), reason, request_key |
| POST /endorsements/{id}/decision | Assigned underwriter, approve boolean, reason |

Invalid inputs return 400, authentication 401, role denial 403, inaccessible records 404 and invalid transitions or duplicates 409. List results have a bounded size for this sandbox.

## Verification

From a second terminal run

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-phase3.ps1
```

This runs the original health and access checks, then exercises quote creation, denial, review, concurrency, issue, renewal, endorsement and audit. It creates additional synthetic test policies and audit events intentionally. Repeating it creates more synthetic records. Run against the local demo database only. If rate-limited, wait a minute. Test logs in docs/phase3-results.txt record the reference run.

## Git

```powershell
git add .gitignore .env.example .github apps services prisma scripts tests docs README.md compose.yaml package.json package-lock.json requirements.txt tsconfig.json
git diff --cached --stat
git commit -m "Implement insurance quote underwriting policy issuance renewals and endorsements"
```

See docs/assessments.md for change governance. Assessment 02 is partially delivered here; claims, appeal and settlement APIs arrive in Phase 5. GitHub push, CI run and cloud hosting remain the learner's environment checks.
