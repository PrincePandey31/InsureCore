# InsureCore

### Digital Insurance Policy, Underwriting & Claims Management Platform

![Project](https://img.shields.io/badge/Project-InsureCore-2563EB)
![Next.js](https://img.shields.io/badge/Next.js-Frontend-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?logo=node.js&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)
![Phase](https://img.shields.io/badge/Development-Phase%208-green)

## About the Project

InsureCore is a full-stack insurance operations management platform that I developed to simulate the complete lifecycle of insurance policies, underwriting, claims processing, and financial settlements.

The platform provides a centralized workspace where policyholders, insurance agents, underwriters, claims officers, finance officers, and administrators can perform their respective operations through role-based dashboards.

The project focuses on secure authentication, business workflow automation, database integrity, premium calculation, claims analytics, transaction consistency, and reliable deployment.

InsureCore was developed as an advanced technical assessment and enterprise application portfolio project using a modern web development stack and Python-based processing services.

> InsureCore is an educational platform that uses synthetic insurance records, simulated identity verification, and sandbox payments. It is not intended for real-world insurance processing.

---

## Table of Contents

- [Project Objectives](#project-objectives)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [User Roles](#user-roles)
- [Insurance Workflow](#insurance-workflow)
- [Screenshots](#screenshots)
- [Project Structure](#project-structure)
- [Database Architecture](#database-architecture)
- [Premium Calculation Engine](#premium-calculation-engine)
- [Claims Analytics](#claims-analytics)
- [Security](#security)
- [Installation](#installation)
- [Demo Accounts](#demo-accounts)
- [How to Use](#how-to-use)
- [API Overview](#api-overview)
- [Testing](#testing)
- [Deployment](#deployment)
- [Backup and Recovery](#backup-and-recovery)
- [Monitoring and Incident Management](#monitoring-and-incident-management)
- [Development Phases](#development-phases)
- [Technical Assessments](#technical-assessments)
- [Limitations](#limitations)
- [Future Enhancements](#future-enhancements)
- [Author](#author)

---

## Project Objectives

- Build an enterprise-style insurance management application.
- Digitize insurance quote generation and policy issuance.
- Automate underwriting and claims processing workflows.
- Implement role-based and record-level access control.
- Develop a deterministic premium calculation engine.
- Provide analytical insights into insurance claims.
- Maintain transactional consistency and database integrity.
- Prevent duplicate policy issuance and financial settlements.
- Implement secure sandbox payment processing.
- Support containerized deployment and CI/CD.
- Implement database backup, recovery, and incident management.

---

## Key Features

### Authentication and Authorization

- Secure email and password authentication.
- Scrypt password hashing.
- JWT-based access tokens.
- Refresh token rotation.
- Session revocation.
- Role-based access control.
- Record-level authorization.
- Login rate limiting.
- Secure HTTP-only cookies.
- Origin validation and CSRF protection.

### Insurance Policy Management

- Insurance product catalogue.
- Insurance quote generation.
- Premium calculation.
- Underwriting approval.
- Policy issuance.
- Policy renewals.
- Policy endorsements.
- Coverage management.
- Historical policy coverage tracking.
- Policyholder portfolio management.

### Underwriting Management

- Quote review and assessment.
- Customer eligibility verification.
- Premium and coverage review.
- Quote approval or rejection.
- Endorsement review.
- Independent claim appeal review.

### Claims Management

- Claim submission.
- Claim eligibility validation.
- Supporting evidence submission.
- Document integrity verification.
- Claim assessment.
- Claim approval and rejection.
- Claim appeal management.
- Claims status tracking.
- Historical coverage validation.

### Settlement Management

- Approved claim settlement processing.
- Sandbox payment simulation.
- Payment success and failure scenarios.
- Signed payment callbacks.
- Controlled payment retries.
- Duplicate settlement prevention.
- Transaction integrity checks.

### Analytics and Reporting

- Insurance claims summaries.
- Claims processing statistics.
- Policy and claim reporting.
- Advisory risk indicators.
- Processing time analysis.
- CSV report export.
- Administrative audit history.
- Application readiness dashboard.

### DevOps and Operations

- Docker containerization.
- Docker Compose orchestration.
- GitHub Actions workflows.
- Database migrations.
- Automated testing.
- Dependency health checks.
- Temporary HTTPS deployment.
- PostgreSQL backup and restore.
- Operational monitoring.
- Controlled incident simulation.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS |
| State and Data Fetching | TanStack React Query |
| Icons | Lucide React |
| Backend | Node.js, Express.js |
| Backend Language | TypeScript |
| Python Services | Python, FastAPI |
| Database | PostgreSQL 17 |
| ORM and Migrations | Prisma |
| Database Driver | node-postgres |
| Cache and Rate Limiting | Redis |
| Authentication | JWT, JOSE, Scrypt |
| Input Validation | Zod, Pydantic |
| Frontend and Backend Testing | Vitest |
| Python Testing | Pytest |
| Browser Testing | Playwright Core, Chromium |
| Containerization | Docker, Docker Compose |
| CI/CD | GitHub Actions |
| Demo Deployment | Cloudflare Tunnel |
| Version Control | Git and GitHub |

---

## System Architecture

InsureCore follows a service-oriented architecture in which the business API manages insurance workflows and communicates with dedicated Python services for premium calculation and claims analytics.

```mermaid
flowchart TD
    U[Users] --> W[Next.js Frontend]
    W --> A[Express REST API]
    A --> DB[(PostgreSQL)]
    A --> R[(Redis)]
    A --> P[FastAPI Premium Engine]
    A --> C[FastAPI Claims Analytics]
    A --> S[Sandbox Settlement Processing]
    A --> AU[Audit and Reporting]
    DB --> B[Database Backup and Recovery]
```

### Architecture Components

#### Frontend

Provides responsive role-specific workspaces, insurance forms, policy management, claim processing, charts, reports, and authentication screens.

#### Backend API

Handles authentication, authorization, insurance business rules, transactional operations, data validation, and communication with Python services.

#### Premium Engine

A dedicated Python service that calculates insurance premiums using deterministic, versioned business rules and decimal arithmetic.

#### Claims Analytics Service

Processes synthetic claims information to generate aggregate reports, processing statistics, and explainable advisory risk indicators.

#### PostgreSQL

Acts as the authoritative data source for accounts, insurance products, policies, claims, payments, sessions, and audit records.

#### Redis

Supports rate limiting and application infrastructure.

---

## User Roles

InsureCore provides six distinct user roles.

| Role | Responsibilities |
|---|---|
| Policyholder | Requests quotes, manages policies, submits claims, uploads evidence, and tracks settlements |
| Insurance Agent | Creates customer quotes and assists with policy issuance |
| Underwriter | Reviews quotes, approves endorsements, and reviews independent claim appeals |
| Claims Officer | Reviews claim evidence, validates eligibility, and approves or rejects claims |
| Finance Officer | Processes approved settlements and simulates payment outcomes |
| Administrator | Reviews analytics, reports, audit history, and system health |

Role permissions are enforced in the backend rather than relying only on frontend restrictions.

---

## Insurance Workflow

```mermaid
flowchart TD
    A[Customer Requests Quote] --> B[Premium Calculation]
    B --> C[Underwriting Review]
    C --> D{Approved?}
    D -->|No| E[Quote Rejected]
    D -->|Yes| F[Policy Issuance]
    F --> G[Active Insurance Policy]
    G --> H[Claim Submission]
    H --> I[Evidence and Eligibility Review]
    I --> J{Claim Approved?}
    J -->|No| K[Claim Rejected]
    K --> L[Independent Appeal Review]
    J -->|Yes| M[Settlement Initiated]
    M --> N{Payment Outcome}
    N -->|Success| O[Claim Settled]
    N -->|Failure| P[Controlled Retry]
    P --> N
```

### Policy Lifecycle

1. A policyholder or insurance agent requests an insurance quote.
2. The premium engine calculates the insurance premium.
3. The underwriter reviews the quote.
4. The approved quote becomes eligible for policy issuance.
5. The insurance policy becomes available to the policyholder.
6. Renewal and endorsement requests can be processed when required.

### Claim Lifecycle

1. A policyholder submits a claim against an insurance policy.
2. Synthetic identity verification and evidence submission are completed.
3. The claims officer reviews coverage and eligibility.
4. The claim is approved or rejected.
5. Approved claims become eligible for settlement.
6. Finance officers simulate payment processing.
7. The policyholder can track the settlement status.
8. Rejected claims can be submitted for independent appeal review.

---

## Screenshots

### Desktop Workspace

![InsureCore Desktop](docs/screenshots/phase8/overview-desktop.png)

### Administrator Dashboard

![InsureCore Administrator Dashboard](docs/screenshots/phase8/admin-overview.png)

### Mobile Responsive Interface

![InsureCore Mobile Interface](docs/screenshots/phase8/overview-mobile.png)

---

## Project Structure

```text
InsureCore/
│
├── apps/
│   ├── backend/
│   │   └── src/
│   └── frontend/
│       └── app/
│
├── services/
│   ├── engine.py
│   ├── analytics.py
│   └── benchmark.py
│
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│
├── scripts/
│   ├── phase8/
│   ├── demo.mjs
│   ├── seed.mjs
│   ├── seed-analytics.mjs
│   ├── setup-phase8.ps1
│   ├── start-phase8.ps1
│   ├── stop-phase8.ps1
│   ├── verify-phase8.ps1
│   ├── publish-phase8.ps1
│   ├── backup-phase8.ps1
│   ├── restore-phase8.ps1
│   ├── monitor-phase8.ps1
│   ├── incident-phase8.ps1
│   └── release-phase8.ps1
│
├── tests/
├── docker/
├── docs/
│   ├── screenshots/
│   ├── phase4-engine.md
│   ├── phase5-workflow.md
│   ├── phase6-dashboard.md
│   ├── phase7-security.md
│   ├── phase8-runbook.md
│   └── phase8-results.txt
│
├── .github/
│   └── workflows/
│
├── compose.yaml
├── compose.phase7.yaml
├── package.json
├── package-lock.json
├── requirements.txt
├── requirements.runtime.txt
├── .env.example
├── .gitignore
└── README.md
```

---

## Database Architecture

The application uses PostgreSQL as its primary relational database.

### Major Database Entity Groups

| Entity | Purpose |
|---|---|
| Accounts | User authentication and roles |
| Parties | Customers and insured individuals |
| Sessions | Login sessions and refresh tokens |
| Products | Available insurance products |
| Coverage | Coverage options and deductibles |
| Quotes | Insurance proposals and calculated premiums |
| Policies | Issued insurance policies |
| Policy Terms | Historical coverage conditions |
| Insured Parties | Relationships between insurance policies and covered individuals |
| Claims | Insurance claim information |
| Documents | Supporting evidence |
| Evidence Reviews | Claim document review records |
| Assignments | Staff access to assigned policies |
| Payments | Simulated financial settlements |
| Audit | Application and database activity history |

### Conceptual Entity Relationships

```mermaid
erDiagram
    PARTIES ||--o| ACCOUNTS : has
    ACCOUNTS ||--o{ SESSIONS : opens
    PARTIES ||--o{ QUOTES : requests
    PARTIES ||--o{ POLICIES : holds
    PRODUCTS ||--o{ COVERAGE : offers
    PRODUCTS ||--o{ POLICIES : defines
    POLICIES ||--o{ POLICY_TERMS : records
    POLICIES ||--o{ CLAIMS : receives
    CLAIMS ||--o{ DOCUMENTS : contains
    DOCUMENTS ||--o| EVIDENCE_REVIEWS : receives
    CLAIMS ||--o| PAYMENTS : settles
```

The diagram represents the main conceptual relationships. The authoritative database schema is maintained in the Prisma schema and SQL migration files.

### Database Integrity

- Foreign key constraints.
- Unique constraints.
- Transaction-based workflow updates.
- Duplicate settlement prevention.
- Claim request idempotency.
- Monetary value validation.
- Historical coverage preservation.
- Append-only audit protections.
- Restricted application database permissions.

---

## Premium Calculation Engine

The premium engine is implemented using Python and FastAPI.

It uses configurable and versioned insurance business rules to calculate premiums consistently.

### Calculation Factors

- Insurance product.
- Coverage amount.
- Deductible amount.
- Applicable risk factors.
- Configured product rules.
- Minimum premium requirements.

### Example

An illustrative synthetic motor insurance calculation:

| Parameter | Value |
|---|---:|
| Coverage amount | ₹5,00,000 |
| Base premium rate | 2.5% |
| Base premium | ₹12,500 |
| Deductible discount | ₹125 |
| Calculated annual premium | ₹12,375 |

The actual premium is calculated by the configured engine. These values are synthetic examples, not commercial insurance rates.

The engine uses decimal arithmetic to reduce monetary rounding errors and preserves the applicable calculation rule version.

---

## Claims Analytics

The claims analytics service processes insurance records using Python.

### Capabilities

- Total claims reporting.
- Claims status distribution.
- Claim processing time analysis.
- Settlement statistics.
- Explainable advisory risk indicators.
- Aggregate administrative reporting.

Risk indicators are intended to support review decisions rather than automatically approve or reject real insurance claims.

The platform does not require Ollama, LLMs, GPU-based inference, or paid AI APIs.

---

## Security

Security is implemented at the application, database, and infrastructure levels.

### Application Security

- Scrypt password hashing.
- Secure authentication cookies.
- Signed access tokens.
- Refresh token rotation.
- Session revocation.
- Restricted request origins.
- CSRF protection.
- Login rate limiting.
- Input validation.
- Role-based authorization.
- Record-level access enforcement.

### Database Security

- Separate runtime database user.
- Restricted database privileges.
- Transactional business operations.
- Audit history protection.
- Parameterized SQL queries and validated inputs.

### Financial Workflow Security

- Signed sandbox payment callbacks.
- Replay protection.
- Duplicate settlement prevention.
- Controlled payment retries.
- Settlement amount validation.

### Infrastructure Security

- Private container networks.
- Readiness and health checks.
- Restricted host port exposure.
- Secure HTTPS demonstration gateway.
- Environment-based secret management.
- Dependency advisory checks.

---

## Installation

### Prerequisites

Install the following tools:

- Git
- Node.js 22 or later (Node.js 24 recommended)
- Python 3.12 recommended
- Docker Desktop with Linux containers
- Google Chrome or Microsoft Edge
- Windows PowerShell

### 1. Clone the Repository

```powershell
git clone https://github.com/PrincePandey31/InsureCore.git
cd InsureCore
```

### 2. Open the Project

```powershell
code .
```

### 3. Start Docker Desktop

Verify Docker and Docker Compose:

```powershell
docker --version
docker compose version
```

### 4. Configure the Project

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\setup-phase8.ps1
```

The setup script prepares the environment, installs dependencies, applies database migrations, configures demo accounts, and performs validation checks when required.

### 5. Start InsureCore

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\start-phase8.ps1
```

### 6. Open the Application

```text
http://localhost:3085
```

### Development Mode

For a lighter local development environment without building application container images:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\start-phase8.ps1 -Development
```

### Service Ports

| Service | Port |
|---|---:|
| Next.js Frontend | 3085 |
| Express Backend | 5085 |
| Premium Calculation Engine | 8181 |
| Claims Analytics Service | 8182 |
| PostgreSQL Development Host Port | 55485 |
| Redis Development Host Port | 56385 |

In containerized mode, only the frontend is exposed on the host loopback interface. PostgreSQL and Redis use their internal container ports.

---

## Demo Accounts

InsureCore includes seven synthetic demonstration accounts across six user roles.

| Role | Email |
|---|---|
| Administrator | admin@insurecore.example |
| Policyholder | holder@insurecore.example |
| Insurance Agent | agent@insurecore.example |
| Underwriter | underwriter@insurecore.example |
| Claims Officer | claims@insurecore.example |
| Finance Officer | finance@insurecore.example |
| Second Policyholder | second@insurecore.example |

Retrieve the configured demo credentials from the project directory:

```powershell
Get-Content .\.local\demo.json -Raw |
    ConvertFrom-Json |
    Format-Table email,password -AutoSize
```

Demo passwords are maintained privately and should not be committed to GitHub.

The second policyholder account is also used to demonstrate record isolation and access control.

---

## How to Use

### Step 1: Insurance Agent

Sign in as the insurance agent.

- Select an assigned customer.
- Choose an insurance product.
- Enter the required coverage information.
- Generate an insurance quote.
- Submit the quote for underwriting.

### Step 2: Underwriter

Sign in as the underwriter.

- Review the submitted quote.
- Review premium and coverage details.
- Approve or reject the quote.
- Review eligible endorsement requests.

### Step 3: Policy Issuance

Sign in using an authorized policyholder or agent account.

- Locate the approved quote.
- Complete policy issuance.
- Verify the generated insurance policy.

### Step 4: Policyholder

Sign in as the policyholder.

- View the active insurance policy.
- Create a new insurance claim.
- Enter synthetic incident information.
- Complete synthetic identity verification.
- Submit supporting evidence.

### Step 5: Claims Officer

Sign in as the claims officer.

- Review the submitted claim.
- Verify supporting evidence.
- Check policy coverage and eligibility.
- Approve or reject the claim.

### Step 6: Finance Officer

Sign in as the finance officer.

- Locate the approved claim.
- Initiate settlement.
- Simulate a successful or failed payment.
- Verify the settlement status.
- Retry an eligible failed settlement if required.

### Step 7: Administrator

Sign in as the administrator.

- View administrative reports.
- Monitor policy and claim activity.
- Review audit history.
- Export available CSV reports.
- Check application readiness.

---

## API Overview

The backend provides REST APIs for insurance operations.

| API Module | Description |
|---|---|
| Authentication | Login, refresh, logout, and session management |
| User Profile | Authenticated user information |
| Product Catalogue | Insurance products and available coverage |
| Quotes | Quote creation and underwriting workflows |
| Policies | Issuance, renewal, and endorsements |
| Claims | Claim creation, assessment, and status tracking |
| Evidence | Supporting document submission and review |
| Appeals | Independent claim appeal processing |
| Settlements | Sandbox financial settlement |
| Webhooks | Signed payment callbacks |
| Reports | Administrative and claims analytics |
| Health and Readiness | Application dependency checks |

### Authentication Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/auth/login` | Authenticate a user |
| POST | `/api/v1/auth/refresh` | Refresh the session |
| POST | `/api/v1/auth/logout` | Revoke the session |
| GET | `/api/v1/me` | Retrieve authenticated user information |

### Readiness Check

```powershell
Invoke-RestMethod http://localhost:3085/ready
```

The readiness endpoint checks:

- PostgreSQL
- Redis
- Premium calculation engine
- Claims analytics service

---

## Testing

InsureCore includes multiple automated testing layers.

### TypeScript Type Checking

```powershell
npm run typecheck
```

### Backend and Python Tests

```powershell
npm test
```

### Database Integrity Tests

```powershell
npm run test:db
```

### Security Verification

```powershell
npm run verify:security
```

### Browser Verification

```powershell
npm run verify:browser
```

### Operational Tests

```powershell
npm run test:ops
```

### Complete Phase 8 Verification

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\verify-phase8.ps1
```

### Reference Testing Results

| Test Category | Reference Result |
|---|---:|
| Vitest Tests | 25 passed |
| Python Tests | 42 passed |
| Database Tests | 14 passed |
| Operational Tests | 7 passed |
| Workflow HTTP Checks | 233 passed |
| Desktop Browser Verification | Passed |
| Mobile Browser Verification | Passed |
| PostgreSQL Backup | Passed |
| Isolated Database Restore | Passed |
| Analytics Outage Recovery | Passed |
| TypeScript Type Checking | Passed |

These results were recorded in the isolated Phase 8 reference environment.

Docker image execution, Windows deployment, public HTTPS availability, and hosted CI results must be verified separately.

Detailed results are available in:

[Phase 8 Testing Results](docs/phase8-results.txt)

---

## Deployment

### Docker Deployment

The application uses Docker Compose to manage six services:

1. Next.js frontend.
2. Express backend.
3. PostgreSQL database.
4. Redis.
5. Python premium engine.
6. Python claims analytics.

View running containers:

```powershell
docker compose --env-file .env `
    --env-file .env.phase7 `
    -f compose.phase7.yaml ps
```

### Temporary HTTPS Deployment

InsureCore supports temporary HTTPS demonstration links using Cloudflare Tunnel.

Start the containerized application before publishing.

For reviewer-restricted access:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\publish-phase8.ps1 `
    -CloudflaredPath "P:\cloudflared\cloudflared.exe" `
    -AllowedEmail "reviewer@example.com"
```

Replace the example email with the intended reviewer's email.

For an explicitly public synthetic demonstration:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\publish-phase8.ps1 `
    -CloudflaredPath "P:\cloudflared\cloudflared.exe" `
    -PublicDemo
```

When prompted, type:

```text
SYNTHETIC ONLY
```

The publication script configures the application for HTTPS and checks authentication before opening the demonstration gateway.

The generated URL is temporary. The host computer, Docker containers, and tunnel must remain running.

### GitHub Actions

The project includes CI workflows for:

- Dependency installation.
- TypeScript validation.
- Python tests.
- Database migration checks.
- Database integrity tests.
- Security verification.
- Browser testing.
- Docker image verification.
- Backup and recovery verification.
- Dependency security auditing.

### Release Verification

After confirming a successful GitHub Actions run:

```powershell
$runId = Read-Host "Enter successful GitHub Actions run ID"

powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\release-phase8.ps1 `
    -GitHubRunId $runId
```

The release checker verifies the workflow result and its relationship to the local Git commit.

---

## Backup and Recovery

InsureCore includes PostgreSQL logical backup and restoration utilities.

### Create a Database Backup

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\backup-phase8.ps1
```

Backups are stored privately under:

```text
.local/backups/
```

### Verify Database Restoration

```powershell
$backup = Read-Host "Enter backup directory"

powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\restore-phase8.ps1 `
    -BackupDirectory $backup
```

The restore verification creates an isolated temporary database, validates the backup, and removes the temporary database after verification.

The existing live database is not replaced during a restore verification.

### Backup Validation

- SHA-256 checksum.
- PostgreSQL archive validation.
- Migration verification.
- Database integrity checks.
- Evidence hash checks.
- Audit protection validation.
- Record count validation.

Backup files must be protected using private, encrypted storage. The backup script does not automatically encrypt the archive.

---

## Monitoring and Incident Management

### Application Monitoring

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\monitor-phase8.ps1 `
    -IntervalSeconds 15
```

The monitoring system records:

- Application readiness.
- Dependency health status.
- HTTP response status.
- Response latency.
- Consecutive service failures.
- Recovery events.

### Incident Simulation

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\incident-phase8.ps1
```

The controlled incident drill temporarily stops the analytics service, verifies degraded application behavior, restarts the service, and checks recovery.

### Complete Resilience Verification

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\verify-phase8.ps1 -Resilience
```

The resilience test includes backup verification, isolated restoration, and a controlled analytics outage.

Run incident simulations only in the local synthetic environment after stopping public publication.

---

## Development Phases

InsureCore was developed through eight structured development phases.

| Phase | Focus |
|---|---|
| Phase 1 | Project foundation, database architecture, and infrastructure |
| Phase 2 | Authentication, authorization, and role-based security |
| Phase 3 | Insurance quotes, policies, renewals, and endorsements |
| Phase 4 | Python premium calculation engine and claims analytics |
| Phase 5 | Claims processing, evidence, appeals, and settlements |
| Phase 6 | Frontend dashboards and role-specific workspaces |
| Phase 7 | Security hardening, automated testing, Docker, and CI/CD |
| Phase 8 | Deployment, monitoring, backup, recovery, and incident simulation |

Each phase builds on the previous implementation to create an integrated insurance management platform.

---

## Technical Assessments

The project was structured around 15 advanced technical assessment areas.

| No. | Assessment |
|---:|---|
| 1 | Frontend application development |
| 2 | Backend REST API development |
| 3 | Database architecture and integrity |
| 4 | Authentication and access control |
| 5 | Premium calculation engine |
| 6 | Claims analytics |
| 7 | Business workflow implementation |
| 8 | External integration simulation |
| 9 | Docker containerization |
| 10 | Git and development governance |
| 11 | CI/CD automation |
| 12 | Automated software testing |
| 13 | API documentation |
| 14 | Application deployment |
| 15 | Incident simulation and system recovery |

The implementation demonstrates these technical areas, while external assessment approval and hosted release evidence depend on final verification.

---

## Engineering Challenges

During the development of InsureCore, I focused on solving several complex engineering problems.

### Transaction Consistency

Preventing duplicate policy issuance and financial settlements during concurrent requests.

### Historical Coverage Validation

Evaluating insurance claims based on the applicable policy terms at the time of the reported loss rather than only the latest policy information.

### Access Control

Ensuring that users can access only the records permitted by their role and assignments.

### Financial Precision

Maintaining accurate premium and settlement calculations through decimal arithmetic and database constraints.

### Service Integration

Connecting the TypeScript business API with dedicated Python processing services while maintaining clear responsibilities.

### Application Resilience

Handling dependency failures, preserving existing database records, and restoring application functionality after service interruptions.

---

## Stop the Application

Stop the publication terminal first if an HTTPS tunnel is running.

Then execute:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
    -File .\scripts\stop-phase8.ps1
```

The PostgreSQL data volume is preserved.

Do not delete Docker volumes if existing insurance records are required.

---

## Documentation

Additional technical documentation is available in the `docs` directory.

- [Premium Engine Documentation](docs/phase4-engine.md)
- [Claims Workflow Documentation](docs/phase5-workflow.md)
- [Dashboard Documentation](docs/phase6-dashboard.md)
- [Security Documentation](docs/phase7-security.md)
- [Deployment and Operations Runbook](docs/phase8-runbook.md)
- [Phase 8 Reference Results](docs/phase8-results.txt)

---

## Limitations

- The platform uses synthetic insurance information.
- Payments are simulated through a sandbox.
- Identity verification is simulated.
- External notifications are simulated.
- Claim risk indicators are advisory.
- Temporary tunnel URLs are not permanent production hosting.
- Production regulatory compliance has not been independently assessed.
- Hosted CI and deployment verification are environment-dependent.

---

## Future Enhancements

- Integration with authorized insurance providers.
- Real payment gateway integration.
- External identity verification services.
- Protected cloud object storage.
- Automated document extraction using OCR.
- Machine learning-based fraud detection.
- Advanced insurance risk modelling.
- Email and SMS notification integrations.
- Customer support chatbot.
- Mobile application.
- Permanent cloud deployment.
- Advanced observability and centralized logging.
- Independently reviewed production security and compliance.

---

## Skills Demonstrated

Through this project, I demonstrated practical experience in:

- Full-stack web development.
- Python backend development.
- REST API architecture.
- TypeScript and Node.js.
- Next.js and React.
- PostgreSQL database design.
- FastAPI service development.
- Authentication and authorization.
- Financial workflow implementation.
- Database transactions and concurrency.
- Automated software testing.
- Docker and containerization.
- GitHub Actions and CI/CD.
- Application deployment.
- Monitoring and incident response.
- Database backup and disaster recovery.
- Technical documentation.

---

## Author

### Prince Pandey

B.Tech in Computer Science and Engineering (Artificial Intelligence)

Medi-Caps University, Indore

**Areas of Interest**

- Python Development
- Backend Engineering
- Artificial Intelligence
- Machine Learning
- Database Engineering
- Full-Stack Development
- Cloud and DevOps

**Contact**

- Email: princepandey3890@gmail.com
- GitHub: [PrincePandey31](https://github.com/PrincePandey31)
- Repository: [InsureCore](https://github.com/PrincePandey31/InsureCore)

---

## Disclaimer

InsureCore is developed for educational, technical assessment, and portfolio demonstration purposes.

All insurance policies, customer records, claims, financial settlements, and identity verification activities used in the demonstration are synthetic or simulated.

The application is not a licensed insurance service or a real financial payment processing platform.

---

**Developed by Prince Pandey**

**InsureCore — Insurance operations, simplified.**
