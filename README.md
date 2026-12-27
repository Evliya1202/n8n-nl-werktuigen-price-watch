# Werktuigen.nl used machinery price watch for n8n

**Werktuigen.nl only.** Track weekly EUR fixed-price drops across European used machinery stock on Werktuigen.nl (inventory across the Netherlands, Germany, Belgium, France, Austria, and neighboring countries). Supports **17 filter options** (16 specific categories plus `all`) — default is fixed-price `excavators`.

An auction bid or VAT switch can fake a huge discount. This workflow compares positive EUR prices in cents by `listingId` and sends auction bids, VAT changes, condition changes, and hour-meter rollbacks to a separate manual review list.

**Free MIT template · Paid [Werktuigen.nl Apify Actor](https://apify.com/evliya/nl-werktuigen-scraper).** At the example Starter rate of $2.70 per 1,000 results with zero start fee, 5 listings cost **$0.0135** (100 listings cost **$0.27/week**). Manual previews also incur Actor result charges.

[Workflow JSON](./workflow-nl-werktuigen-price-watch.json) · [Official 5-item example](https://apify.com/evliya/nl-werktuigen-scraper/examples/nl-werktuigen-scraper-task) · [Publication kit](./PUBLISH_KIT.md) · [Offline checks](./test/verify_workflow.mjs)

## Example: Turning 6 wheeled excavators into 1 shortlist match (no login needed)

Real Werktuigen.nl listings captured on 25 December 2026 UTC (fixed-price, VAT-excluded, with disclosed year and hours; prices and availability change). Suppose a cross-border buyer brief asks for **used wheeled excavators · ≤ €16,000 ex-VAT · year ≥ 2000 · ≤ 12,000 hours**:

| Machine | Year | Hours | Asking price | Country | Brief check |
| --- | ---: | ---: | ---: | --- | --- |
| **JCB JS130W** | **2001** | **11,000** | **€16,000 ex-VAT** | France | **Match — ready to verify** |
| ZEPPELIN ZM 12 C | 1995 | 11,440 | €13,900 ex-VAT | Germany | Excluded (year < 2000) |
| O&K MH 4PLUS | 1995 | 7,760 | €14,000 ex-VAT | France | Excluded (year < 2000) |
| LIEBHERR A 316 | 2010 | 20,000 | €27,900 ex-VAT | Germany | Excluded (price & hours) |
| HITACHI ZX210 W-3 S | 2008 | 10,115 | €32,500 ex-VAT | Germany | Excluded (price > €16,000) |
| CATERPILLAR M313D 4x4 | 2010 | 8,688 | €35,900 ex-VAT | Germany | Excluded (price > €16,000) |

> *Why missing fields matter:* A 7th wheeled excavator in the same sample (*Atlas 1404 M*, 2001, €15,000, Romania) had blank operating hours and blank VAT status—keeping unknowns out of automated passes prevents missing values from being misread as zero hours. Always confirm live availability and condition on the source listing.

## Start in three steps

1. **Import & connect.** Download [workflow-nl-werktuigen-price-watch.json](./workflow-nl-werktuigen-price-watch.json) and choose **… → Import from File** in n8n. Create one **Header Auth** credential with name `Authorization` and value `Bearer <APIFY_TOKEN>`. Select it on **Start NL**, **Poll NL**, and **Read NL**.
2. **Preview once.** Keep delivery nodes disabled, run **Manual preview**, and inspect **Build brief → Output → JSON**. In offline tests and standard n8n manual execution, preview runs skip snapshot writes and delivery branches.
3. **Configure & activate.** Edit **Watch settings** to choose any of the 17 filter options (`excavators`, `loaders`, `forklifts`, `cnc_machining`, `all`, etc.), `pricingFilter`, boolean `includeDetails`, and `maxItems` (1–200). Those fields are validated before any paid Actor run starts. Activate for **Mondays at 08:00 Europe/Amsterdam**.

## Comparison rules & boundaries

- Matches listings strictly by `listingId`.
- Requires positive finite `priceEur`, `pricingTypeEn === "fixed_price"`, `conditionEn === "used"`, identical explicit boolean `vatExcluded`, and EUR currency across both snapshots.
- Auction bids, VAT changes, condition changes, hour-meter rollbacks, and disappearing operating hours (`number → null`) route to `review`.
- **Price-drop event vs procurement shortlist eligibility:** If a listing lowers its fixed EUR price while optional specs (`operatingHours` or `year`) remain absent on both dates, it is still reported as a price-drop event, with `missingSpecs` and `procurementSpecsComplete: false` explicitly flagged so buyers verify missing specs before treating it as shortlist-eligible.
- **Same-batch duplicate IDs (explicit 10-field deduplication & deterministic conflict retention):** All rows in a batch are grouped by `listingId` before comparison, comparing all 10 normalized business fields: `title`, `priceEur`, `currency`, `pricingTypeEn`, `vatExcluded`, `conditionEn`, `operatingHours`, `year`, `countryCode`, and `sourceUrl`. If every occurrence for an ID matches across all 10 fields, the duplicate is skipped and listed in `report.duplicateIdsSkipped` (so harmless pagination drift does not abort the batch). If the same `listingId` has two or more distinct variants (differing in price, terms, `title`, `sourceUrl`, etc.), all distinct variants are deduplicated and canonically sorted by `(priceEur asc, 10-field signature asc)`, preserved in `review[*].conflictVariants`, with the first sorted variant used as the deterministic representative row—so reversed batch input order produces the exact same review summary and `report.idempotencyKey` while leaving the saved baseline untouched. A batch with zero unambiguous priced rows aborts and retains the prior baseline.

## Optional delivery (isolated per-site variables)

All three delivery nodes ship **disabled**. Because n8n Variables are workspace-scoped, this workflow uses dedicated `WATCH_NL_*` variable names to isolate channels and recipients across Evliya Studio templates installed in the same n8n instance:

| Node | Credential | Non-secret n8n Variable | Fields actually received | Receiver deduplication capability |
| --- | --- | --- | --- | --- |
| **POST report** (Webhook) | Separate Header Auth for your receiver | `WATCH_NL_WEBHOOK_URL` (trusted HTTPS endpoint only) | Full JSON `report`: `idempotencyKey`, `previousAt`, `baseline`, `drops[*]` (with `dropKey`, `priceTransition`, `missingSpecs`, `procurementSpecsComplete`), `review`, `newlySeen`, `notSeen`, `duplicateIdsSkipped`, `conflictingDuplicateIds` | **Supported (receiver-side)**: receiver stores processed `report.idempotencyKey` (whole report) or period-scoped `drop.dropKey` (includes `previousAt`) for 30–90 days |
| **Send to Slack** | Slack API access token | `WATCH_NL_SLACK_CHANNEL` (channel ID) | Plain text `$json.text` only (summary lines + up to 720 chars per bucket; **no JSON `idempotencyKey` or `dropKey`**) | **None built-in**: plain-text Slack posts can repeat if a run times out after Slack accepts or crashes before n8n flushes staticData |
| **Send by email** | SMTP credential | `WATCH_NL_FROM` and `WATCH_NL_TO` | Plain text `$json.subject` and `$json.text` only (up to 720 chars per bucket; **no JSON `idempotencyKey` or `dropKey`**) | **None built-in**: SMTP delivery can repeat on timeout/retry or crash before staticData flush |

Keep credentials in n8n Credentials only—never reuse your Apify token on a webhook receiver, never embed secrets in URLs, and enforce outbound SSRF / HTTPS allowlists at your n8n host network layer before enabling `POST report`. If your n8n plan does not include Variables, replace the expressions with fixed destinations in your private copy.

**No absolute duplicate-free or zero-double-billing guarantees:** Even with a **single** delivery node enabled, a network timeout after the receiver accepts a message or an n8n crash before `$getWorkflowStaticData('global')` commits can still repeat a notification on re-run, and manually restarting after an uncertain network drop can start a second paid Apify run. Always check Apify Runs and n8n execution history before re-running.

## Polling, snapshots and recovery

- **Start NL** runs asynchronously at 512 MB with a 600-second Actor timeout, HTTP retries off, and redirects disabled.
- Status polling checks the original `runId` every 15 seconds for up to 40 checks. `FAILED`, `TIMED-OUT`, `ABORTED`, HTTP errors, or missing/mismatched IDs stop execution without retrying. **Check Apify Runs before manually re-running** to reduce the risk of starting a duplicate paid run after a lost network response.
- **Zero-price batch protection:** If a run returns listings where zero rows have an unambiguous positive primary price, the workflow stops before saving and preserves your previous valid weekly baseline.
- **Persistence, retries, concurrency, and idempotency keys:** `Save on schedule` updates `$getWorkflowStaticData('global').weekly` only on scheduled runs, and n8n commits static data when the execution completes. Because static data has no distributed lock or two-phase commit with external delivery:
  - **Single-channel duplicate risk:** Even when only **one** delivery node is enabled, a network timeout after the receiver accepts the message—or an n8n crash before `staticData` flushes—can still cause a repeat delivery on re-run. Avoid enabling multiple delivery nodes on one workflow unless downstream receivers deduplicate, and avoid overlapping/concurrent runs.
  - **Whole-report vs per-event deduplication keys:**
    - `report.idempotencyKey` (`NL:report:<sha256_32>`): canonical whole-report key covering `scope`, `previousAt`, `baseline`, sorted duplicate ID summaries, and all 10 normalized business fields (`title`, `priceEur`, `currency`, `pricingTypeEn`, `vatExcluded`, `conditionEn`, `operatingHours`, `year`, `countryCode`, `sourceUrl`) across canonically sorted `drops`, `review` (including prior values, reasons, and sorted `conflictVariants`), `newlySeen`, and `notSeen`. Order-independent across equal-percentage drops and reversed conflicting duplicates, while remaining distinct whenever business fields such as `operatingHours` on a review item, conflicting quotes, or `year` on a newly seen machine change. (Verifies local report content and key stability only; does not prove live email delivery, omission, or billing outcomes.)
    - `drop.dropKey` (`NL:<id>|from:<previousAt>|<prevCents>-><curCents>`): per-event key scoped to the baseline transition timestamp (`previousAt`), so replaying against the same old baseline produces the exact same key, while a legitimate repeat price drop in a later period (e.g., Week 1 → Week 2 drop, Week 3 rebound, Week 4 drop again) gets a new key and is not permanently swallowed.
  - **Applicable channels, receiver responsibility & retention window:** Receiver-side deduplication applies to structured consumers (`POST report` HTTPS webhook and custom database/Google Sheets upserts)—plain-text `Send to Slack` and `Send by email` do not enforce receiver-side deduplication automatically. Webhook/DB receivers must store processed keys (recommended retention: 30–90 days or several weekly cycles; never deduplicate permanently on `listingId + priceTransition` alone without `previousAt`).
  - **Offline simulation note:** Replaying an old baseline in `verify_workflow.mjs` is an offline simulation of state handling, not proof that a live n8n instance sent duplicate notifications.
- **Execution retention:** Saved n8n executions can retain raw HTTP payloads; restrict access and configure execution pruning on your n8n instance.

## Verification scope (offline logic tests vs live checks)

Run from the repository root with Node.js 18+ (no packages, network calls, or credentials required):

```sh
node test/verify_workflow.mjs
```

| Verification layer | Covered by `verify_workflow.mjs`? | Notes |
| --- | --- | --- |
| Offline logic & graph tests (HTTP mocked) | **Yes (23/23 local checks)** | Validates graph wiring, input guards, polling bounds, cents/VAT/auction/duplicate-ID (10-field)/deterministic conflict-variant sorting/missing-spec/canonical-idempotency (swapped `AAA`/`BBB`, quiet-vs-review, review `operatingHours` change, reversed conflicts, `newlySeen` `year` change)/cross-period-drop/stale-baseline `1/0/1` simulation/channel-payload-boundary rules, preview isolation, and zero embedded secrets. |
| Real Apify / marketplace API integration | **No** | Requires a live Apify token and paid Actor run in your own account. |
| Real n8n runtime execution | **No** | Verify node versions, credentials, and trigger activation inside your own n8n instance. |
| Persistence, retry & concurrency stress tests | **No** | Static data flush on crashes or concurrent runs depends on your n8n host/database setup. |
| Real notification delivery (Slack/SMTP/Webhook) | **No** | Verify live channels after enabling your chosen delivery node. |

## Use and disclosure

Evliya Studio maintains this free MIT template and the paid Apify Actor. Access to third-party websites and listing data rights are separate—review applicable platform terms, permissions, and privacy requirements before collecting, storing, or forwarding data.

## Optional implementation & debugging services

Need custom screening filters, Google Sheets integration with contacted-status tracking, or help debugging an existing Apify + n8n workflow? Evliya Studio offers fixed-scope asynchronous implementation services (while keeping this MIT template completely free and unmodified): [evliya.cn/#services](https://evliya.cn/#services)

[More Evliya Studio Actors](https://apify.com/evliya) · Repository: https://github.com/Evliya1202/n8n-nl-werktuigen-price-watch
