# PostgreSQL setup and upgrades

TNSF uses PostgreSQL 16 as its sole application database.

## First-time setup

From the repository root in PowerShell:

1. Configure `POSTGRES_PASSWORD` in your current PowerShell session.
2. Start PostgreSQL:

```powershell
docker compose -f database/postgres/docker-compose.yml up -d
```

3. Apply the schema:

```powershell
Get-Content database/postgres/schema.sql -Raw | docker compose -f database/postgres/docker-compose.yml exec -T postgres psql -U tnsf -d tnsf
```

4. Copy `backend/.env.example` to `backend/.env` and configure `DATABASE_URL`, `JWT_SECRET`, and administrator credentials.
5. Install and verify the backend:

```powershell
Set-Location backend
npm.cmd install
npm.cmd run db:check
node --test
```

## Existing PostgreSQL installation

Keep the existing PostgreSQL data volume and environment settings. Apply only the schema updates supplied with the release, then run `npm.cmd run db:check` and the test suite.

### Public content and journal approval update

Re-apply `database/postgres/schema.sql`: it is additive and idempotent. It adds `review_note`, `reviewed_by` and `reviewed_at` to `articles`, expands the article status constraint with `pending_approval` and `rejected`, and creates `programs`, `student_projects`, `press_releases`, `history_timeline`, `forum_members`, `academy_profiles` and `ticker_headlines`. Existing member journal articles that were already published remain published. New member journal submissions are stored as `pending_approval` and stay hidden from public APIs until an admin, super admin or editor approves them in **Admin Dashboard → Journal Approvals**. The schema also inserts the editable placeholder profile for **Dr. Anu Keerthana Academy**; update its verified details from **Admin Dashboard → Homepage & Academy**.

## Data safety

The schema uses additive table and index creation where possible. Keep a PostgreSQL backup before applying schema changes. Do not delete the Docker volume or run `docker compose down -v` as part of routine setup.
