# InsureCore · Phase 6

InsureCore is a local, full-stack insurance operations assessment platform. Phase 6 delivers a responsive, role-specific workspace for the six roles, data-driven portfolio metrics, visual status summaries, searchable records, status filtering, pagination, and aggregate CSV reporting. The existing policy lifecycle, underwriting, claim, evidence, appeal and settlement workflows remain enforced by the backend.

**Synthetic assessment environment:** no real documents, identity data, insurance sales, bank transfers or notifications. No Ollama or external API keys are required.

## Windows installation

Use Node.js 24, Python 3.12, Git, PowerShell, Docker Desktop (Linux containers) and a locally installed Chrome or Edge browser for the browser verifier. Stop the previous development terminal with Ctrl+C. Download the ZIP into Downloads and extract it into a separate staging directory:

```powershell
$stage="P:\InsureCore-Phase6-$(New-Guid)"
Expand-Archive "$HOME\Downloads\InsureCore-Phase-6.zip" -DestinationPath $stage
powershell -NoProfile -ExecutionPolicy Bypass -File "$stage\Install-Phase6.ps1" -Destination "P:\InsureCore"
```

The installer checks source hashes against original Phases 1–5, preserves .env, .local and the database volume, and stops before copying if a changed file needs manual merging. There is no Phase 6 schema migration; all five existing migrations remain in place. If dependency installation is interrupted, resume:

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-phase6.ps1
```

Start the application and keep the terminal open:

```powershell
Set-Location P:\InsureCore
Get-Content .\.local\demo.json -Raw | ConvertFrom-Json | Format-Table email,password
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-phase6.ps1
```

Open http://127.0.0.1:3085. Passwords are generated locally and preserved across upgrades. Never commit .local or .env.

## Six workspaces

| Demo account | Role | Available workspace |
|---|---|---|
| holder@insurecore.example | Policyholder | Overview, My policies, My quotes, Endorsements, My claims, Evidence archive |
| agent@insurecore.example | Insurance agent | Overview, Customer quotes, Assigned policies, Endorsements |
| underwriter@insurecore.example | Underwriter | Overview, Quote reviews, Endorsement reviews, Appeals, Assigned policies |
| claims@insurecore.example | Claims officer | Overview, Claims queue, Assigned policies, Claims analytics, Evidence archive |
| finance@insurecore.example | Finance officer | Overview, Settlements, Assigned policies |
| admin@insurecore.example | Administrator | Overview, Claims reports, Notifications, Audit history, System health |

The second synthetic holder (second@insurecore.example) exists for isolation testing. Sidebar navigation and primary actions depend on the signed-in role. Direct hash changes cannot reveal a prohibited view; API authorization remains the authoritative security boundary. Mobile navigation is available through the menu button.

## Demonstration

1. As the agent, create a quote for the assigned holder. The Python engine calculates a synthetic premium. The underwriter approves using a decision reason; the agent or holder issues the policy.
2. As the holder, review the policy portfolio and use search or the status filter. File a claim with a valid loss date, amount and synthetic incident description.
3. Verify synthetic identity and upload a TXT, PDF, PNG or JPEG file up to 1 MiB. Only synthetic data is permitted.
4. As the claims officer, review evidence, start review and record an approve/reject decision. Approval requires verified identity, all evidence reviewed and a positive stored estimate. If rejected, the holder can appeal; the assigned underwriter independently decides the appeal.
5. As the finance officer, open Settlements, create a settlement from an approved claim and simulate success or failure. Failed settlements can be retried. To see paid claims, change the status filter to Settled.
6. As the administrator, view aggregate claims reporting and export the selected date range as CSV. Check notifications, audit history and System health. Notification delivery remains mocked.

```powershell
Set-Content "$HOME\Downloads\synthetic-incident.txt" "Synthetic assessment evidence only" -Encoding UTF8
```

## Verification

Run in a second terminal with the project running:

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-phase6.ps1
```

This runs service readiness, access control, lifecycle, rating, claims and integration regression checks; then verifies role dashboard metrics and a real Chromium desktop/mobile browser flow. It creates additional synthetic records. Use only the demo database. Wait one minute between repeated verification runs if rate limiting occurs.

Browser detection checks Edge/Chrome on Windows and Chrome/Chromium on Linux. If detection fails, specify the executable:

```powershell
$env:INSURECORE_BROWSER_PATH="C:\Program Files\Google\Chrome\Application\chrome.exe"
npm.cmd run verify:browser
```

The browser verifier stores synthetic screenshots in .local/phase6-evidence (gitignored). It does not download a bundled browser. Unit, Python and DB checks run in setup. Reference results appear in docs/phase6-results.txt.

## Architecture

- Next.js / React and TypeScript frontend on 3085
- Express API on 5085, same-origin frontend proxy
- FastAPI rating engine on 8181 and claims analytics on 8182
- PostgreSQL and Redis on Docker loopback ports 55485 and 56385
- Prisma migration history, scoped SQL queries, audit history and signed sandbox adapters

See docs/phase6-dashboard.md for dashboard contracts and limits. Phases 1–5 are documented in docs/phase1.md through docs/phase5.md and their detailed workflow files.

## Git

```powershell
git add .gitignore .env.example .github apps services prisma scripts tests docs README.md compose.yaml package.json package-lock.json requirements.txt tsconfig.json
git diff --cached --stat
git commit -m "Build responsive role dashboards search filtering and aggregate reports"
git push
```

If no remote is configured, create the InsureCore repository on GitHub and add your remote first. Phase 7 will strengthen deployment, quality gates, security and operational verification.
