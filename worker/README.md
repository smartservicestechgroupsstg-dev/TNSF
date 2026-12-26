# TNSF Worker API (Cloudflare Workers)

Port of `backend/` (Express + PostgreSQL) to Cloudflare Workers. The route handlers and SQL are kept
as-is from `backend/src/server.js` (copied to `src/app.js`); only the runtime plumbing changes:

- **Database**: Neon PostgreSQL through a Hyperdrive binding (`HYPERDRIVE`) and a per-request `pg` Client.
  Transactions that used `pool.connect()` reuse the request's Client (`db.js`). **Hyperdrive query caching must be
  disabled** (`caching.disabled: true` on the Hyperdrive config, via
  `wrangler hyperdrive update <id> --caching-disabled`); otherwise admin lists can serve stale cached reads for
  up to `max_age` seconds right after a create/update/delete.
- **Uploads**: R2 binding `UPLOADS` (bucket `tnsf-uploads`), served at `GET /uploads/:filename`.
  Without the binding, upload endpoints respond `503` and all JSON/URL features keep working.
- **Feeds**: Cron Triggers run science feed refresh every 30 minutes and OpenAlex journal indexing every 6 hours.
- **Rate limits**: in-memory, per-isolate approximation of the original express-rate-limit rules.

## Bindings / vars / secrets

| Name | Type | Notes |
| --- | --- | --- |
| `HYPERDRIVE` | Hyperdrive (`4af2074e01654284abcfbfec1047424a`) | Points to Neon `tnsf-production`; query caching disabled |
| `UPLOADS` | R2 bucket (`tnsf-uploads`) | Commented out in `wrangler.jsonc` until R2 is activated on the account |
| `JWT_SECRET` | Secret | Set with `wrangler secret put JWT_SECRET` |
| `NODE_ENV`, `PUBLIC_SITE_URL`, `ADMIN_SITE_URL`, `CORS_ORIGINS`, ... | Vars | See `wrangler.jsonc` |

## Commands

```powershell
npm install
npm run check
npx wrangler dev                 # needs CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE
npx wrangler deploy
npx wrangler tail
```

Local smoke tests (read-only against any deployment; write tests only against a local/disposable DB):

```powershell
$env:TNSF_ADMIN_EMAIL='...'; $env:TNSF_ADMIN_PASSWORD='...'
node scripts/smoke.mjs https://tnsf-api.smartservicestechgroupsstg.workers.dev
node scripts/smoke-write.mjs http://127.0.0.1:8789   # uses .wrangler-test.jsonc with local R2 simulation
```

Auth token lifecycle test (email verification + password reset preview tokens, only returned when
`NODE_ENV !== 'production'`; run against a local server started with `--var NODE_ENV:development`):

```powershell
node scripts/smoke-auth-dev.mjs http://127.0.0.1:8793
```

No outbound email provider is configured yet: production hides the preview tokens, so verification
and reset links are not delivered until a mail provider is wired in.

## Enabling R2 uploads

1. Activate R2 on the Cloudflare account (requires a payment method).
2. `npx wrangler r2 bucket create tnsf-uploads`
3. Uncomment `r2_buckets` in `wrangler.jsonc` and run `npx wrangler deploy`.
