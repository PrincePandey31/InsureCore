# InsureCore · Phase 2

Assessment 04 covers account access and insurance record privacy. This is a loopback-only educational sandbox. Use synthetic data. See docs/phase1.md for the historical foundation notes and docs/phase2-results.txt for reference results.

## Install or upgrade

Start Docker Desktop with Linux containers. Use Node 24, Python 3.12 with the Windows launcher, Git and PowerShell. Stop any running InsureCore development terminal with Ctrl+C. Keep the existing .env and PostgreSQL volume. The ZIP contains Install-Phase2.ps1 beside the InsureCore source directory. Extract it outside your working tree.

```powershell
$stage = Join-Path 'P:\' ('InsureCore-Upgrade-' + [guid]::NewGuid())
Expand-Archive "$HOME\Downloads\InsureCore-Phase-2.zip" -DestinationPath $stage
powershell -NoProfile -ExecutionPolicy Bypass -File "$stage\Install-Phase2.ps1" -Destination P:\InsureCore
```

The installer verifies package hashes, checks for local edits to replaced files, copies missing and upgraded source files, then runs setup. It supports an interrupted Phase 1. For a source checkout, or to resume after a network error, run the following from the project directory.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-phase2.ps1
```

Setup runs npm ci, generates Prisma, applies outstanding migrations, seeds the catalogue and demo accounts, then runs type checks and tests. It leaves already seeded passwords unchanged. Keep .local and .env private and backed up with your local database. If credentials differ from existing database accounts, restore the matching .local folder. Never publish it or paste credentials in support messages.

## Use

```powershell
Set-Location P:\InsureCore
Get-Content .\.local\demo.json -Raw | ConvertFrom-Json | Format-Table email,password
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-phase2.ps1
```

Open http://127.0.0.1:3085 and sign in. Use one hostname consistently. Each address ends with @insurecore.example.

| Login prefix | Scope |
|---|---|
| holder | IC-1001 and its synthetic evidence |
| second | IC-1002 and its synthetic evidence |
| agent, underwriter, finance | Assigned policy IC-1001 summary only |
| claims | Assigned policy IC-1001, read evidence and mark reviewed |
| admin | Recent activity and service dashboard, no private documents |

To demonstrate a manual review, use claims before running the verifier. Open the notice, mark reviewed and sign out. As holder, check the review badge. As admin, check the audit events. The automated check also records a review on IC-1001. Repeating it keeps one review and logs further reads.

In another PowerShell terminal run

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-phase2.ps1
```

Expected result is 56 HTTP checks passed, plus the service and catalogue checks. For a 429 wait one minute. For connection failures check docker compose ps and http://127.0.0.1:5085/ready. Stop the start terminal with Ctrl+C, then run docker compose stop to pause dependencies. The Phase 1 stop and test scripts still work.

## API design

Next.js proxies /api/v1 to Express. The catalogue and health endpoints remain public. POST /api/v1/auth/login accepts email and password. POST /api/v1/auth/refresh atomically replaces the random refresh secret stored as a SHA-256 digest. POST /api/v1/auth/logout revokes the current session. POST requests require X-InsureCore set to 1 and an allowed local Origin. The UI supplies both.

Passwords use salted scrypt. The HS256 access JWT lasts ten minutes. Each authenticated request checks the live PostgreSQL session and account, including current role. Sessions have an eight-hour absolute lifetime. Cookies are HttpOnly and SameSite Strict. Redis counts attempts per email and local proxy IP. The proxy shares an IP across clients in this local setup.

GET /api/v1/me returns the current user. GET /api/v1/records filters by holder or staff assignment. GET /api/v1/documents/{id} checks scope and fixture integrity and logs access. POST to that path marks evidence reviewed for assigned claims officers only. The transaction sets the actor before the review trigger appends its event. GET /api/v1/audit limits administrators to the last 20 events.

The synthetic document is generated from a fixture and verified against a stored digest. A review is not claim approval. Uploads, real object storage, underwriting, settlements and full role dashboards come later. Local HTTP cookies lack the Secure flag. Before external deployment, configure HTTPS, strict production origins, secure cookies, secret storage, separate database privileges and removal of demo credentials. The installer does not publish to GitHub.

## Git

With Git identity configured, check that .env and .local are ignored. Stage only reviewed source and documentation.

```powershell
git check-ignore .env .local/demo.json .local/signing.key
git add .gitignore .env.example .github apps services prisma scripts tests docs README.md compose.yaml package.json package-lock.json requirements.txt tsconfig.json
git diff --cached --stat
git commit -m "Add InsureCore login, session rotation, policy access checks and audited evidence review"
```
