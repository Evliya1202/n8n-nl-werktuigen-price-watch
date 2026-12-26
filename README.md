# Werktuigen.nl used machinery price watch for n8n

**Werktuigen.nl only.** Track weekly EUR fixed-price drops across European used machinery stock on Werktuigen.nl (inventory across the Netherlands, Germany, Belgium, France, Austria, and neighboring countries). Supports **17 filter options** (16 specific categories plus `all`) — default is fixed-price `excavators`.

An auction bid or VAT switch can fake a huge discount. This workflow compares positive EUR prices in cents by `listingId` and sends auction bids, VAT changes, condition changes, and hour-meter rollbacks to a separate manual review list.

**Free MIT template · Paid [Werktuigen.nl Apify Actor](https://apify.com/evliya/nl-werktuigen-scraper).** At the example Starter rate of $2.70 per 1,000 results with zero start fee, 5 listings cost **$0.0135** (100 listings cost **$0.27/week**). Manual previews also incur Actor result charges.

[Workflow JSON](./workflow-nl-werktuigen-price-watch.json) · [Official 5-item example](https://apify.com/evliya/nl-werktuigen-scraper/examples/nl-werktuigen-scraper-task) · [Publication kit](./PUBLISH_KIT.md) · [Offline checks](./test/verify_workflow.mjs)

## Start in three steps

1. **Import & connect.** Download [workflow-nl-werktuigen-price-watch.json](./workflow-nl-werktuigen-price-watch.json) and choose **… → Import from File** in n8n. Create one **Header Auth** credential with name `Authorization` and value `Bearer <APIFY_TOKEN>`. Select it on **Start NL**, **Poll NL**, and **Read NL**.
2. **Preview once.** Keep delivery nodes disabled, run **Manual preview**, and inspect **Build brief → Output → JSON**. Previews never overwrite snapshots or send alerts.
3. **Configure & activate.** Edit **Watch settings** to choose any of the 17 filter options (`excavators`, `loaders`, `forklifts`, `cnc_machining`, `all`, etc.), `pricingFilter`, boolean `includeDetails`, and `maxItems` (1–200). Those fields are validated before any paid Actor run starts. Activate for **Mondays at 08:00 Europe/Amsterdam**.

## Comparison rules & boundaries

- Matches listings strictly by `listingId`.
- Requires positive finite `priceEur`, `pricingTypeEn === "fixed_price"`, `conditionEn === "used"`, identical explicit boolean `vatExcluded`, and EUR currency across both snapshots.
- Auction bids, VAT changes, condition changes, and hour-meter rollbacks route to `review`.

## Optional delivery (isolated per-site variables)

All three delivery nodes ship **disabled**. Because n8n Variables are workspace-scoped, this workflow uses dedicated `WATCH_NL_*` variable names so installing multiple Evliya Studio templates in the same n8n instance will never mix channels or recipients:

| Node | Credential | Non-secret n8n Variable | Output |
| --- | --- | --- | --- |
| Send to Slack | Slack API access token | `WATCH_NL_SLACK_CHANNEL` (channel ID) | Plain text brief |
| Send by email | SMTP credential | `WATCH_NL_FROM` and `WATCH_NL_TO` | Subject + plain text |
| POST report | Separate Header Auth for your receiver | `WATCH_NL_WEBHOOK_URL` (trusted HTTPS endpoint only) | Full JSON `report` |

Keep credentials in n8n Credentials only—never reuse your Apify token on a webhook receiver, never embed secrets in URLs, and enforce outbound SSRF / HTTPS allowlists at your n8n host network layer before enabling `POST report`. If your n8n plan does not include Variables, replace the expressions with fixed destinations in your private copy.

## Polling, snapshots and recovery

- **Start NL** runs asynchronously at 512 MB with a 600-second Actor timeout, HTTP retries off, and redirects disabled.
- Status polling checks the original `runId` every 15 seconds for up to 40 checks. `FAILED`, `TIMED-OUT`, `ABORTED`, HTTP errors, or missing/mismatched IDs stop execution without retrying. **Check Apify Runs before manually re-running** so a lost response never causes a duplicate paid run.
- **Zero-price batch protection:** If a run returns listings where zero rows have a usable positive primary price, the workflow stops before saving and preserves your previous valid weekly baseline.
- **Static data limits:** `Save on schedule` persists one compact snapshot in `$getWorkflowStaticData('global').weekly` only on scheduled runs. Static data is experimental and intended for single-instance small samples; inspect `report.previousAt` and `report.sampleSize` for coverage changes, and use an external database if you need multi-week history or concurrent queue workers.
- **Execution retention:** Saved n8n executions can retain raw HTTP payloads; restrict access and configure execution pruning on your n8n instance.

## Offline verification

Run from the repository root with Node.js 18+ (no packages, network calls, or credentials required):

```sh
node test/verify_workflow.mjs
```

## Use and disclosure

Evliya Studio maintains this free MIT template and the paid Apify Actor. Access to third-party websites and listing data rights are separate—review applicable platform terms, permissions, and privacy requirements before collecting, storing, or forwarding data.

[More Evliya Studio Actors](https://apify.com/evliya) · Repository: https://github.com/Evliya1202/n8n-nl-werktuigen-price-watch
