# InsureCore · Phase 4

A local insurance engineering sandbox with a Decimal-based premium engine, date eligibility and claim calculations, versioned pricing snapshots and claims analytics. This release builds on the existing role-based login, quotes, underwriting decisions, issuance, renewals and endorsements. Everything uses synthetic data and no external AI or LLM.

## Upgrade on Windows

Use Node.js 24, Python 3.12, Git, PowerShell and Docker Desktop (Linux containers). Stop the previous InsureCore development terminal with Ctrl+C. Download and extract the new archive into its own staging directory.

```powershell
$stage="P:\InsureCore-Phase4-$(New-Guid)"
Expand-Archive "$HOME\Downloads\InsureCore-Phase-4.zip" -DestinationPath $stage
powershell -NoProfile -ExecutionPolicy Bypass -File "$stage\Install-Phase4.ps1" -Destination "P:\InsureCore"
```

The installer accepts original Phase 1–3 files. It checks source hashes and aborts before copying if replaced files have conflicting local edits. Existing .env, locally generated credentials and PostgreSQL volume are preserved. Migration 004 adds a nullable rating breakdown (legacy quotes keep their prices), immutable quote pricing protection and a claim timestamp index. The installer seeds one additional synthetic policy and four claims only once. Two historical decisions are included to demonstrate processing-time metrics.

If dependency downloads are interrupted after source copying, resume setup:

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-phase4.ps1
```

Start and retrieve the existing demo login credentials:

```powershell
Set-Location P:\InsureCore
Get-Content .\.local\demo.json -Raw | ConvertFrom-Json | Format-Table email,password
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-phase4.ps1
```

Open http://127.0.0.1:3085. Keep the terminal running. Never commit .env or .local.

## Demonstration

1. Sign in as holder or agent and request a quote. Expand Pricing breakdown on the resulting quote. The server uses the PostgreSQL catalogue, not user-provided prices, and calls the Python rating service. Each quote saves a priced snapshot and its rule version.
2. Sign in as underwriter, approve the quote with a reason, then sign in as holder or assigned agent and issue it. Earlier prices are unchanged. For renewal the same rating flow applies to a new quote.
3. As holder or assigned claims officer, open Policies and expand Calculate claim estimate. Select the synthetic policy IC-ANALYTICS-1, use today's date and a loss amount of 14500.25. The expected estimate is 4500.25. Change the date to before start, or a future date, to see eligibility reasons. This read-only preview does not create a claim or authorize a payout.
4. As claims officer, open Claims analytics. Choose the date range and view volumes, average first-decision processing time and indicators with assigned claim references. Administrator sees only aggregate analytics. No other roles can use the claims analytics endpoint.
5. Use the Phase 3 workflow for endorsements. Select a loss date before and after an approved effective date; the preview uses the dated coverage terms at the loss date. See docs/phase3.md for the prior insurance workflow.

## Rule and API details

The reviewed versioned configuration is services/rules/sandbox-rate-v2.json. Rates are synthetic assumptions. See docs/phase4-engine.md for formulas, versioning, API examples and privacy boundaries.

## Verification

In a second PowerShell terminal:

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-phase4.ps1
```

This runs health checks, Phase 2 and Phase 3 regressions and Phase 4 HTTP verification. It creates additional demo quotes, policies and review events. Use the local demo database only. Expected final line: 34 rating and analytics HTTP checks passed. Wait one minute if rate limited. Unit and database checks also run during setup.

For the local correctness benchmark:

```powershell
.\.venv\Scripts\python.exe -m services.benchmark
```

See docs/phase4-results.txt for the reference test run. The reference environment uses local PostgreSQL and Redis processes rather than Windows Docker Desktop. GitHub Actions and interactive browser validation on the learner's machine are still required.

## Git

```powershell
git add .gitignore .env.example .github apps services prisma scripts tests docs README.md compose.yaml package.json package-lock.json requirements.txt tsconfig.json
git diff --cached --stat
git commit -m "Integrate versioned Python insurance rating eligibility and claims analytics"
```

Do not expose the application publicly in this phase. The local Python service endpoints are loopback-only, and authorization is enforced in Express. The Phase 5 scope covers actual claim filing, workflow, evidence and settlement; this release adds only the preview and reporting functionality.
