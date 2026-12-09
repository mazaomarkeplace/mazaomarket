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
Performance Advisor results and role-by-role access behavior still need
verification; do not infer that every prior suggestion is resolved.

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
- The open support inbox refreshes thread lists every 10 seconds for users and
  30 seconds for admins, and refreshes the selected conversation separately.
- The marketplace has broad Realtime subscriptions for listing and buy-request
  changes.

Local code changes, not yet pushed or deployed, add 30-second revalidation for
public site content, translations, and user-guide GETs, and bounded shared-cache
headers for successful currency, listing-fee, and posting-setting GETs. The
FAQ and guide pages now poll every five minutes while visible and refresh when
the tab becomes visible again. Errors remain uncached. Market-hours remains
uncached and on its existing short polling interval. Verify CDN/cache behavior
and edit freshness on the deployed site after release; do not assume that
headers alone guarantee a shared-cache hit.

The account-menu and cart-only commerce responses and the five-minute
account-summary refresh were already deployed in commit
`6899406b9ea9f0346364b71e1d9ed93c81371410`. This reduces some background payload
and polling, but it does not remove all recurring database reads.

### 3. Investigate Realtime fan-out

The marketplace subscribes to listing and buy-request Postgres changes, and the
admin sales ledger has a separate order subscription. A local, not-yet-deployed
client change avoids refreshing the public marketplace feed for private or
unapproved row events; it still refreshes the current owner's account data when
appropriate. Public-row and admin/staff events retain their feed refresh.
This reduces redundant REST reads, but does not reduce the Realtime-side
`realtime.list_changes` work. After deployment, measure active subscribers,
event volume, query time, and browser refreshes. Consider Broadcast only after
confirming the subscriptions are a material database cost and validating which
screens require immediate updates.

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

### 5. Establish backups and migration history

The dashboard showed “No backups” during the review. No backup or restore drill
has been configured as part of this work; confirm what the current plan supports
and establish a backup/export plus a tested restore procedure before data-risky
changes.

The capacity migration is now versioned in the repository and was applied
manually through the production SQL Editor. However, this repository has no
`supabase/config.toml`, so a Supabase CLI migration history is not yet
initialized, and the manual execution does not by itself populate the CLI
migration ledger. Reconcile the existing manually applied SQL scripts and
initialize a baseline before using `supabase db push` against production.
Back up before schema or data migrations, test on a non-production project
where possible, and verify the deployed schema afterward.

### 6. Load-test before increasing traffic

Use a staging project with production-like schema and realistic data. Ramp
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

