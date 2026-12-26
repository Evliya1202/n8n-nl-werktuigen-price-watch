# Werktuigen.nl machinery price watch · Publishing kit

Scope is strictly limited to Werktuigen.nl (cross-border European machinery stock, 16 categories + `all`). Submit the clean `workflow-nl-werktuigen-price-watch.json`.

## n8n submission

### Title
Monitor Werktuigen.nl used machinery price drops with Apify

### Short description
Track weekly EUR price drops for excavators, loaders, forklifts, and CNC machines on Werktuigen.nl. Filter out auction bids, VAT flips, and hour-meter rollbacks automatically.

### Requirements and cost
Free MIT template using the paid [Werktuigen.nl Apify Actor](https://apify.com/evliya/nl-werktuigen-scraper) maintained by Evliya Studio ($2.70/1k on Starter, $0 start fee; $0.0135 for 5 listings). Delivery nodes use isolated `WATCH_NL_*` variables.
