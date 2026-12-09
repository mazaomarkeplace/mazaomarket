# Production capacity and recovery runbook

This runbook records the Supabase resource-exhaustion incident and the steps for
preventing and responding to a recurrence. It is not a guarantee that the
current Nano compute size can support future traffic; capacity must grow with
the workload.

## What the incident established

Supabase Support identified resource exhaustion on project
`kqxoayegonlrqjabhekr`, not connection saturation:

- Swap reached 537 MB on an instance with 426 MB RAM.
- Disk burst balance reached 0%; system-disk utilization peaked at 131.5%.
- Postgres backends peaked at 35, with no waiting pool clients.
- Support recommended moving from Nano to at least Micro, then optimizing and
  monitoring the workload.

Restarting the project restored service, but a restart only recovers a stuck
instance; it does not add capacity or prevent the same workload from exhausting
resources again.

At the later post-restart check, the dashboard showed Healthy, Nano, CPU 3%,
disk 17%, RAM 64%, 18 of 60 connections, and 0.03 GB of 2 GB database storage.
Treat these as a point-in-time snapshot, not evidence of sustained headroom.
The I/O, disk-throughput, network, and swap trend charts did not load during the
review, so a healthy long-term trend has not been verified.

The post-restart Query Performance snapshot showed a 99.93% cache-hit rate.
`realtime.list_changes` was the largest query group: 575 calls, 19.67 seconds
total, a 12.95-second maximum, and a 34 ms average. The marketplace listing
feed and buy-request queries had 28 calls each, with maximums of 253 ms and
193 ms. This makes Realtime a priority for investigation, but does not by itself
prove that application subscriptions caused the outage.

The Performance Advisor showed two multiple-permissive-policy warnings
(`listings` and `buy_requests`) and 54 informational suggestions, including
unindexed foreign keys. Do not apply every suggestion blindly: indexes consume
storage and add write I/O, and policies must be consolidated without changing
access rules.

On 2026-12-09, the capacity migration was applied in the production SQL Editor.
A read-only verification confirmed one `anon` and one `authenticated` SELECT
policy on each affected table and both intended indexes. The refreshed
Performance Advisor later showed zero errors and zero warnings, with 42
informational suggestions remaining. Role-by-role access behavior still needs
testing in staging; do not infer that every informational suggestion requires
an index.

The optimization commit `86b86e5fb5088fb4bd7978483499fe6e118cac07` was deployed
to Vercel Production and marked Ready on 2026-12-09. Requests to
`/api/site-content`, `/api/translations`, `/api/user-guide`,
`/api/currency-settings`, `/api/listing-fee-settings`, and
`/api/marketplace-posting-settings` returned HTTP 200; sampled responses showed
Vercel cache hits. This confirms cache delivery at the time checked, not
long-term database stability.

In the subsequent 60-minute database report, memory usage was about 403 MB and
memory commitment about 1.18 GB, marked Severe; CPU was about 4%. Disk IOPS,
disk throughput, disk usage, and connection charts failed to load, so current
disk pressure and connection headroom could not be verified. The project still
needs sustained observation; this sample does not establish that the original
resource risk is gone.

## Priority actions

### 1. Give production enough compute

The incident evidence directly supports Supabase Support's recommendation to
upgrade from Nano to at least Micro. This requires the account/plan change and
has not been made. Do not assume code optimization can guarantee stability on
Nano as traffic grows.

After an upgrade, watch memory, swap, CPU iowait, disk burst balance, query
latency, and API errors through a representative busy period before considering
the incident resolved.

### 2. Reduce repeated database work per visitor

The deployed application has recurring reads that scale with the number of open
browser sessions:

- Homepage settings, translations, currency, listing fee, posting settings,
  and market hours are refreshed frequently.
- FAQ and user-guide pages refresh their content periodically.
- The currently deployed support inbox refreshes user thread lists every 10
  seconds, admin thread lists every 30 seconds, and selected conversations
  every 10 seconds.
- The marketplace has broad Realtime subscriptions for listing and buy-request
  changes.

The deployed code adds 30-second revalidation for
public site content, translations, and user-guide GETs, and bounded shared-cache
headers for successful currency, listing-fee, and posting-setting GETs. The
FAQ and guide pages now poll every five minutes while visible and refresh when
the tab becomes visible again. Errors remain uncached. The marketplace still
refreshes its settings/content every 60 seconds and market-hours every 30
seconds; cache hits reduce repeated database reads for the public settings
routes, while market-hours remains uncached. Sampled production GET requests
returned HTTP 200 and Vercel cache hits. Recheck cache freshness after
administrator edits and during busy traffic.

The pending support-inbox change moves both user/admin list polling and
selected-conversation fallback polling to 30 seconds. A shared, scoped
Realtime Broadcast event refreshes the menu count while the inbox is closed;
when the inbox is open, it refreshes the list and the matching selected
conversation. The menu's duplicate count poll pauses while the inbox is open.
This code is not deployed until the SQL setup below has been applied.

The account-menu and cart-only commerce responses and the five-minute
account-summary refresh were already deployed in commit
`6899406b9ea9f0346364b71e1d9ed93c81371410`. This reduces some background payload
and polling, but it does not remove all recurring database reads.

### 3. Investigate Realtime fan-out

The marketplace subscribes to listing and buy-request Postgres changes, and the
admin sales ledger has a separate order subscription. The deployed client
change avoids refreshing the public marketplace feed for private or unapproved
row events; it still refreshes the current owner's account data when
appropriate. Public-row and admin/staff events retain their feed refresh.
This reduces redundant REST reads, but does not reduce the Realtime-side
`realtime.list_changes` work.

`pg_stat_statements` showed 5,053 calls to `realtime.list_changes`, about
47.9 seconds total and 9.5 ms mean, since statistics reset at 05:36 UTC; the
measurement was taken around 06:20 UTC. This is frequent, but the measured
execution time alone does not establish that Realtime caused the earlier
memory and disk exhaustion. The Realtime dashboard had no corresponding data
yet. Continue measuring active subscribers, event volume, query time, and
browser refreshes; consider Broadcast only if evidence shows material cost and
after validating which screens require immediate updates.

### 4. Make database changes from evidence

The production migration
`supabase/migrations/20261209060500_marketplace_capacity_and_select_policies.sql`
added indexes on `marketplace_cart_items(listing_id)` and
`marketplace_order_items(order_id)`, based on observed application filters. It
also replaced overlapping SELECT policies with one `anon` and one
`authenticated` policy per `listings` and `buy_requests`; the authenticated
predicate includes owner, admin, and public-approved access. The migration is
transactional and changes no table data. The live catalog confirms these four
policies and two indexes exist.

Use Query Performance and `EXPLAIN (ANALYZE, BUFFERS)` on representative
queries to measure the indexes under realistic data and traffic. The tables
were small during the audit, so their benefit is not yet measurable. Do not add
the other foreign-key Advisor suggestions without evidence from query plans,
table size, and write volume. Exercise anonymous, ordinary-user, owner, and
admin access (including market-closed behavior) in staging and rerun the
Performance Advisor after its analysis refreshes.

The post-change Performance Advisor reported zero errors and warnings and 42
informational suggestions, primarily unindexed foreign keys. A production
catalog inspection found the support tables small (about 24-40 KB each, with
zero estimated live rows) and already indexed for thread/message access. Do not
add broad indexes solely to clear informational suggestions.

### 5. Establish backups and migration history

The project is on the Free plan, and Supabase's Backups page confirms that the
Free plan does not include scheduled project backups. No backup or restore drill
has been configured as part of this work. Arrange a backup/export outside the
included plan or select a plan that supports backups, and perform a restore
drill before data-risky changes.

The capacity migration is now versioned in the repository and was applied
manually through the production SQL Editor. The Supabase dashboard has no
migration history, the project has no `supabase/config.toml`, and the CLI
migration ledger is not initialized. Reconcile the existing manually applied
SQL scripts and establish a baseline before using `supabase db push` against
production; do not mark the already-run migration as pending and reapply it.
Back up before schema or data migrations, test on a non-production project
where possible, and verify the deployed schema afterward.

Support inbox Realtime notifications now have a separate, idempotent setup
script at `supabase/support-inbox-realtime.sql`. It reuses the existing
account-scoped order-status channel token, broadcasts only thread IDs (never
message content), and
authorizes the private admin channel for admins and active staff with the
customer-support permission. Apply and verify this script in Supabase SQL
Editor before deploying the matching application code; it checks that the
existing `marketplace-order-status-realtime.sql` setup has created the channel
token it reuses. It does not grant clients direct access to support tables or
require adding those tables to the Realtime publication. The 30-second API
polling fallback remains available.

### 6. Load-test before increasing traffic

No staging Supabase project was identified during this review, so no load test
was run against production. Create a staging project with production-like
schema and realistic data before load testing. Ramp
concurrent visitors gradually, including anonymous browsing, signed-in account
refreshes, Realtime events, support inbox use, and order workflows. Record
response latency, API error rate, memory/swap, CPU iowait, disk burst balance,
database query time, and active connections at each step. Set the supported
traffic limit below the point where latency or resource use rises sharply.

## Initial alert thresholds

These are starting operational thresholds, not Supabase platform defaults.
Adjust them after collecting a stable baseline:

| Signal | Warning | Critical / action |
| --- | --- | --- |
| Memory and swap | RAM above 80% for 5 minutes | Sustained swap use or RAM above 90% |
| Disk burst balance | Below 50% | Below 20%; treat 0% as an incident |
| Database connections | Above 70% of the configured limit | Above 85%, or any waiting pool clients |
| API errors | 5xx above 1% for 5 minutes | 5xx above 5% or critical routes timing out |
| API latency | p95 above 1 second for 5 minutes | p95 above 3 seconds or repeated route timeouts |
| Database storage | Above 70% of plan limit | Above 85% of plan limit |
| Realtime | Rising channel errors or change volume | Repeated timeouts or a sustained event spike |

Use Supabase Observability and the Metrics API where available, plus an external
uptime check for critical public routes and the marketplace-order scheduler
health endpoint. Alert on trends and duration, not a single brief sample.

## Incident response checklist

1. Check the Supabase project status and the deployed application version.
2. Inspect memory and swap, CPU iowait, disk burst balance, database latency,
   connections, and API 5xx rates. Connection counts alone do not rule out
   resource exhaustion.
3. Use Query Performance and logs to identify the largest query groups and
   traffic changes. Check whether Realtime volume or polling increased.
4. If the project is unresponsive and resource metrics confirm exhaustion,
   follow Supabase's recovery guidance; restart only as a recovery action, not
   as the long-term fix.
5. Upgrade compute when the workload exceeds the current tier, then reduce the
   workload drivers and verify stability over a busy period.
6. Confirm critical routes, authentication, marketplace browsing, order
   workflows, Realtime, and scheduled jobs recover. Record the incident's
   metrics and actions for comparison next time.

