# InsureCore · Phase 5

A local educational insurance workspace. This release adds a transactionally enforced claim workflow, protected evidence, synthetic identity checks, independent appeal review, a signed payment sandbox and mock email/SMS delivery. No real claims, identity documents, payments, or messages are processed.

## Windows installation

Use Node.js 24, Python 3.12, Git, PowerShell and Docker Desktop (Linux containers). Stop the previous development terminal with Ctrl+C. Download and extract the ZIP to a separate directory.

```powershell
$stage="P:\InsureCore-Phase5-$(New-Guid)"
Expand-Archive "$HOME\Downloads\InsureCore-Phase-5.zip" -DestinationPath $stage
powershell -NoProfile -ExecutionPolicy Bypass -File "$stage\Install-Phase5.ps1" -Destination "P:\InsureCore"
```

The installer accepts original Phase 1–4 files, checks hashes, and copies missing/upgraded source files. It preserves .env, .local and the database volume. Conflicts in changed files stop copying for manual review. Migration 005 adds managed claim details, evidence object storage, identity and appeal history, idempotency ledger, payment events, notifications and state constraints. Existing claims remain visible as read-only historical fixtures in the new claims workspace. No old data is removed.

Resume an interrupted setup after the files are copied:

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-phase5.ps1
```

Start the application:

```powershell
Set-Location P:\InsureCore
Get-Content .\.local\demo.json -Raw | ConvertFrom-Json | Format-Table email,password
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-phase5.ps1
```

Open http://127.0.0.1:3085. Keep the terminal open. Only use synthetic information. Do not publish .local or .env.

## Manual demonstration

1. Sign in as holder@insurecore.example. In My claims, select an assigned policy with today's date inside its term (for example IC-ANALYTICS-1), report a synthetic loss, and submit. The estimate is calculated using the Python engine from the policy terms at the loss date. Use one managed claim per policy, coverage and loss date. If that incident already exists, use another valid date or issue a separate demo policy.
2. In the new claim, verify synthetic identity. Simulate a mismatch first if desired. Upload a synthetic TXT, PDF, PNG or JPEG file up to 1 MiB. For example create a note using the command below (save outside the Git project). The system accepts at most five distinct files per managed claim.
3. Sign out and sign in as claims@insurecore.example. Open the claim, download the evidence, mark it reviewed and start review. Approve or reject with a reason. An approval requires verified identity, at least one evidence file, all evidence reviewed and a positive stored estimate. A rejection records a reason.
4. To demonstrate an appeal, reject a reviewed claim, sign in as holder and submit an appeal reason. Sign in as underwriter@insurecore.example to review the appeal and approve or reject. A claims officer cannot decide the appeal. A single appeal is permitted.
5. As finance@insurecore.example, open an approved claim, create a settlement and simulate failed payment. Retry the settlement to increment its attempt. Simulate success to mark the claim settled. No external funds are transferred.
6. As admin@insurecore.example, open Notification sandbox. Simulate a failed email or SMS delivery and retry it with success. Check the activity and analytics panels. No real notifications are sent.

```powershell
Set-Content -Path "$HOME\Downloads\synthetic-incident.txt" -Value "Synthetic assessment evidence only" -Encoding UTF8
```

## Verify

In a second terminal run:

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-phase5.ps1
```

The script exercises all previous regressions plus the claims and integration workflow, including concurrent approval and settlement requests, evidence privacy, identity mismatch, rejection, appeal, signature tampering, replay and retry. It creates additional synthetic policies, claims, payment events and notifications. Use only the local demo database. Wait one minute if repeated sign-ins trigger the rate limit. The expected final line is 82 claims and integration HTTP checks passed.

The original API, Python and database tests run during setup. The reference output is in docs/phase5-results.txt. Local Linux PostgreSQL and Redis processes were used for verification; full Windows Docker installation, GitHub-hosted Actions and manual browser clicks still require learner verification.

## Architecture and API

See docs/phase5-workflow.md for transitions, authorization, integration contracts and limitations. Prior documents are preserved at docs/phase1.md through docs/phase4.md. The system remains loopback-only. Evidence is stored in a transactionally linked PostgreSQL bytea object store, with file type checks, size limits and SHA-256 verification. The payment, identity, email and SMS integrations are deliberately local sandbox adapters and do not require vendor accounts. No malware scanning, real identity or external payment provider is integrated.

## Git

```powershell
git add .gitignore .env.example .github apps services prisma scripts tests docs README.md compose.yaml package.json package-lock.json requirements.txt tsconfig.json
git diff --cached --stat
git commit -m "Implement secure claims workflow appeals evidence and signed settlement sandbox"
```

Phase 6 will consolidate and improve the six role-based dashboards. Deployment security and remote monitoring remain later work.
