# TNSF publication catalogue

[Books](https://tnsfcoimbatore.pages.dev/shop) and [magazines](https://tnsfcoimbatore.pages.dev/shop#magazines) link directly to the corresponding official product pages. The prices and stock notices come from the state store. Subscription plans link to the [state subscriptions page](https://tnsf.co.in/magazines-subscriptions/). Coimbatore collects no orders, payments or delivery details. Its Pages Function only serves public articles.

## Automatic refresh

[Refresh TNSF publications](https://github.com/smartservicestechgroupsstg-dev/TNSF/actions/workflows/state-catalogue.yml) is scheduled for minute 17 of each UTC hour. GitHub can delay scheduled jobs. The job also supports manual runs and runs when the workflow or importer changes on main.

1. The script reads the public WooCommerce product pages and the separate subscription plan cards at tnsf.co.in. It drops unrelated registrations and duplicate publications, verifies INR amounts, and keeps direct official links without query parameters.
2. If the catalogue changes, it replaces the local JSON snapshot and runs the tests. Unchanged data results in no commit. An invalid response, broken product link format, incomplete pagination or a drop of over 30% in books, magazines or plans stops publication.
3. A successful changed run commits only `frontend/src/shop/state-catalogue.json` to main. Cloudflare Pages builds the updated website from the repository. The visible date records the last catalogue change in Indian time.
4. If a run fails, check its logs and compare the two public sources with the parser in `frontend/store/state-source.js`. The previous successful version stays available. GitHub can disable scheduled workflows after 60 days of public repository inactivity. Re-enable it from the Actions page if needed.

## Local checks

Run from the repository root with Node 24. The first command fetches the state catalogue and only updates the local file if the contents change.

```sh
node frontend/scripts/sync-catalogue.mjs
node --test frontend/test/*.test.js
npm ci --prefix frontend
npm run build --prefix frontend
```
