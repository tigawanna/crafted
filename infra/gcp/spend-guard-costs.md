# Spend-guard costs: health check and the Dec 2026 incident

Runbook for checking that `cravfted-spend-guard` is cheap and armed, and for
reading GCP cost numbers correctly. How the budget circuit works is in
[README.md § Cut 4](README.md#cut-4-landed-2026-12-03--spend-guard--monthly-budget).

All commands are read-only unless marked. Project `cravfted`, region
`europe-west3`, budget `966b454c-9ccb-4add-905d-bdd7974e5d6b` on billing account
`01D028-3B28FF-914AF4` (see `src/spend-guard/names.ts`).

## What happened (2026-12-03 → 12-07)

Cloud Hub showed **$5.04** for `cravfted-spend-guard` in one week, yet the guard
never fired. Causes:

1. **CPU always allocated.** The service omitted `cpuIdle: true`, and Alchemy
   GEN2 then deploys `run.googleapis.com/cpu-throttling: 'false'`
   (instance-based billing). Budget messages arrive every 20–30 min whether or
   not spend changed; each one cold-started an instance that answered in ms and
   then idled ~15 min before shutdown. Result: ~15 billable instance-hours/day
   (~54k vCPU-s/day) for ~60 requests/day.
2. **Retry storm (Dec 3–4).** An older build answered ~6,000 pushes with 400;
   Pub/Sub retried them. Current code acks bad bodies with 204
   (`spend-guard/server.go`), so this is fixed.
3. **The guard did not fire because the bill was really $0.47.** The $5.04 is
   list price before the free tier. Instance-based billing gets 240k vCPU-s/month
   free (billing-account wide, applied as a discount at Tier 1 prices). The
   budget uses `INCLUDE_ALL_CREDITS`, so it saw **$0.47 / $2** and no
   `alertThresholdExceeded`. Working as designed: the idle guard burned the free
   tier, not real money.

Fix: `cpuIdle: true` on the container in `src/spend-guard/spend-guard.ts`
(commit `a5b2c63d`; live revision applied with
`gcloud run services update … --cpu-throttling`). Billable time dropped from
~12,800 s to ~104 s per 6 h.

## Health check (run this "next time")

```bash
# 1. CPU must be throttled (request-based). Expect: true
gcloud run services describe cravfted-spend-guard --region=europe-west3 \
  --format="value(status.latestReadyRevisionName,spec.template.metadata.annotations.'run.googleapis.com/cpu-throttling')"

# 2. Pushes are answered with 204 (no 400/401/503 storms)
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="cravfted-spend-guard" AND httpRequest.status>0' \
  --freshness=1d --limit=1000 --format="value(httpRequest.status)" | sort | uniq -c

# 3. Guard decisions / failures (empty is normal while under budget)
gcloud logging read 'resource.labels.service_name="cravfted-spend-guard" AND jsonPayload.msg=~"workloads_disabled|action_failed|message_rejected"' \
  --freshness=7d --limit=10 --format="value(timestamp,jsonPayload.msg,jsonPayload.error)"

# 4. Billable instance time per 6 h. Healthy: ~100 s. Broken: thousands.
TOKEN=$(gcloud auth print-access-token)
curl -s -H "Authorization: Bearer $TOKEN" -G \
  "https://monitoring.googleapis.com/v3/projects/cravfted/timeSeries" \
  --data-urlencode 'filter=metric.type="run.googleapis.com/container/billable_instance_time" AND resource.labels.service_name="cravfted-spend-guard"' \
  --data-urlencode "interval.startTime=$(date -u -d '-2 days' +%Y-%m-%dT%H:%M:%SZ)" \
  --data-urlencode "interval.endTime=$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --data-urlencode "aggregation.alignmentPeriod=21600s" \
  --data-urlencode "aggregation.perSeriesAligner=ALIGN_SUM" \
  --data-urlencode "aggregation.crossSeriesReducer=REDUCE_SUM" \
  | python3 -c "import sys,json;d=json.load(sys.stdin);[print(p['interval']['endTime'][:16],round(p['value']['doubleValue'],1),'s') for s in d.get('timeSeries',[]) for p in s['points']]"

# 5. Is anything already shut down? Healthy: maxScale 2, ACTIVE
gcloud run services describe cravfted-nest --region=europe-west3 \
  --format="value(spec.template.metadata.annotations.'autoscaling.knative.dev/maxScale')"
gcloud api-gateway gateways list --format="value(name,state)"
gcloud scheduler jobs list --location=europe-west3 --format="value(name,state)"
```

Swap the service name in step 4 to check `cravfted-nest` or any other service.

## What the budget actually sees (net spend)

There is no CLI for a budget's current spend. Read the retained notifications
instead: the topic keeps 7 days. **Mutating, but temporary**: it creates a pull
subscription, rewinds it, and deletes it. Pulling from the temp subscription
does not affect the guard's own push subscription.

```bash
S=tmp-budget-inspect-$$
gcloud pubsub subscriptions create $S --topic=cravfted-budget-alerts --expiration-period=1d
gcloud pubsub subscriptions seek $S --time=$(date -u -d '-2 days' +%Y-%m-%dT%H:%M:%SZ)
gcloud pubsub subscriptions pull $S --limit=50 --auto-ack --format=json \
  | python3 -c "import sys,json,base64;[print(m['message']['publishTime'][:16],json.loads(base64.b64decode(m['message']['data']))) for m in json.load(sys.stdin)]"
gcloud pubsub subscriptions delete $S -q
```

Fields: `costAmount` (net, month to date), `budgetAmount` (2.0),
`alertThresholdExceeded` (present only once 100% is crossed; then the guard
acts). Pulling a whole week takes a few minutes; run it in the background.

## Reading cost numbers

- Cloud Hub / Cost explorer per-resource cost = **list price before credits**.
  Budget `costAmount` = **after** free tier and other credits. Compare
  `costAmount` to `budgetAmount`, not the Cloud Hub figure.
- The free tier is shared across the whole billing account (including the
  Firebase project) and resets on the 1st of each month.
- Budget data lags actual usage by hours, so spend can pass $2 before the guard
  acts. Treat the guard as a backstop, not a hard cap.

## Rules that prevent a repeat

- Every Cloud Run service that idles must set `cpuIdle: true` (see
  `src/nest/nest-api.ts` and `src/spend-guard/spend-guard.ts`). Do not omit it:
  the Alchemy GEN2 default is CPU always allocated.
- The guard must answer malformed or foreign messages with 2xx; any non-2xx
  makes Pub/Sub retry for 7 days.
- Keep the budget on `INCLUDE_ALL_CREDITS`. `EXCLUDE_ALL_CREDITS` would shut
  production down over usage the free tier covers.

## Open items

- The shutdown path (scale Nest to 0, pause scheduler, disable Gateway) has
  never run in production; only the "under budget, do nothing" path is proven.
  A real test takes the app offline, so ask the user first.
- `cravfted-weekly-compactor` was `PAUSED` on 2026-12-08, not by the guard.
  Confirm with the user before resuming.
