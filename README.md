# Werktuigen.nl used machinery price watch for n8n

**Werktuigen.nl only.** Track weekly EUR fixed-price drops across European used machinery stock on Werktuigen.nl (inventory across the Netherlands, Germany, Belgium, France, Austria, and neighboring countries). Supports all 17 categories — default is fixed-price `excavators`.

An auction bid or VAT switch can fake a huge discount. This workflow compares positive EUR prices in cents by `listingId` and sends auction bids, VAT changes, condition changes, and hour-meter rollbacks to a separate manual review list.

**Free MIT template · Paid [Werktuigen.nl Apify Actor](https://apify.com/evliya/nl-werktuigen-scraper).** At the example Starter rate of $2.70 per 1,000 results with zero start fee, 5 listings cost **$0.0135** (100 listings cost **$0.27/week**). Manual previews also incur Actor result charges.

[Workflow JSON](./workflow-nl-werktuigen-price-watch.json) · [Official 5-item example](https://apify.com/evliya/nl-werktuigen-scraper/examples/nl-werktuigen-scraper-task) · [Publication kit](./PUBLISH_KIT.md) · [Offline checks](./test/verify_workflow.mjs)

## Start in three steps

1. **Import & connect.** Download [workflow-nl-werktuigen-price-watch.json](./workflow-nl-werktuigen-price-watch.json) and choose **… → Import from File** in n8n. Create one **Header Auth** credential with name `Authorization` and value `Bearer <APIFY_TOKEN>`. Select it on **Start NL**, **Poll NL**, and **Read NL**.
2. **Preview once.** Keep delivery nodes disabled, run **Manual preview**, and inspect **Build brief → Output → JSON**. Previews never overwrite snapshots or send alerts.
3. **Configure & activate.** Edit **Watch settings** to choose any of the 17 supported categories (`excavators`, `loaders`, `forklifts`, `cnc_machining`, etc.), `pricingFilter`, and `maxItems` (1–200). Invalid settings fail before any paid Actor run starts. Activate for **Mondays at 08:00 Europe/Amsterdam**.

## Offline verification

```sh
node test/verify_workflow.mjs
```

## Use and disclosure

Evliya Studio maintains this free MIT template and the paid Apify Actor. Review applicable website terms, permissions, and privacy requirements before collecting or forwarding data.

[More Evliya Studio Actors](https://apify.com/evliya)
