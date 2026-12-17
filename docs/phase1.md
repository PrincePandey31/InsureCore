# InsureCore · Phase 1

Local educational sandbox for insurance software. Use synthetic data only. The first milestone displays a live catalogue and health checks. No login, policy issuance, claim decisions, uploads or payouts are enabled.

## Windows quick start

Use a new P:\InsureCore directory. Install Git, Node.js 24 LTS with npm, Python 3.12 with py launcher and Docker Desktop with Linux containers and Compose v2 or newer. Start Docker Desktop. Use PowerShell from the extracted root containing package.json.

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\setup-phase1.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-phase1.ps1
```

Wait for the green setup confirmation before starting. Keep start running and open http://127.0.0.1:3085. In a second terminal run

```powershell
Set-Location P:\InsureCore
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\verify-phase1.ps1
```

Expect 4 of 4 ready and three products. Start and verify are sufficient on subsequent days. Press Ctrl+C in the start terminal before running the stop script. PostgreSQL data persists.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\stop-phase1.ps1
```

The installer creates .env once with random local credentials, creates .venv, starts only PostgreSQL and Redis in containers, installs locked npm dependencies, migrates, seeds, tests and initializes Git. npm cache and the virtual environment stay inside this directory. Docker images use Docker Desktop's storage. Do not share .env or remove it while keeping the database volume. Use a clean shell without pre-existing DATABASE_URL, REDIS_URL, POSTGRES_PASSWORD or REDIS_PASSWORD overrides.

## Local checks

Run scripts\test-phase1.ps1 using the same PowerShell command as setup to repeat type checks, API and Python tests and database checks. Run npm.cmd run build separately with the dev server stopped. docs/test-results.txt contains a reference run. Capture your own output for the evaluator.

| Address on 127.0.0.1 | Purpose |
|---|---|
| 3085 | Next.js UI and same-origin proxy |
| 5085/health | Express process |
| 5085/ready | HTTP 200 if four dependencies respond, otherwise 503 |
| 5085/api/v1/products?limit=3 | Active catalogue ordered by code, limit 1–50 |
| 8181/docs | FastAPI deductible preview |
| 8182/docs | FastAPI volume counts |
| 55485 and 56385 | PostgreSQL and Redis respectively |

```powershell
Invoke-RestMethod http://127.0.0.1:5085/ready
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8181/v1/preview -ContentType application/json -Body '{"amount":"8000.25","deductible":"5000","limit":"500000"}'
```

Expected preview amount is 3000.25. This example applies the deductible before the cap. It makes no eligibility or payment decision.

## Troubleshooting

- If a port is busy, inspect it with Get-NetTCPConnection -State Listen -LocalPort 3085,5085,8181,8182,55485,56385. No script terminates unrelated processes. Docker ports may already belong to this project. Check docker compose ps.
- If setup fails during downloads, check network connectivity and rerun setup after stopping any InsureCore dev process. npm ci refreshes this project's node_modules. Avoid simultaneous setup runs.
- If a container is unhealthy, run docker compose logs --tail 40 db redis. Preserve the original .env and data volume. Do not run down -v.
- For a failed readiness check inspect the start terminal and /ready. The initial Next.js compilation may take time. Retry verify after the page loads.
- If Python discovery fails, install Python 3.12 and check py -0p. No global activation or permanent execution policy change is required.

## Git and assessment evidence

Setup initializes main locally. With your Git identity configured, review staged paths before committing. Do not commit .env.

```powershell
git add .gitignore .env.example compose.yaml prisma scripts package.json package-lock.json requirements.txt tsconfig.json
git diff --cached --stat
git commit -m "Set up InsureCore schema, migration and local development tools"
git add apps services tests docs README.md .github
git diff --cached --stat
git commit -m "Add service dashboard, catalogue API, Python previews and foundation checks"
git status
```

For a new empty repository, set origin to the assigned URL and push main. For an existing repository, create a feature branch from its current base and integrate through a pull request. Never force push. See docs/assessments.md for governance steps.
