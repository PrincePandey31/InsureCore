# Phase 7 · Security and operations

## Deployment topology

```mermaid
flowchart TD
  Browser["Browser · localhost 3085"] --> Web["Next.js web"]
  Web --> API["Express API"]
  API --> DB["PostgreSQL"]
  API --> Redis["Redis"]
  API --> Engine["Premium engine"]
  API --> Analytics["Claims analytics"]
```

The web and API share the edge bridge. The API, database, Redis and Python services share an internal data bridge. Only web binds a host port (127.0.0.1:3085). The built Next server forwards same-origin /ready and /api/v1 requests to the private API. PostgreSQL data persists in the existing named volume. The owner credentials are not provided to API, web or Python containers.

## Security controls and remaining boundaries

| Area | Phase 7 control | Limit |
|---|---|---|
| Authentication | SHA-256 refresh digests, signed 10-minute access JWT, issuer/audience and UUID claims validation, session check on each protected request | Existing 8-hour session duration; no MFA or account recovery workflow |
| Logout | Revoke using valid refresh digest or valid access session identity; clear both cookies | Cannot revoke via a fully expired access token alone |
| Browser cookies and CSRF | HttpOnly + SameSite Strict, exact approved origin and custom header on unsafe methods, optional Secure cookies for explicitly configured HTTPS origins | Loopback HTTP demo defaults to non-Secure; TLS/public reverse proxy not configured |
| Browser response policy | No framing, nosniff, no referrer, disabled camera/mic/geolocation, production CSP without unsafe-eval | Next bootstrap currently requires inline scripts/styles; not a nonce-based CSP |
| Rate limiting | Atomic Redis counters for login IP/account and refresh IP; fail closed when Redis is unavailable | Proxy IP limit shared by requests through that proxy; Redis restart resets counters; no WAF |
| Database | Non-superuser, no schema create, no account updates, no migration reads, no audit deletes/updates/truncation, column-scoped workflow updates | Shared runtime role is not per-user row security; authorization remains in API. Triggers permit runtime audit inserts, so this is not tamper-proof independent storage |
| Evidence | Prior type allowlist, size limit and hash validation, access scope, attachment headers | No malware scanner or true document verification; synthetic only |
| Containers | Read-only app roots, no-new-privileges, dropped capabilities, non-root, health checks, private service topology, bounded app log rotation | Base images use version tags rather than immutable digests; actual local Docker/CI deployment must be validated |
| Secrets | .env, .env.phase7, .local excluded from Git and Docker build context; only API mounts signing key; generated runtime password | Local files require OS-level protection; no managed secrets/KMS or automated rotation |
| Dependencies | npm advisory gate (including development dependencies) and Python runtime pip-audit gate | Checks are point-in-time, not proof of no vulnerabilities; OS image scans and SBOM release attestation not included |

The new PostgreSQL role is provisioned outside migration history using the existing owner connection. It is not an owner, superuser or member of other roles. It has SELECT on named domain tables and only workflow INSERT/UPDATE grants; PostgreSQL row locking of a policy requires UPDATE on at least one column, so the runtime may update policy status, although API workflow code does not expose arbitrary SQL. Database audit history remains append-only; a database owner may circumvent it, and a compromised runtime could forge new audit rows. The provisioner reconciles grants, requires the original .env.phase7 if the role exists, and never resets user/demo passwords. Existing migration checksums remain unchanged.

## Dependency resolution

The advisory check originally reported vulnerable transitive versions of effect and deepmerge-ts inside Prisma configuration tooling. Targeted overrides pin effect 3.22.1 and deepmerge-ts 8.0.2 while retaining Prisma 6.19.3. Clean installation, Prisma Client generation, migrations and runtime tests are re-run to guard compatibility. The audit is an advisory snapshot, not a certification. Do not use npm audit fix --force blindly: it may upgrade Prisma across a major version and require schema/client changes.

## Configuration

- `DATABASE_URL`, `REDIS_URL`: existing development settings supplied to owner tools; Compose constructs the runtime URL with the generated restricted role and internal service names.
- `INSURECORE_SIGNING_KEY_FILE`: optional file path, defaults to .local/signing.key; exactly 32 bytes encoded in hex.
- `INSURECORE_WEB_ORIGINS`: exact comma-separated origins. By default only http://127.0.0.1:3085 and http://localhost:3085 are accepted.
- `INSURECORE_SECURE_COOKIES=true`: requires explicit HTTPS origins. Configure only after a working HTTPS reverse proxy has been separately deployed and checked.
- `ENGINE_URL`, `ANALYTICS_URL`: private service origins.
- `INSURECORE_API_ORIGIN`: build-time Next proxy destination; internal container destination defaults via Dockerfile to http://api:5085.
- `INSURECORE_UID`, `INSURECORE_GID`: optional Linux host numeric ownership for the signing-key mount.

## Change governance and release

For a branch change, run the tests in setup, open a pull request, and require the two Foundation workflow jobs. Attach verification results, synthetic screenshots and migration/recovery impact. Review changes to role grants, auth, payment adapters and pricing rules. No hosted deployment is authorized by this phase. The default stack binds to loopback only.

When checking Docker status, use the matching compose file and both environment files. If a service is unhealthy, inspect bounded logs, verify key file readability, confirm disk capacity, verify isolated database setup and re-run the start command. Never delete the named volume as a troubleshooting shortcut. For upgrades, back up your database and local credentials first; Phase 8 will include a verified backup and restore workflow.

## Assessment evidence

Reference evidence tests source, SQL permission denial, production proxy response security, login throttle, role scoping and the complete desktop/mobile browser journey. The browser evidence generated on the user's machine is under .local/phase7-evidence by default (or set INSURECORE_SCREENSHOTS_DIR). CI uses .local/phase7-evidence.
