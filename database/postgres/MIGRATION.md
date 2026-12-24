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

Re-apply `database/postgres/schema.sql`: it is additive and idempotent. It adds `review_note`, `reviewed_by` and `reviewed_at` to `articles`, expands the article status constraint with `pending_approval` and `rejected`, and creates `programs`, `student_projects`, `press_releases`, `history_timeline`, `forum_members`, `academy_profiles` and `ticker_headlines`. Existing member journal articles that were already published remain published. New member journal submissions are stored as `pending_approval` and stay hidden from public APIs until an admin, super admin or editor approves them in **Admin Dashboard → Journal Approvals**. The schema no longer inserts the placeholder **Dr. Anu Keerthana Academy** profile; add real verified academy profiles from **Admin Dashboard → Homepage & Academy**. Older databases that already have the placeholder can remove it with `npm run cleanup:demo`.

### Live external feeds update

Re-apply `database/postgres/schema.sql` (safe to run repeatedly). It adds:

- `science_items.is_feed_item` and `science_items.feed_source`, plus `science_items_source_url_key` unique index for feed deduplication. Duplicate legacy rows sharing a source URL are removed first, keeping the newest row.
- `journal_entries.openalex_id`, `journal_entries.is_feed_item`, `journal_entries.feed_source`, plus `journal_entries_openalex_id_key` unique index.
- Changes the default of `science_items.is_sample_data` and `opportunities.is_sample_data` to `FALSE` for new inserts.
- Stops seeding sample/demo rows by schema. Schemas from earlier releases that inserted the placeholder academy profile are not re-seeded.

After applying the schema, remove old demo/sample rows once with:

```powershell
npm.cmd run cleanup:demo -- --dry-run
npm.cmd run cleanup:demo
```

Then configure the optional feed environment variables from `backend/.env.example` (all free; no keys required) and restart the API. On startup the backend refreshes science news and OpenAlex journals in the background, then repeats on the configured intervals. The admin dashboard also has manual refresh buttons for science news, journals and Jobs & Exams feeds. This requires no new database tables: science feed items live in `science_items`, OpenAlex journals in `journal_entries`, and Jobs & Exams feed items are cached in server memory and merged with admin-managed `opportunities`.

Upgrade notes:

- No existing admin or member content is deleted by the live feeds update, except duplicate `science_items` rows that share the exact same `source_url` (newest kept).
- Admin-created science items, journals and opportunities continue to work; feed items are labelled and deduplicated separately.
- If `OPPORTUNITY_FEED_URLS` is unset or a feed is offline/times out, admin opportunities and all other endpoints continue to work normally.
- To disable all external fetching (for example in an air-gapped environment), set `LIVE_FEEDS_ENABLED=false` and restart the backend.

## Data safety

The schema uses additive table and index creation where possible. Keep a PostgreSQL backup before applying schema changes. Do not delete the Docker volume or run `docker compose down -v` as part of routine setup.
