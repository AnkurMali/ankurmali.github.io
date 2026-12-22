# Visitor map

The profile uses the same world outline for visits and citations. A Cloudflare Worker with a SQLite Durable Object counts visits. Only the public Worker URL goes into the website. There is no third-party script, account identifier for a visitor, or location permission prompt.

## Turn on the map

Install Node.js 22 or newer with npm, and use a Cloudflare account you control. The SQLite backend is available on the [Workers Free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/) within its quotas. From the root of the patched site run

```sh
node _visitors/setup.mjs
git add _layouts/profile.html
```

Wrangler opens a browser for authorization if needed. Choose your Cloudflare account and a workers.dev subdomain if prompted. If you already have a Worker called `ankurmali-profile-visits`, confirm it belongs to this project before deploying. Setup deploys the counter, checks its read-only endpoint and writes its public URL into the layout. Finish your normal commit and push. If a new hostname takes time to resolve, rerun the setup command with the printed Worker URL as its argument. The URL check never adds a visit.

Open [the visitor map](https://ankurmali.github.io/#visitor-map) once GitHub Pages publishes your changes. With an empty `data-visits` attribute the public tab stays hidden and the site makes no counter requests. For another domain, change the production origin in the Worker, setup script and browser code before deployment.

## Interpreting the numbers

- One visible page load starts a visit. More profile pages in the same tab renew a 30-minute inactivity window. Another tab can count again. These estimates count visits, not unique people. The counter starts at activation. It cannot reconstruct past traffic.
- The browser stores only a last-activity time in session storage. It skips counting when storage is blocked, Global Privacy Control or Do Not Track is enabled, or the page is a local preview. Map readers can still request public totals. Common crawler user agents are excluded. Filters, VPNs, shared networks, bots and forged requests can affect totals.
- The counter accepts an empty POST from the profile origin, with cookies and the page referrer omitted. Cloudflare processes network requests and infers a country code. The Worker saves aggregate counts by country, a first day and up to 30 daily counts per country. It does not store IP addresses, request URLs, visitor IDs or individual visit times. Workers Logs are disabled in this configuration. See [Cloudflare privacy](https://www.cloudflare.com/privacypolicy/) and [request country](https://developers.cloudflare.com/workers/runtime-apis/request/#incomingrequestcfproperties).
- The public response includes all recorded visits, but only names a country or territory after three visits in the selected period. The 30-day view includes today and 29 prior UTC days. The same region can be visible in one period and hidden in the other. Regions without a usable country code are skipped.
- To stop counting, clear the value of `data-visits` in the layout and publish again. The stored totals stay in the Cloudflare account until removed separately. The Worker is independent of GitHub Pages. Only redeploy it when the counter code changes.
