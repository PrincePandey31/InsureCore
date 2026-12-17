# InsureCore · Phase 7

InsureCore is a local full-stack insurance operations assessment platform with six role-specific workspaces, policy quotation and underwriting, claim evidence and appeal workflows, signed simulated payments, mock notification delivery and scoped analytics.

Phase 7 adds a restricted PostgreSQL runtime account, stricter authentication boundaries, production frontend security headers, compiled API and standalone frontend builds, private container networks, health checks, dependency advisory checks and a GitHub Actions quality gate.

**Synthetic data only.** This is not a production insurer, payment service or identity verification service. No Ollama, paid APIs, real documents, real funds or external notifications are needed. Public hosting and TLS termination are not enabled by default.

## Windows prerequisites

Node.js 24, Python 3.12, Git, PowerShell, Docker Desktop in Linux-container mode, Chrome or Edge. Existing Phase 1–6 installs can be upgraded. The Docker build needs additional image/cache space; use the development fallback if your laptop is short on disk or memory.

Stop the previous running development terminal with Ctrl+C. If a previous Phase 7 container stack is running, use the Phase 7 stop script before changing modes.

## 1. Install or upgrade

Download the ZIP into Downloads. Extract to a unique staging directory (not directly into the existing project):

```powershell
$stage = "P:\InsureCore-Phase7-$(New-Guid)"
Expand-Archive "$HOME\Downloads\InsureCore-Phase-7.zip" -DestinationPath $stage
powershell -NoProfile -ExecutionPolicy Bypass -File "$stage\Install-Phase7.ps1" -Destination "P:\InsureCore"
```

The installer verifies source hashes against the original Phases 1–6, preserves `.env`, `.local`, `.env.phase7` and the PostgreSQL volume, and stops before overwriting locally modified source requiring manual merge. Setup starts the original dependency containers, applies existing migrations, preserves synthetic logins, runs source/SQL tests, and provisions the new `insure_runtime` login. Phase 7 adds no schema migrations. A 48-character hexadecimal runtime database password is generated locally in `.env.phase7`; **do not commit this file**.

If dependency installation was interrupted, resume from the project:

```powershell
cd P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-phase7.ps1
```

The database owner is used only for setup, migrations and seed/test administration; the Phase 7 API uses the restricted role for normal operations.

## 2. Containerized start

```powershell
cd P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-phase7.ps1
```

The first build pulls the Node, Python, PostgreSQL and Redis base images and compiles the frontend and API. Build time and storage vary. The command checks the resolved Compose topology, waits for all containers to become healthy and verifies actual network exposure. It may recreate the DB/Redis containers to remove their development-mode port mappings; the original named PostgreSQL volume is retained.

Open **http://127.0.0.1:3085**.

| Service | Container port | Host port in containerized mode |
|---|---:|---|
| Web | 3085 | 127.0.0.1:3085 |
| Express API | 5085 | Not published |
| Premium engine | 8181 | Not published |
| Claims analytics | 8182 | Not published |
| PostgreSQL | 5432 | Not published |
| Redis | 6379 | Not published |

The API, frontend and Python containers have explicit non-root users, read-only root filesystems, dropped Linux capabilities and health checks. Only the API receives the mounted signing key. The DB uses `insurecore_pgdata`, the same named volume as the development stack. Redis remains disposable and holds rate-limiting state.

### Lower-storage development fallback

No need to build the four application images. This mode uses the original host-side Next/Express/Python processes but still uses the restricted database account. DB and Redis ports remain loopback-only.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-phase7.ps1 -Development
```

Keep that terminal open; use Ctrl+C to stop. Do not start both modes simultaneously.

## 3. Demo logins

```powershell
Get-Content .\.local\demo.json -Raw | ConvertFrom-Json | Format-Table email,password
```

| Account | Role |
|---|---|
| holder@insurecore.example | Policyholder |
| agent@insurecore.example | Insurance agent |
| underwriter@insurecore.example | Underwriter |
| claims@insurecore.example | Claims officer |
| finance@insurecore.example | Finance officer |
| admin@insurecore.example | Administrator |

The second synthetic holder is for isolation testing. Passwords are generated locally and never packaged. Existing demo passwords are not changed. If a database exists but the credentials file is missing, restore the original local file rather than resetting the database.

## 4. Verify Phase 7

Run from a second PowerShell terminal with the chosen mode running:

```powershell
cd P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-phase7.ps1
```

For the lighter mode add `-Development` to the verifier command. The regression suite checks security headers, CSRF, JWT validation, logout revocation, login throttling, role scoping, quoting, pricing, claims, appeals, simulated settlement, dashboards and a real Chromium desktop/mobile journey. Browser automation uses installed Chrome/Edge rather than downloading its own browser. If needed set `$env:INSURECORE_BROWSER_PATH` to the actual browser executable path.

The suite creates synthetic records and does not delete existing policies/claims. Repeated sign-ins can trigger the one-minute rate limit; wait before retrying. The SQL owner tests and runtime privilege checks run during setup while PostgreSQL is published on loopback, **not** after containerized mode hides its port. Re-running setup requires stopping the containerized stack first.

## 5. Container operations

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\status-phase7.ps1
docker compose --env-file .env --env-file .env.phase7 -f compose.phase7.yaml logs --tail=60 api web engine analytics
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop-phase7.ps1
```

The stop script uses `down` without deleting volumes. Never run a volume-deleting command on your existing data. Do not share logs or environment files containing secrets. For Linux hosts, set `INSURECORE_UID` and `INSURECORE_GID` to the host user's numeric IDs before starting; this lets the non-root API read your private signing-key bind mount.

## 6. CI and GitHub

The Foundation workflow starts isolated dependencies, migrates and seeds synthetic records, runs TypeScript/Python/SQL/privilege tests, builds application images and verifies all six containers, then runs the complete live security and browser regression suite. A second job performs Node and Python-runtime dependency advisory checks. The browser evidence artifact contains synthetic screenshots only.

```powershell
git status
git add .gitignore .dockerignore .github apps services prisma scripts tests docs docker README.md compose.yaml compose.phase7.yaml package.json package-lock.json requirements.txt requirements.runtime.txt tsconfig.json tsconfig.backend.json
git diff --cached --stat
git commit -m "Harden security restrict database runtime role and containerize InsureCore"
git push
```

If no remote is configured, create/connect your InsureCore repository first. In GitHub Actions verify both jobs succeed. Configure the protected main branch to require the quality and dependency advisory checks plus independent review. No GitHub remote, registry, deployment or branch protection was modified by this package.

## 7. Reference verification and security scope

See [Phase 7 test results](docs/phase7-results.txt) and [security/operations notes](docs/phase7-security.md). The reference run uses the compiled API, production standalone Next server, local password-authenticated PostgreSQL and Redis, and Chromium. Docker daemon and hosted GitHub Actions verification are still required on your machine. Phase 6 and all earlier docs are retained.

Phase 8 will focus on controlled deployment, backup/restore, monitoring, incident drills and final project evidence.
